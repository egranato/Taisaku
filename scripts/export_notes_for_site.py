"""Turn tk.py notes (data/notes/*.json) into a backup the website can restore.

Usage: python -I scripts/export_notes_for_site.py [out_file]
Default output: data/notes/site-backup.json. On the site: Settings > Restore from backup.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NOTES = ROOT / "data" / "notes"


def main():
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else NOTES / "site-backup.json"
    profile = NOTES / "profile.json"
    main_slug = json.loads(profile.read_text(encoding="utf-8")).get("main") if profile.exists() else None

    notes = {}
    for f in sorted(NOTES.glob("*.json")):
        if f.name in ("profile.json", out.name):
            continue
        for n in json.loads(f.read_text(encoding="utf-8")).get("moves", []):
            entry = {k: n[k] for k in ("status", "note", "counters", "updated") if n.get(k)}
            notes[f"{n['id']}|{n.get('as') or '*'}"] = entry

    out.write_text(json.dumps({"app": "tk", "version": 1, "main": main_slug, "notes": notes},
                              ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(notes)} notes -> {out}")


if __name__ == "__main__":
    main()
