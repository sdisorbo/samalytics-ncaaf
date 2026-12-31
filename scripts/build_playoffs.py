#!/usr/bin/env python3
"""
build_playoffs.py — actual College Football Playoff brackets (CFBD)

Once a season's playoff has been played, the Bracket page should show what
ACTUALLY happened — the real field, seeds, matchups, and scores — instead of the
preseason projection. This pulls CFP postseason games from CollegeFootballData,
reconstructs the bracket by round, derives each team's seed from the bracket
structure + the final committee ranking, and writes data/playoffs.json.

Seasons with no CFP games yet are simply omitted (the site keeps projecting).

Usage:
    python scripts/build_playoffs.py
"""
import json
import re
from pathlib import Path

import cfbd

OUT = Path(__file__).resolve().parent.parent / "data"
FIRST = 2021


def norm(s):
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", "", (s or "").lower())).strip()


def is_cfp(notes):
    n = (notes or "").lower()
    return "college football playoff" in n or "cfp" in n

def round_of(notes):
    n = (notes or "").lower()
    if not is_cfp(notes):   # exclude FCS/DII/DIII playoff games
        return None
    if "first round" in n:
        return "R1"
    if "quarterfinal" in n:
        return "QF"
    if "semifinal" in n:
        return "SF"
    if "national championship" in n:
        return "F"
    return None


def committee_ranks(year):
    """{normalized school: final committee rank} for the season."""
    try:
        data = cfbd.get("/rankings", year=year)
    except Exception:
        return {}
    best = None
    for wk in data:
        for poll in wk.get("polls", []):
            if "playoff committee" in poll.get("poll", "").lower():
                if best is None or wk.get("week", 0) >= best[0]:
                    best = (wk.get("week", 0), poll)
    if not best:
        return {}
    return {norm(r["school"]): r["rank"] for r in best[1]["ranks"]}


def team_meta(year):
    out = {}
    for t in cfbd.get("/teams/fbs", year=year):
        logos = t.get("logos") or []
        out[norm(t["school"])] = {"team": t["school"], "abbr": t.get("abbreviation") or t["school"],
                                  "conf": t.get("conference"), "logo": logos[0] if logos else None}
    return out


def _game_slot(g):
    hp, ap = g.get("homePoints"), g.get("awayPoints")
    played = hp is not None and ap is not None
    winner = ("top" if hp > ap else "bottom") if played else None
    return {"top": {"name": g["homeTeam"], "score": hp},
            "bottom": {"name": g["awayTeam"], "score": ap},
            "winner": winner}


def _finalize(fmt, field_size, rounds_raw, meta, seed):
    def slot(s):
        name = s["name"]
        m = meta.get(norm(name), {"team": name, "abbr": name, "logo": None})
        return {"abbr": m["abbr"], "team": m["team"], "logo": m["logo"],
                "seed": seed.get(norm(name)), "score": s["score"]}
    rounds = {}
    for rd, gms in rounds_raw.items():
        if not gms:
            continue
        out = [{"top": slot(g["top"]), "bottom": slot(g["bottom"]), "winner": g["winner"]} for g in gms]
        out.sort(key=lambda gm: min(gm["top"]["seed"] or 99, gm["bottom"]["seed"] or 99))
        rounds[rd] = out
    champ = None
    if rounds.get("F") and rounds["F"][0]["winner"]:
        f = rounds["F"][0]
        champ = f[f["winner"]]
    return {"format": fmt, "field_size": field_size, "rounds": rounds, "champion": champ}


def build_season(year):
    try:
        games = cfbd.get("/games", year=year, seasonType="postseason")
    except Exception:
        return None
    # include scheduled-but-unplayed games too, so an in-progress bracket shows
    # upcoming quarterfinals/semis (not just completed rounds)
    fbs_games = [g for g in games
                 if g.get("homeClassification") == "fbs" and g.get("awayClassification") == "fbs"]
    cfp = [(round_of(g.get("notes")), g) for g in fbs_games if round_of(g.get("notes"))]
    if not cfp:
        return None
    meta = team_meta(year)
    ranks = committee_ranks(year)
    has_r1qf = any(rd in ("R1", "QF") for rd, _ in cfp)

    # ── 4-team era: only the title game is CFP-tagged. Rebuild the semifinals
    #    from the committee top 4 (seeds 1-4) and the actual games between them.
    if not has_r1qf:
        champ_game = next((g for rd, g in cfp if rd == "F" and g.get("homePoints") is not None), None)
        if not champ_game:
            return None
        top4 = sorted([n for n in ranks if ranks[n] <= 4], key=lambda n: ranks[n])[:4]
        if len(top4) < 4:
            return None
        seed = {n: i + 1 for i, n in enumerate(top4)}
        sf = []
        for a, b in ((top4[0], top4[3]), (top4[1], top4[2])):   # 1v4, 2v3
            gm = next((g for g in fbs_games if {norm(g["homeTeam"]), norm(g["awayTeam"])} == {a, b}), None)
            if gm:
                sf.append(_game_slot(gm))
        return _finalize("cfp4", 4, {"SF": sf, "F": [_game_slot(champ_game)]}, meta, seed)

    # ── 12-team era: rounds come straight from the game notes ────────────────
    hosts = {norm(g["homeTeam"]) for rd, g in cfp if rd == "R1"}
    visitors = {norm(g["awayTeam"]) for rd, g in cfp if rd == "R1"}
    played = hosts | visitors
    byes = {norm(g[s + "Team"]) for rd, g in cfp if rd == "QF"
            for s in ("home", "away") if norm(g[s + "Team"]) not in played}
    seed = {}
    for tier, base in ((sorted(byes, key=lambda n: ranks.get(n, 999)), 1),
                       (sorted(hosts, key=lambda n: ranks.get(n, 999)), 5),
                       (sorted(visitors, key=lambda n: ranks.get(n, 999)), 9)):
        for i, n in enumerate(tier):
            seed[n] = base + i
    rounds_raw = {"R1": [], "QF": [], "SF": [], "F": []}
    for rd, g in cfp:
        rounds_raw[rd].append(_game_slot(g))
    return _finalize("cfp12", 12, rounds_raw, meta, seed)


def build_season_espn(year):
    """Fallback bracket from ESPN's postseason scoreboard (no API quota). Gives the
    round, teams, logos, scores, winners and the CFP seed (curatedRank) directly,
    and renders in-progress brackets (unplayed games show blank)."""
    import build_data as bd
    events = []
    for wk in range(1, 6):
        try:
            d = bd.fetch(f"{bd.ESPN}/site/v2/sports/football/college-football/scoreboard"
                         f"?groups=80&dates={year}&seasontype=3&week={wk}&limit=200",
                         f"cfp_espn_{year}_w{wk}", ttl_days=0.25)
        except Exception:
            continue
        events += d.get("events", [])

    def note(e):
        n = e["competitions"][0].get("notes") or []
        return (n[0].get("headline") if n else e.get("name") or "").lower()

    def rd(t):
        if "college football playoff" not in t:
            return None
        return ("R1" if "first round" in t else "QF" if "quarterfinal" in t
                else "SF" if "semifinal" in t else "F" if "national champ" in t else None)

    def slot(c, played):
        t = c["team"]
        sc = c.get("score")
        sd = (c.get("curatedRank") or {}).get("current")
        if not (isinstance(sd, int) and 1 <= sd <= 12):  # ESPN uses 99 for a TBD/unseeded team
            sd = None
        return {"abbr": t.get("abbreviation") or t.get("shortDisplayName") or "TBD",
                "team": t.get("location") or t.get("shortDisplayName") or t.get("displayName") or "TBD",
                "logo": t.get("logo"),
                "seed": sd,
                "score": (int(sc) if played and sc not in (None, "") else None)}

    rounds = {"R1": [], "QF": [], "SF": [], "F": []}
    for e in events:
        r = rd(note(e))
        if not r:
            continue
        comp = e["competitions"][0]
        cs = comp.get("competitors", [])
        home = next((c for c in cs if c.get("homeAway") == "home"), None)
        away = next((c for c in cs if c.get("homeAway") == "away"), None)
        if not home or not away:
            continue
        if (home["team"].get("abbreviation") in (None, "TBD")) and (away["team"].get("abbreviation") in (None, "TBD")):
            continue  # SF/F not set yet
        played = bool(comp.get("status", {}).get("type", {}).get("completed"))
        winner = ("top" if home.get("winner") else "bottom" if away.get("winner") else None) if played else None
        rounds[r].append({"top": slot(home, played), "bottom": slot(away, played), "winner": winner})

    rounds = {k: v for k, v in rounds.items() if v}
    if not rounds:
        return None
    for v in rounds.values():
        v.sort(key=lambda g: min(g["top"]["seed"] or 99, g["bottom"]["seed"] or 99))
    champ = None
    if rounds.get("F") and rounds["F"][0]["winner"]:
        f = rounds["F"][0]; champ = f[f["winner"]]
    fmt = "cfp12" if ("R1" in rounds or "QF" in rounds) else "cfp4"
    return {"format": fmt, "field_size": 12 if fmt == "cfp12" else 4, "rounds": rounds, "champion": champ}


def _attach_winp(s, year):
    """Add each team's model win probability for its actual matchup, from the same
    end-of-season Elo the projected bracket uses (R1 higher seed hosts; else neutral)."""
    try:
        import build_data as bd
        teams = json.loads((OUT / "elo.json").read_text())[str(year)]["teams"]
    except Exception:
        return s
    elo = {t["abbr"]: t["elo"] for t in teams}
    nm = {norm(t["name"]): t["elo"] for t in teams}
    look = lambda sl: elo.get(sl["abbr"]) if sl["abbr"] in elo else nm.get(norm(sl["team"]))
    for rd, games in s["rounds"].items():
        for g in games:
            ea, eb = look(g["top"]), look(g["bottom"])
            if ea is None or eb is None:
                g["top"]["winP"] = g["bottom"]["winP"] = None
                continue
            p = bd.win_prob(ea, eb, bd.HFA if rd == "R1" else 0.0)  # top is the home/host side
            g["top"]["winP"], g["bottom"]["winP"] = round(p, 3), round(1 - p, 3)
    return s


def main():
    import time
    # start from the committed file so a transient CFBD failure for one season
    # can never DROP a bracket we already have — we only ever overwrite on success
    out = {}
    if (OUT / "playoffs.json").exists():
        try:
            out = json.loads((OUT / "playoffs.json").read_text())
        except Exception:
            out = {}
    for y in range(FIRST, time.gmtime().tm_year + 1):
        s = build_season(y)                 # CFBD (richest; cached historicals)
        src = "cfbd"
        if not s:
            s = build_season_espn(y)        # ESPN fallback (quota-free, in-progress)
            src = "espn"
        if s:
            _attach_winp(s, y)
            out[str(y)] = s
            n = sum(len(v) for v in s["rounds"].values())
            ch = s["champion"]["abbr"] if s["champion"] else "in progress"
            print(f"  {y} [{s['format']}/{src}]: {n} games, champion {ch}")
        elif str(y) in out:
            print(f"  {y}: build failed — keeping existing bracket")
    OUT.mkdir(exist_ok=True)
    (OUT / "playoffs.json").write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {OUT}/playoffs.json ({len(out)} seasons)")


if __name__ == "__main__":
    main()
