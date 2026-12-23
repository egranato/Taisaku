"""Snapshot the full Tekken 8 move table from Wavu Wiki.

Usage: python -I scripts/sync_wavu.py [data_root]
       python -I scripts/sync_wavu.py --stances-only   (add stances.json to the latest snapshot)
Writes <data_root>/wavu/snapshots/YYYY-MM-DD/raw.json (every row, as returned),
stances.json (stance names from each movelist page's section headings)
and manifest.json. Normalizing happens in normalize.py.

Wavu's cargoquery currently errors on any where= clause, so this pages
through the whole table (ordered by internal id) and filters locally.
"""
import datetime
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://wavu.wiki/w/api.php"
UA = {"User-Agent": "Mozilla/5.0 (personal frame data backup)"}
FIELDS = [
    "_pageName=page", "id", "num", "name", "input", "alias", "alt", "parent",
    "image", "video", "target", "damage", "reach", "tracksLeft", "tracksRight",
    "startup", "recv", "tot", "crush", "block", "hit", "ch", "notes",
]
PAGE = 500
DELAY = 1.0


def query(**params):
    params = {"action": "cargoquery", "format": "json", "tables": "Move", **params}
    url = API + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        data = json.loads(r.read().decode("utf-8"))
    if "error" in data:
        raise RuntimeError(data["error"].get("info", data["error"]))
    return [row["title"] for row in data["cargoquery"]]


def parse_page(page):
    params = {"action": "parse", "format": "json", "page": page, "prop": "wikitext"}
    req = urllib.request.Request(API + "?" + urllib.parse.urlencode(params), headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        data = json.loads(r.read().decode("utf-8"))
    if "error" in data:
        raise RuntimeError(data["error"].get("info", data["error"]))
    return data["parse"]["wikitext"]["*"]


def fetch_stances(pages, out):
    """Stance names from movelist section headings like "KIN (''Kincho'')"."""
    stances = {}
    for page in sorted(pages):
        if not page.endswith(" movelist") or page.startswith("Generic"):
            continue
        character = page[: -len(" movelist")]
        try:
            text = parse_page(page)
        except Exception as e:  # one bad page shouldn't sink the sync
            print(f"  stances: {character}: {e}")
            continue
        found = {}
        for code, name in re.findall(r"^=+\s*([A-Za-z][A-Za-z0-9]{1,5})\s*\(''(.+?)''\)\s*=+\s*$", text, re.M):
            found[code] = html.unescape(name).strip()
        stances[character] = found
        time.sleep(DELAY)
    (out / "stances.json").write_text(json.dumps(stances, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"  stance names for {len(stances)} characters")


def main():
    if "--stances-only" in sys.argv:
        snap = sorted((Path(__file__).resolve().parent.parent / "data" / "wavu" / "snapshots").iterdir())[-1]
        rows = json.loads((snap / "raw.json").read_text(encoding="utf-8"))
        fetch_stances({r["page"] for r in rows}, snap)
        return
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "data"
    today = datetime.date.today().isoformat()
    out = root / "wavu" / "snapshots" / today
    out.mkdir(parents=True, exist_ok=True)

    expected = int(query(fields="COUNT(*)=n")[0]["n"])
    print(f"Wavu reports {expected} moves")

    rows, offset = [], 0
    while True:
        batch = query(fields=",".join(FIELDS), order_by="Move._ID", limit=PAGE, offset=offset)
        rows.extend(batch)
        print(f"  {len(rows)}/{expected}")
        if len(batch) < PAGE:
            break
        offset += PAGE
        time.sleep(DELAY)

    # Cargo HTML-escapes string fields; undo that so the raw file is readable.
    for row in rows:
        for k, v in row.items():
            if isinstance(v, str):
                row[k] = html.unescape(v)

    ids = [r["id"] for r in rows]
    dupes = sorted({i for i in ids if ids.count(i) > 1})
    if len(rows) != expected:
        print(f"WARNING: got {len(rows)} rows, expected {expected}")
    if dupes:
        print(f"WARNING: {len(dupes)} duplicate ids, e.g. {dupes[:5]}")

    (out / "raw.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    fetch_stances({r["page"] for r in rows}, out)
    manifest = {
        "source": API,
        "fetched_at": datetime.datetime.now().isoformat(timespec="seconds"),
        "rows": len(rows),
        "expected": expected,
        "duplicate_ids": dupes,
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Saved to {out}")


if __name__ == "__main__":
    main()
