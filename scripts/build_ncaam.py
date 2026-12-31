#!/usr/bin/env python3
"""
build_ncaam.py — Men's college basketball (NCAAM) data for the Samalytics site's
basketball section. Same engine idea as build_data.py (football): Elo from ESPN
results, plus standings, a rating trend, recent/upcoming games, and the Top 25.

Everything comes from ESPN's public men's-college-basketball API (no key). The
2026-27 season is ESPN season 2027.

Outputs (data/ncaam/)
    elo.json    teams (elo, record, conf, AP rank) + per-team rating trend
    teams.json  abbr -> name / color / logo / conf
    meta.json   season manifest
    games.json  recent results + upcoming, with Elo win probabilities
    rankings.json  AP (or Coaches) Top 25

Usage
    python scripts/build_ncaam.py
"""
import json
import math
import time
import bisect
import random
import datetime
import urllib.request
import urllib.error
from collections import defaultdict
from pathlib import Path

# ── model constants ─────────────────────────────────────────────────────────
SEASON    = 2027           # the 2026-27 season (ESPN labels it 2027)
HISTORY   = [2024, 2025, 2026]  # prior seasons run to seed this year's preseason Elo
BASE      = 1500.0
K         = 28.0           # basketball: many games, moderate update speed
HFA       = 100.0          # home advantage (~3.5 pts)
NON_D1    = 1300.0         # fixed rating for non-Division-I opponents (not tracked)
CARRY     = 0.60           # offseason: new = 1500 + CARRY*(old-1500) (regress 40%)
AHEAD     = 8              # days of upcoming games to include
TODAY     = datetime.date.today()

# NCAA-tournament Monte-Carlo
N_SIMS    = 4000           # simulations
SEL_NOISE = 70.0           # season-is-young selection noise, in Elo points
CONF_T    = 160.0          # conference-tournament "temperature" (Elo per e-fold)
FIELD     = 68             # bracket field; 64 play the main bracket
# standard 16-team region bracket order by seed (1v16, 8v9, ...)
BRACKET_ORDER = [1, 16, 8, 9, 5, 12, 4, 13, 6, 11, 3, 14, 7, 10, 2, 15]
ROUND_KEYS = ["r32", "s16", "e8", "f4", "final", "champ"]

OUT   = Path(__file__).resolve().parent.parent / "data" / "ncaam"
CACHE = Path(__file__).resolve().parent / ".cache" / "ncaam"

SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball"
CORE = "https://sports.core.api.espn.com/v2/sports/basketball/leagues/mens-college-basketball"


# ── cached fetcher ───────────────────────────────────────────────────────────
def fetch(url: str, cache_key: str, ttl_days: float = 30.0):
    CACHE.mkdir(parents=True, exist_ok=True)
    fp = CACHE / (cache_key + ".json")
    if fp.exists() and (time.time() - fp.stat().st_mtime) < ttl_days * 86400:
        try:
            return json.loads(fp.read_text())
        except Exception:
            pass
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "curl/8.1"})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.loads(r.read().decode())
            fp.write_text(json.dumps(data))
            return data
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if attempt == 3:
                return None
            time.sleep(1.2 * (attempt + 1))
    return None


# ── Elo math ─────────────────────────────────────────────────────────────────
def win_prob(a: float, b: float, hfa: float = 0.0) -> float:
    return 1.0 / (1.0 + 10.0 ** (-((a + hfa) - b) / 400.0))


def update(eh, ea, sh, sa, neutral):
    hfa = 0.0 if neutral else HFA
    exp_h = win_prob(eh, ea, hfa)
    if sh > sa:
        s_h, ew, el = 1.0, eh + hfa, ea
    else:
        s_h, ew, el = 0.0, ea, eh + hfa
    margin = max(abs(sh - sa), 1)
    mult = math.log(margin + 1.0) * (2.2 / ((ew - el) * 0.001 + 2.2))
    delta = K * mult * (s_h - exp_h)
    return eh + delta, ea - delta


# ── conference membership (team id -> conference name) ───────────────────────
def load_conferences():
    ch = fetch(f"{CORE}/seasons/{SEASON}/types/2/groups/50/children?limit=100", f"confs_{SEASON}")
    team_conf, conf_short = {}, {}
    if not ch:
        return team_conf, conf_short
    for item in ch.get("items", []):
        gid = item["$ref"].split("/groups/")[1].split("?")[0]
        g = fetch(item["$ref"], f"conf_{SEASON}_{gid}", ttl_days=60)
        if not g:
            continue
        name = g.get("name") or g.get("shortName") or "Independent"
        conf_short[name] = g.get("shortName") or name
        tref = (g.get("teams") or {}).get("$ref")
        if not tref:
            continue
        tl = fetch(tref + ("&" if "?" in tref else "?") + "limit=100", f"confteams_{SEASON}_{gid}", ttl_days=60)
        for t in (tl or {}).get("items", []):
            tid = t["$ref"].split("/teams/")[1].split("?")[0]
            team_conf[tid] = name
    return team_conf, conf_short


# ── games (date-by-date scoreboard) ──────────────────────────────────────────
def season_dates(season: int, current: bool = False):
    """Rough (Nov 1 → Apr 15) window for a men's-basketball season."""
    start = datetime.date(season - 1, 11, 1)
    end = (TODAY + datetime.timedelta(days=AHEAD)) if current else datetime.date(season, 4, 15)
    return start, end


def load_games(start: datetime.date, end: datetime.date):
    """Return chronological games + a {team_id: meta} map harvested from them.
    Dates within 3 days of today get a short TTL; everything else is cached long."""
    games, meta = [], {}
    d = start
    while d <= end:
        recent = abs((TODAY - d).days) <= 3
        sb = fetch(f"{SITE}/scoreboard?dates={d.strftime('%Y%m%d')}&groups=50&limit=400",
                   f"sb_{d.strftime('%Y%m%d')}", ttl_days=0.1 if recent else 120)
        d += datetime.timedelta(days=1)
        for ev in (sb or {}).get("events", []):
            comp = (ev.get("competitions") or [{}])[0]
            cs = comp.get("competitors", [])
            home = next((c for c in cs if c.get("homeAway") == "home"), None)
            away = next((c for c in cs if c.get("homeAway") == "away"), None)
            if not home or not away:
                continue
            completed = bool(comp.get("status", {}).get("type", {}).get("completed"))
            neutral = bool(comp.get("neutralSite"))
            for c in (home, away):
                t = c["team"]
                tid = t.get("id")
                if tid and tid not in meta:
                    logos = t.get("logos") or []
                    meta[tid] = {
                        "abbr": t.get("abbreviation") or t.get("shortDisplayName") or tid,
                        "name": t.get("displayName") or t.get("location") or tid,
                        "color": "#" + t["color"] if t.get("color") else "#7A7A7A",
                        "logo": t.get("logo") or (logos[0].get("href") if logos else None),
                    }
            def score(c):
                try:
                    return int(c.get("score"))
                except (TypeError, ValueError):
                    return None
            games.append({
                "date": ev.get("date"), "completed": completed, "neutral": neutral,
                "home": home["team"].get("id"), "away": away["team"].get("id"),
                "hs": score(home) if completed else None, "as": score(away) if completed else None,
            })
    games.sort(key=lambda g: g["date"] or "")
    return games, meta


# ── rankings (AP, else Coaches) ──────────────────────────────────────────────
def load_rankings(meta):
    data = fetch(f"{SITE}/rankings", "rankings", ttl_days=0.2)
    polls = (data or {}).get("rankings", [])
    poll = next((p for p in polls if "ap" in (p.get("shortName", "") + p.get("name", "")).lower()), polls[0] if polls else None)
    out = []
    if not poll:
        return out, {}
    for r in poll.get("ranks", []):
        t = r.get("team", {})
        tid = t.get("id")
        rec = next((s.get("displayValue") for s in (r.get("recordSummary") and [{"displayValue": r.get("recordSummary")}] or [])), None)
        out.append({
            "rank": r.get("current"), "abbr": (meta.get(tid) or {}).get("abbr") or t.get("abbreviation"),
            "name": t.get("nickname") or t.get("name") or (meta.get(tid) or {}).get("name"),
            "logo": (meta.get(tid) or {}).get("logo"),
            "record": r.get("recordSummary") or rec, "points": r.get("points"),
            "trend": r.get("trend"), "previous": r.get("previous"),
        })
    ap_by_tid = {r.get("team", {}).get("id"): r.get("current") for r in poll.get("ranks", [])}
    return out, ap_by_tid


# ── team season statistics ───────────────────────────────────────────────────
def load_team_stats(tid):
    d = fetch(f"{CORE}/seasons/{SEASON}/types/2/teams/{tid}/statistics", f"stats_{SEASON}_{tid}", ttl_days=0.5)
    if not d:
        return None
    flat = {}
    for c in d.get("splits", {}).get("categories", []):
        for s in c.get("stats", []):
            flat[s.get("name")] = s.get("value")
            flat[s.get("name") + "_d"] = s.get("displayValue")
    g = flat.get
    out = {
        "fgPct": g("fieldGoalPct"), "fg": g("fieldGoals_d"),
        "tpPct": g("threePointFieldGoalPct"),
        "tpm": g("avgThreePointFieldGoalsMade"), "tpa": g("avgThreePointFieldGoalsAttempted"),
        "ftPct": g("freeThrowPct"), "ft": g("freeThrows_d"),
        "apg": g("avgAssists"), "rpg": g("avgRebounds"), "orpg": g("avgOffensiveRebounds"),
        "spg": g("avgSteals"), "bpg": g("avgBlocks"), "topg": g("avgTurnovers"),
        "poss": g("avgEstimatedPossessions"), "ppp": g("pointsPerEstimatedPossessions"),
    }
    return {k: v for k, v in out.items() if v is not None}


# ── Elo runner + preseason seeding ───────────────────────────────────────────
def run_elo(games, elo, d1):
    """Apply margin-adjusted Elo over `games`, updating `elo` for D-I teams only.
    Non-D-I opponents act as a fixed NON_D1 rating and are never stored."""
    def g_elo(tid):
        if tid in elo:
            return elo[tid]
        return BASE if tid in d1 else NON_D1
    for g in games:
        if not g["completed"] or g["hs"] is None or g["as"] is None:
            continue
        h, a = g["home"], g["away"]
        if h is None or a is None:
            continue
        nh, na = update(g_elo(h), g_elo(a), g["hs"], g["as"], g["neutral"])
        if h in d1:
            elo[h] = nh
        if a in d1:
            elo[a] = na


PRESEASON_FP = OUT / "preseason.json"


def preseason_ratings(d1):
    """Carried Elo entering the current season: run the prior HISTORY seasons
    with an offseason regression toward 1500 between each. Cached to
    preseason.json (fixed for the whole season) so the daily build stays light —
    delete that file to recompute from scratch."""
    if PRESEASON_FP.exists():
        try:
            return {k: float(v) for k, v in json.loads(PRESEASON_FP.read_text()).items()}
        except Exception:
            pass
    elo = {}
    for s in HISTORY:
        games, _ = load_games(*season_dates(s))
        run_elo(games, elo, d1)
        for tid in list(elo):                 # offseason regression
            elo[tid] = round(1500 + CARRY * (elo[tid] - 1500), 2)
    OUT.mkdir(parents=True, exist_ok=True)
    PRESEASON_FP.write_text(json.dumps(elo, separators=(",", ":")))
    return elo


# ── NCAA-tournament odds (Monte-Carlo) ───────────────────────────────────────
def build_seeds64(ranked):
    """Arrange the top 64 (best→worst) into bracket-position order: four regions,
    each in standard 1v16/8v9/… seed order, so adjacent pairs are real matchups
    and region champions meet correctly in the Final Four."""
    regions = [[None] * 16 for _ in range(4)]
    for r, tid in enumerate(ranked):
        regions[r % 4][r // 4] = tid       # snake seeding across regions
    out = []
    for reg in regions:
        for s in BRACKET_ORDER:
            out.append(reg[s - 1])
    return out


def tournament_odds(teams_ids, elo, conf_of):
    """Monte-Carlo make%/round odds. Each sim: a weighted conference-tournament
    winner per league takes the 32 auto-bids, the best remaining teams fill the
    36 at-large spots, the 68 are seeded, and the 64-team bracket is played by
    Elo. Returns {tid: {make, r32, s16, e8, f4, champ}} as probabilities."""
    rng = random.Random(17)
    conf_members = defaultdict(list)
    for tid in teams_ids:
        conf_members[conf_of(tid)].append(tid)
    confs = [(c, m) for c, m in conf_members.items() if m]
    conf_w = {c: [math.exp((elo[t] - 1500) / CONF_T) for t in m] for c, m in confs}

    tally = {tid: dict(make=0, r32=0, s16=0, e8=0, f4=0, champ=0) for tid in teams_ids}

    for _ in range(N_SIMS):
        sc = {tid: elo[tid] + rng.gauss(0, SEL_NOISE) for tid in teams_ids}
        autos = {rng.choices(m, weights=conf_w[c])[0] for c, m in confs}  # 1 per league
        rest = sorted((t for t in teams_ids if t not in autos), key=lambda t: -sc[t])
        field = list(autos) + rest[: max(0, FIELD - len(autos))]
        field.sort(key=lambda t: -sc[t])
        for tid in field:
            tally[tid]["make"] += 1
        alive = build_seeds64(field[:64])
        for rnd in ROUND_KEYS:                       # play the bracket down
            nxt = []
            for i in range(0, len(alive), 2):
                a, b = alive[i], alive[i + 1]
                w = a if rng.random() < win_prob(elo[a], elo[b]) else b
                if rnd in tally[w]:                   # 'final' isn't a tracked column
                    tally[w][rnd] += 1
                nxt.append(w)
            alive = nxt

    return {tid: {k: round(v / N_SIMS, 4) for k, v in t.items()} for tid, t in tally.items()}


# ── build ────────────────────────────────────────────────────────────────────
def main():
    today = TODAY
    team_conf, conf_short = load_conferences()
    games, meta = load_games(*season_dates(SEASON, current=True))
    rankings, ap_by_tid = load_rankings(meta)

    d1 = set(team_conf)                       # authoritative Division-I set
    pre = preseason_ratings(d1)               # carried ratings from the last 3 seasons
    rec = defaultdict(lambda: {"w": 0, "l": 0})
    crec = defaultdict(lambda: {"w": 0, "l": 0})
    trend = defaultdict(list)
    seen_dates = defaultdict(set)
    elo = {tid: r for tid, r in pre.items() if tid in d1}   # start from carried Elo

    def get_elo(tid):
        if tid in elo:
            return elo[tid]
        return BASE if tid in d1 else NON_D1

    def conf_of(tid):
        return team_conf.get(tid, "Independent")

    # anchor each seeded team's trend at the season opener, so the chart line
    # starts from its carried rating rather than a flat 1500.
    start_iso = season_dates(SEASON, current=True)[0].isoformat()
    for tid, r in elo.items():
        trend[tid].append({"date": start_iso, "rating": round(r, 1)})
        seen_dates[tid].add(start_iso)

    for g in games:
        if not g["completed"] or g["hs"] is None or g["as"] is None:
            continue
        h, a = g["home"], g["away"]
        if h not in meta or a not in meta:
            continue
        eh, ea = get_elo(h), get_elo(a)
        nh, na = update(eh, ea, g["hs"], g["as"], g["neutral"])
        if h in d1:
            elo[h] = nh                        # non-D1 opponents keep a fixed rating
        if a in d1:
            elo[a] = na
        hw = g["hs"] > g["as"]
        if h in d1:
            rec[h]["w" if hw else "l"] += 1
        if a in d1:
            rec[a]["l" if hw else "w"] += 1
        if h in d1 and a in d1 and conf_of(h) == conf_of(a):
            crec[h]["w" if hw else "l"] += 1
            crec[a]["l" if hw else "w"] += 1
        day = (g["date"] or "")[:10]
        for tid in (h, a):
            if tid in d1 and day and day not in seen_dates[tid]:
                seen_dates[tid].add(day)
                trend[tid].append({"date": day, "rating": round(elo[tid], 1)})

    # ── schedule strength (avg opponent Elo), opponent-tier splits, scoring ──
    # tiers are by the opponent's end-of-season Elo
    TIERS = [("elite", "Elite", 1700, 10000), ("strong", "Strong", 1600, 1700),
             ("average", "Average", 1500, 1600), ("weak", "Weak", 0, 1500)]

    def tier_of(e):
        for key, _lbl, lo, hi in TIERS:
            if lo <= e < hi:
                return key
        return "weak"

    opp_elos = defaultdict(list)
    pf_sum = defaultdict(float)
    pa_sum = defaultdict(float)
    gp = defaultdict(int)
    split_raw = defaultdict(lambda: defaultdict(lambda: {"w": 0, "l": 0, "pf": 0.0, "pa": 0.0, "g": 0}))
    for g in games:
        if not g["completed"] or g["hs"] is None or g["as"] is None:
            continue
        h, a = g["home"], g["away"]
        if h not in meta or a not in meta:
            continue
        for me, opp, ms, os in ((h, a, g["hs"], g["as"]), (a, h, g["as"], g["hs"])):
            if me not in d1:
                continue
            oe = get_elo(opp)                      # opponent's final Elo (non-D1 = NON_D1)
            opp_elos[me].append(oe)
            pf_sum[me] += ms
            pa_sum[me] += os
            gp[me] += 1
            s = split_raw[me][tier_of(oe)]
            s["g"] += 1
            s["pf"] += ms
            s["pa"] += os
            s["w" if ms > os else "l"] += 1
    sos = {tid: sum(v) / len(v) for tid, v in opp_elos.items() if v}

    # NCAA-tournament odds for every D-I team that has played
    played_ids = [tid for tid in d1 if rec[tid]["w"] + rec[tid]["l"] > 0 and tid in elo]
    odds = tournament_odds(played_ids, elo, conf_of)

    # assemble team rows (D1 teams that have played)
    teams = []
    for tid, m in meta.items():
        if tid not in d1 or rec[tid]["w"] + rec[tid]["l"] == 0:
            continue
        conf = conf_of(tid)
        g = rec[tid]["w"] + rec[tid]["l"]
        teams.append({
            "abbr": m["abbr"], "name": m["name"], "logo": m["logo"], "color": m["color"],
            "conf": conf, "conf_short": conf_short.get(conf, conf),
            "elo": round(elo[tid], 1),
            "sos": round(sos.get(tid, 0.0), 1),
            "record": rec[tid], "conf_record": crec[tid],
            "win_pct": round(rec[tid]["w"] / g, 4) if g else 0.0,
            "ap_rank": ap_by_tid.get(tid),
            "odds": odds.get(tid, {}),
        })
    teams.sort(key=lambda t: -t["elo"])

    # map each abbr to its primary team id, then attach that team's rating trend
    trend_by_abbr = {}
    id_by_abbr = {}
    for tid, m in meta.items():
        id_by_abbr.setdefault(m["abbr"], tid)
    for t in teams:
        tid = id_by_abbr.get(t["abbr"])
        if tid and trend.get(tid):
            trend_by_abbr[t["abbr"]] = trend[tid]

    teams_meta = {t["abbr"]: {"name": t["name"], "color": t["color"], "logo": t["logo"], "conf": t["conf"]} for t in teams}

    # games out: recent results + upcoming only (keep the file lean), with win prob
    window_start = (today - datetime.timedelta(days=10)).isoformat()
    gout = []
    for g in games:
        if g["home"] not in meta or g["away"] not in meta:
            continue
        if (g["date"] or "")[:10] < window_start:
            continue
        hm, am = meta[g["home"]], meta[g["away"]]
        wp = win_prob(get_elo(g["home"]), get_elo(g["away"]), 0.0 if g["neutral"] else HFA)
        gout.append({
            "date": g["date"], "completed": g["completed"], "neutral": g["neutral"],
            "home": hm["abbr"], "away": am["abbr"], "homeLogo": hm["logo"], "awayLogo": am["logo"],
            "hs": g["hs"], "as": g["as"], "homeWinP": round(wp, 3),
        })

    # per-team full game log (both teams' perspective), from every season game
    gamelog = defaultdict(list)
    for g in games:
        if g["home"] not in meta or g["away"] not in meta:
            continue
        hp = win_prob(get_elo(g["home"]), get_elo(g["away"]), 0.0 if g["neutral"] else HFA)
        for me_id, opp_id, loc, me_s, opp_s, wp in (
            (g["home"], g["away"], "H", g["hs"], g["as"], hp),
            (g["away"], g["home"], "A", g["as"], g["hs"], 1.0 - hp),
        ):
            if me_id not in d1:
                continue
            done = g["completed"] and me_s is not None and opp_s is not None
            gamelog[meta[me_id]["abbr"]].append({
                "date": g["date"], "opp": meta[opp_id]["abbr"], "oppLogo": meta[opp_id]["logo"],
                "loc": "N" if g["neutral"] else loc, "completed": g["completed"],
                "pf": me_s, "pa": opp_s, "won": (me_s > opp_s) if done else None,
                "winP": round(wp, 3),
            })
    for k in gamelog:
        gamelog[k].sort(key=lambda x: x["date"] or "")

    # team season statistics (shooting splits etc.) for every D-I team that played
    stats = {}
    for tid, m in meta.items():
        if tid not in d1 or rec[tid]["w"] + rec[tid]["l"] == 0:
            continue
        s = load_team_stats(tid)
        if s:
            stats[m["abbr"]] = s

    # ── 538-style season profile: each metric + its percentile across D-I, and
    #    opponent-tier splits (how the team does at each level of opponent) ──
    def ppg_of(tid):
        return pf_sum[tid] / gp[tid] if gp[tid] else None

    def oppg_of(tid):
        return pa_sum[tid] / gp[tid] if gp[tid] else None

    def mval(tid, ab, key):
        if key == "elo":
            return elo.get(tid)
        if key == "sos":
            return sos.get(tid)
        if key == "ppg":
            return ppg_of(tid)
        if key == "oppg":
            return oppg_of(tid)
        if key == "margin":
            p, o = ppg_of(tid), oppg_of(tid)
            return (p - o) if (p is not None and o is not None) else None
        return (stats.get(ab) or {}).get(key)

    # (key, label, group, unit, better)
    METRICS = [
        ("elo",    "Elo rating",     "Overall", "int",  "high"),
        ("sos",    "Schedule (SoS)", "Overall", "int",  "high"),
        ("margin", "Net margin",     "Overall", "pm1",  "high"),
        ("poss",   "Pace",           "Overall", "num1", "high"),
        ("ppg",    "Points",         "Offense", "num1", "high"),
        ("fgPct",  "FG%",            "Offense", "pct",  "high"),
        ("tpPct",  "3P%",            "Offense", "pct",  "high"),
        ("ftPct",  "FT%",            "Offense", "pct",  "high"),
        ("apg",    "Assists",        "Offense", "num1", "high"),
        ("oppg",   "Opp points",     "Defense", "num1", "low"),
        ("rpg",    "Rebounds",       "Defense", "num1", "high"),
        ("topg",   "Turnovers",      "Defense", "num1", "low"),
    ]
    played = [(t["abbr"], id_by_abbr.get(t["abbr"])) for t in teams]
    allvals = {k: [] for (k, *_r) in METRICS}
    for ab, tid in played:
        for (k, *_r) in METRICS:
            v = mval(tid, ab, k)
            if v is not None:
                allvals[k].append(v)
    for k in allvals:
        allvals[k].sort()

    def pct_rank(k, v, better):
        arr = allvals[k]
        n = len(arr)
        if n <= 1:
            return 50
        worse = bisect.bisect_left(arr, v) if better == "high" else n - bisect.bisect_right(arr, v)
        return round(worse / (n - 1) * 100)

    profiles = {}
    for ab, tid in played:
        pct = []
        for (k, label, group, unit, better) in METRICS:
            v = mval(tid, ab, k)
            if v is None:
                continue
            pct.append({"key": k, "label": label, "group": group, "unit": unit,
                        "v": round(v, 2), "p": pct_rank(k, v, better)})
        splits = []
        for key, lbl, lo, hi in TIERS:
            s = split_raw[tid].get(key)
            if s and s["g"]:
                splits.append({"tier": key, "label": lbl,
                               "lo": lo, "hi": (None if hi >= 10000 else hi),
                               "g": s["g"], "w": s["w"], "l": s["l"],
                               "margin": round((s["pf"] - s["pa"]) / s["g"], 1),
                               "ppg": round(s["pf"] / s["g"], 1),
                               "oppg": round(s["pa"] / s["g"], 1)})
        profiles[ab] = {"sos": round(sos.get(tid, 0.0), 1), "splits": splits, "pct": pct}

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "profiles.json").write_text(json.dumps(profiles, separators=(",", ":")))
    season_label = "2026-27"
    (OUT / "elo.json").write_text(json.dumps({
        "season": season_label, "updated": today.isoformat(),
        "teams": teams, "trend": trend_by_abbr,
    }, separators=(",", ":")))
    (OUT / "teams.json").write_text(json.dumps(teams_meta, separators=(",", ":")))
    (OUT / "meta.json").write_text(json.dumps({
        "season": season_label, "updated": today.isoformat(), "n_teams": len(teams),
        "n_games": sum(1 for g in games if g["completed"]),
    }, separators=(",", ":")))
    (OUT / "games.json").write_text(json.dumps({"season": season_label, "games": gout}, separators=(",", ":")))
    (OUT / "gamelogs.json").write_text(json.dumps(gamelog, separators=(",", ":")))
    (OUT / "stats.json").write_text(json.dumps(stats, separators=(",", ":")))

    top = teams[0] if teams else {}
    print(f"NCAAM {season_label}: {len(teams)} teams, {sum(1 for g in games if g['completed'])} games, "
          f"top Elo {top.get('abbr')} {top.get('elo')}, {len(rankings)} AP")


if __name__ == "__main__":
    main()
