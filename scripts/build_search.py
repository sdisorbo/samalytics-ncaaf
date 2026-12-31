#!/usr/bin/env python3
"""Build data/search.json — a committed team index for the global search box, so
team search does not depend on the live CollegeFootballData API at request time
(the free tier's monthly quota can be exhausted, which used to blank the box).

One cheap CFBD call (/teams/fbs), served from the on-disk cache when fresh. On
failure it keeps the existing data/search.json untouched. Player search still
goes to the live API — there is no local roster to index — so it recovers on its
own when the quota resets.
"""
import json
from pathlib import Path

import cfbd

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "search.json"


def _hex(c):
    if not c:
        return "#7A7A7A"
    return c if c.startswith("#") else f"#{c}"


def main():
    meta = json.loads((ROOT / "data" / "teams.json").read_text())  # abbr -> {name,color,logo,conf}
    logo_by_abbr = {a: m.get("logo") for a, m in meta.items()}
    try:
        fbs = cfbd.get("/teams/fbs")
    except Exception as e:  # rate-limited / offline — don't clobber the committed index
        print(f"CFBD unavailable ({e}); keeping existing search.json")
        return

    teams = []
    for t in fbs:
        abbr = t.get("abbreviation")
        logos = t.get("logos") or []
        teams.append({
            "school": t.get("school"),
            "abbr": abbr,
            "mascot": t.get("mascot"),
            "conference": t.get("conference"),
            "logo": logo_by_abbr.get(abbr) or (logos[0] if logos else None),
            "color": _hex(t.get("color")),
        })
    teams = [t for t in teams if t["school"]]
    teams.sort(key=lambda x: x["school"])
    OUT.write_text(json.dumps({"teams": teams}, separators=(",", ":")))
    print(f"wrote {OUT} ({len(teams)} teams)")


if __name__ == "__main__":
    main()
