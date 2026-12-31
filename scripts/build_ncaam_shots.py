#!/usr/bin/env python3
"""
build_ncaam_shots.py — season shot-zone profiles for every D-I men's team, for
the team pages' shot charts. ESPN's game play-by-play tags each shot with court
coordinates (basket at ~(25,0), 1 unit ≈ 1 foot) already normalized to one
half-court, so we bin every field-goal attempt into zones and tally make/attempt
per team across the season.

Heavy (one fetch per completed game, ~3k games) but game summaries are immutable
once final, so the cache makes reruns cheap. Wire it in weekly.

Output: data/ncaam/shots.json  {abbr: {zones: {zone: [made, att]}, made, att}}

Usage: python scripts/build_ncaam_shots.py
"""
import json
import time
import datetime
import urllib.request
import urllib.error
from collections import defaultdict
from pathlib import Path

SEASON = 2027
START = datetime.date(2026, 11, 1)
TODAY = datetime.date.today()

OUT = Path(__file__).resolve().parent.parent / "data" / "ncaam"
CACHE = Path(__file__).resolve().parent / ".cache" / "ncaam"
SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball"

ZONES = ["rim", "paint", "mid", "c3L", "c3R", "w3L", "w3R", "t3"]


def fetch(url, key, ttl_days=120.0):
    CACHE.mkdir(parents=True, exist_ok=True)
    fp = CACHE / (key + ".json")
    if fp.exists() and (time.time() - fp.stat().st_mtime) < ttl_days * 86400:
        try:
            return json.loads(fp.read_text())
        except Exception:
            pass
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "curl/8.1"})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.loads(r.read().decode())
            fp.write_text(json.dumps(data))
            return data
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if attempt == 2:
                return None
            time.sleep(1.0 * (attempt + 1))
    return None


def zone_of(x, y, is_three):
    dx, dy = x - 25, y
    dist = (dx * dx + dy * dy) ** 0.5
    if is_three or dist >= 22:
        if dy <= 10 and abs(dx) >= 17:
            return "c3L" if dx < 0 else "c3R"
        if abs(dx) < 8:
            return "t3"
        return "w3L" if dx < 0 else "w3R"
    if dist <= 4:
        return "rim"
    if dist <= 9:
        return "paint"
    return "mid"


def main():
    # collect completed event ids + team id→abbr from the season's scoreboards
    events, abbr = {}, {}
    d = START
    while d <= TODAY:
        recent = abs((TODAY - d).days) <= 2
        sb = fetch(f"{SITE}/scoreboard?dates={d.strftime('%Y%m%d')}&groups=50&limit=400",
                   f"sb_{d.strftime('%Y%m%d')}", ttl_days=0.1 if recent else 120)
        d += datetime.timedelta(days=1)
        for ev in (sb or {}).get("events", []):
            comp = (ev.get("competitions") or [{}])[0]
            if not comp.get("status", {}).get("type", {}).get("completed"):
                continue
            events[ev["id"]] = True
            for c in comp.get("competitors", []):
                t = c["team"]
                if t.get("id"):
                    abbr[t["id"]] = t.get("abbreviation") or t.get("shortDisplayName") or t["id"]

    zones = defaultdict(lambda: {z: [0, 0] for z in ZONES})
    done = 0
    for i, eid in enumerate(events):
        s = fetch(f"{SITE}/summary?event={eid}", f"sum_{eid}", ttl_days=120)
        if not s:
            continue
        done += 1
        for p in s.get("plays", []):
            if not p.get("shootingPlay"):
                continue
            c = p.get("coordinate")
            if not c or c.get("x") is None:
                continue
            txt = (p.get("text") or "").lower()
            if "free throw" in txt:
                continue
            tid = (p.get("team") or {}).get("id")
            if tid not in abbr:
                continue
            z = zone_of(c["x"], c["y"], "three" in txt)
            cell = zones[abbr[tid]][z]
            cell[1] += 1
            if p.get("scoringPlay"):
                cell[0] += 1
        if (i + 1) % 400 == 0:
            print(f"  …{i + 1}/{len(events)} games")

    out = {}
    for ab, zs in zones.items():
        made = sum(v[0] for v in zs.values())
        att = sum(v[1] for v in zs.values())
        if att:
            out[ab] = {"zones": zs, "made": made, "att": att}

    if not out:
        print("no shot data gathered — keeping existing shots.json")
        return
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "shots.json").write_text(json.dumps(out, separators=(",", ":")))
    print(f"shots: {len(out)} teams from {done}/{len(events)} games")


if __name__ == "__main__":
    main()
