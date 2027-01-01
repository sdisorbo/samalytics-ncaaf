"""Find a freely licensed Wikimedia Commons photo for a player or coach.

Run: python3 scripts/photos.py "Full Name"

Prints one or more candidate `cover` blocks (image URL plus artist, license and
Commons page) for the article author to choose from. Because people share names,
ALWAYS open the printed `page` URL and confirm the photo is the right person in
the right sport before using it. Only links and credits are printed, not images.
"""
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

AGENT = {"User-Agent": "samalytics-photos/0.1 (college sports site)"}


def get(url, params, want=None):
    """Fetch JSON. Retries on HTTP 429 and on a 200 body that is missing the
    expected key `want` (Wikidata sometimes answers with a maxlag/ratelimit
    error body), so a transient hiccup never crashes the run."""
    q = url + "?" + urllib.parse.urlencode(params)
    for wait in (3, 12, 30, None):
        try:
            with urllib.request.urlopen(urllib.request.Request(q, headers=AGENT), timeout=60) as r:
                data = json.load(r)
            if want is None or (isinstance(data, dict) and want in data):
                return data
            if wait is None:
                return data
            time.sleep(wait)
        except urllib.error.HTTPError as e:
            if e.code != 429 or wait is None:
                raise
            time.sleep(max(wait, int(e.headers.get("Retry-After") or 0)))
    return {}


def plain(text):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", text or "")).split())


def main():
    if len(sys.argv) < 2 or not sys.argv[1].strip():
        print('usage: python3 scripts/photos.py "Full Name"')
        sys.exit(1)
    name = sys.argv[1].strip()

    hits = get("https://www.wikidata.org/w/api.php", {
        "action": "wbsearchentities", "format": "json", "language": "en",
        "type": "item", "limit": 8, "search": name}, want="search").get("search", [])
    if not hits:
        print(f'No Wikidata entity found for "{name}". Use a team-logo cover instead.')
        return

    ids = [h["id"] for h in hits]
    ents = get("https://www.wikidata.org/w/api.php", {
        "action": "wbgetentities", "format": "json", "ids": "|".join(ids),
        "props": "claims|descriptions|labels", "languages": "en"}, want="entities").get("entities", {})

    candidates = []  # (qid, label, description, "File:...")
    for qid in ids:
        e = ents.get(qid, {})
        claims = e.get("claims", {})
        # must be a human (P31 = Q5) with an image (P18)
        is_human = any(c.get("mainsnak", {}).get("datavalue", {}).get("value", {}).get("id") == "Q5"
                       for c in claims.get("P31", []))
        imgs = claims.get("P18", [])
        if not is_human or not imgs:
            continue
        fname = imgs[0].get("mainsnak", {}).get("datavalue", {}).get("value")
        if not fname:
            continue
        label = e.get("labels", {}).get("en", {}).get("value", name)
        desc = e.get("descriptions", {}).get("en", {}).get("value", "")
        candidates.append((qid, label, desc, "File:" + fname.replace("_", " ")))

    if not candidates:
        print(f'No free Commons photo linked from Wikidata for "{name}". Use a team-logo cover instead.')
        return

    titles = sorted({c[3] for c in candidates})
    info = {}
    for i in range(0, len(titles), 25):
        got = get("https://commons.wikimedia.org/w/api.php", {
            "action": "query", "format": "json", "formatversion": 2, "prop": "imageinfo",
            "iiprop": "url|extmetadata", "iiurlwidth": 400,
            "iiextmetadatafilter": "Artist|LicenseShortName", "titles": "|".join(titles[i:i + 25])})
        for page in got.get("query", {}).get("pages", []):
            if "imageinfo" in page:
                info[page["title"]] = page["imageinfo"][0]
        time.sleep(0.5)

    shown = 0
    for qid, label, desc, title in candidates:
        i = info.get(title)
        if not i:
            continue
        meta = i.get("extmetadata", {})
        licence = plain(meta.get("LicenseShortName", {}).get("value"))
        if not re.match(r"(CC|Public domain|No restrictions)", licence, re.I):
            continue
        cover = {
            "url": i["thumburl"].split("?")[0],
            "alt": label,
            "artist": plain(meta.get("Artist", {}).get("value"))[:80] or "unknown author",
            "license": licence,
            "page": i["descriptionurl"],
        }
        print(f"\n# {label} — {desc or 'no description'}  ({qid})")
        print("# VERIFY this is the right person in the right sport by opening the page URL above.")
        print('"cover": ' + json.dumps(cover, ensure_ascii=False, indent=2) + ",")
        shown += 1

    if not shown:
        print(f'Found photos for "{name}" but none are freely licensed. Use a team-logo cover instead.')


if __name__ == "__main__":
    main()
