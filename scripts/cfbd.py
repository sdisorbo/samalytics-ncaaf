"""Thin cached client for the CollegeFootballData API (https://collegefootballdata.com).

Reads the key from CFBD_API_KEY (or a local .env next to the project). Responses
are cached under scripts/.cache/cfbd/ so re-runs during model development are
free and don't hammer the API.
"""
import json
import os
import time
import urllib.parse
import urllib.request
from pathlib import Path

BASE = "https://api.collegefootballdata.com"
CACHE = Path(__file__).resolve().parent / ".cache" / "cfbd"

# Circuit breaker: once the API hard-rate-limits us (free-tier monthly quota
# exhausted → every call 429s), stop retrying for the rest of the process so a
# build doesn't spend an hour backing off call after call. Cached reads still
# work; callers that can fall back (e.g. build_playoffs → ESPN) do so at once.
_DOWN = False


def _load_env():
    if os.environ.get("CFBD_API_KEY"):
        return os.environ["CFBD_API_KEY"]
    envp = Path(__file__).resolve().parent.parent / ".env"
    if envp.exists():
        for line in envp.read_text().splitlines():
            line = line.strip()
            if line.startswith("CFBD_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    return None


def get(path: str, ttl_days: float = 120.0, **params):
    """GET /path?params -> parsed JSON, cached. Raises if no key / on error."""
    global _DOWN
    key = _load_env()
    if not key:
        raise RuntimeError("CFBD_API_KEY not set. Put it in samalytics-ncaaf/.env")
    qs = urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
    url = f"{BASE}{path}" + (f"?{qs}" if qs else "")
    CACHE.mkdir(parents=True, exist_ok=True)
    ck = CACHE / (path.strip("/").replace("/", "_") + "__" + qs.replace("&", "_").replace("=", "-") + ".json")
    if ck.exists() and (time.time() - ck.stat().st_mtime) < ttl_days * 86400:
        return json.loads(ck.read_text())
    if _DOWN:  # already rate-limited this run — don't waste minutes backing off again
        raise RuntimeError("CFBD rate-limited earlier this run; skipping live call")
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {key}", "Accept": "application/json"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.loads(r.read().decode())
            ck.write_text(json.dumps(data))
            time.sleep(0.4)  # be polite to the free tier
            return data
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 2:      # rate limited -> a couple of quick retries
                time.sleep(1.0 * (attempt + 1))
                continue
            if e.code == 429:
                _DOWN = True  # quota is spent; stop hammering it for the rest of the process
            raise
