"""Review notes people sent in from the site (Settings → Send your notes).

Usage:
  python -I -X utf8 scripts/review_notes.py FILE [FILE ...]            # list, numbered
  python -I -X utf8 scripts/review_notes.py FILE --apply 1,3,5         # accept those
  python -I -X utf8 scripts/review_notes.py FILE --apply all

Each suggestion is shown next to what the site says now. Accepting one writes
its answers into the curated data:

  step, duck, throw break  -> data/curated/notes.json  (for every main)
  punish (note for a main) -> data/curated/matchups.json, adding the move to
                              matchup_situations.json if it isn't there yet
                              (copied from the local applay_situations.json
                              when Applay has it, without Applay's labels)

Written notes are only printed: turn the good ones into a tip or answer by
hand. Rebuild afterwards: python -I -X utf8 scripts/build_web_data.py
Full backups from "Download backup" work too.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CURATED = ROOT / "data" / "curated"
WEB = ROOT / "web" / "public" / "data"


def slugify_input(cmd):  # same as build_web_data.py
    c = (cmd or "").replace("\u200b", "")
    c = re.sub(r"(?<=[A-Za-z])\+", "", c)
    c = re.sub(r"(?<=[A-Za-z]),(?=[A-Za-z])", "", c)
    return c.replace("/", "|").replace(" ", "_")


def load(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def save(path, data):
    Path(path).write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


def site_moves():
    """move id -> (char slug, move) from the built site data."""
    out = {}
    for c in load(WEB / "index.json")["characters"]:
        for m in load(WEB / "chars" / f"{c['slug']}.json")["moves"]:
            out[m["id"].replace("\u200b", "")] = (c["slug"], m)
    return out


def read_notes(paths):
    """Notes from share files ("tk-share") and full backups ("tk")."""
    notes = []
    for p in paths:
        data = load(p)
        if data.get("app") == "tk-share":
            for n in data["notes"]:
                notes.append({**n, "from": data.get("from") or Path(p).name})
        elif data.get("app") == "tk":
            for key, n in data["notes"].items():
                move_id, main = key.split("|")
                if (n.get("note") or "").strip() or n.get("answers"):
                    notes.append({"moveId": move_id, "as": None if main == "*" else main,
                                  "note": n.get("note"), "answers": n.get("answers"), "from": Path(p).name})
        else:
            sys.exit(f"{p}: not a notes file from the site")
    return notes


def describe(c):
    hit = f" hit {c['hit']}" if c.get("hit") else ""
    if c["type"] == "step":
        return f"step {c.get('direction')}{hit}" + (f" on {c['timing']}" if c.get("timing") else "")
    if c["type"] == "duck":
        return f"duck{hit}"
    return None


def current(m, main):
    now = [d for d in (describe(c) for c in m.get("counters") or []) if d]
    if m.get("throw_break"):
        now.append(f"break {m['throw_break']}")
    answer = (m.get("matchup") or {}).get("answers", {}).get(main) if main else None
    if answer:
        now.append(f"{main}'s answer: {answer}")
    return "; ".join(now) or "nothing"


def answer_text(a):
    out = []
    if a.get("step"):
        s = a["step"]
        out.append(f"step {s['dir']}" + (f" hit {s['hit']}" if s.get("hit") else "") + (f" on {s['on']}" if s.get("on") else ""))
    if a.get("duck"):
        out.append(f"duck hit {a['duck']['hit']}")
    if a.get("break"):
        out.append(f"break {a['break']}")
    if a.get("punish"):
        out.append(f"punish with {a['punish']}")
    return "; ".join(out)


def apply(n, char, m, notes_cur, situations, matchups, applay_situations):
    a = n.get("answers") or {}
    entry = notes_cur.setdefault(char, {}).setdefault(m["command"], {})
    done = []
    if a.get("step"):
        entry["step"] = {k: v for k, v in {"dir": a["step"]["dir"], "on": a["step"].get("on"),
                                            "hit": a["step"].get("hit")}.items() if v}
        done.append("step")
    if a.get("duck"):
        entry["duck"] = {"hit": a["duck"]["hit"]}
        done.append("duck")
    if a.get("break"):
        entry["throw_break"] = a["break"]
        done.append("break")
    if not entry:
        notes_cur[char].pop(m["command"])
    if a.get("punish") and n.get("as"):
        # look in yours, then Applay's local list; the answer always goes in your
        # public files, so copy an Applay situation over (without Applay's labels)
        def find(table):
            return next((k for k, s in table.items()
                         if k != "_about" and s.get("char") == char and slugify_input(s["move"]).lower() == m["slug"].lower()), None)
        sid = find(situations)
        if not sid:
            sid = find(applay_situations)
            if sid:
                situations[sid] = {k: v for k, v in applay_situations[sid].items() if k != "labels"}
            else:
                sid = f"{char}-{m['slug'].lower()}"
                situations[sid] = {"char": char, "move": m["command"]}
        matchups.setdefault(n["as"], {})[sid] = a["punish"]
        done.append(f"punish for {n['as']}")
    return done


def main():
    args = sys.argv[1:]
    picks = None
    if "--apply" in args:
        i = args.index("--apply")
        picks = args[i + 1]
        del args[i:i + 2]
    if not args:
        sys.exit(__doc__)
    moves = site_moves()
    notes = read_notes(args)

    rows = []
    for n in notes:
        hit = moves.get(n["moveId"].replace("\u200b", ""))
        rows.append((n, hit))
    for i, (n, hit) in enumerate(rows, 1):
        who = f"as {n['as']}" if n.get("as") else "every main"
        if not hit:
            print(f"[{i}] ?? {n['moveId']}: move not found on the site ({n['from']})")
            continue
        char, m = hit
        print(f"[{i}] {char} {m['command']}" + (f" ({m['name']})" if m.get("name") else "") + f"  · {who} · from {n['from']}")
        if n.get("answers"):
            print(f"     suggests: {answer_text(n['answers'])}")
            print(f"     site now: {current(m, n.get('as'))}")
        if (n.get("note") or "").strip():
            print(f"     note: {n['note'].strip()}")

    if picks is None:
        print("\nAccept with --apply 1,3,5 (or all). Written notes are only printed.")
        return
    chosen = range(1, len(rows) + 1) if picks == "all" else [int(x) for x in picks.split(",") if x.strip()]
    notes_cur = load(CURATED / "notes.json")
    situations = load(CURATED / "matchup_situations.json")
    matchups = load(CURATED / "matchups.json")
    applay_situations = load(CURATED / "applay_situations.json") if (CURATED / "applay_situations.json").exists() else {}
    for i in chosen:
        n, hit = rows[i - 1]
        if not hit:
            print(f"[{i}] skipped: move not found")
            continue
        done = apply(n, hit[0], hit[1], notes_cur, situations, matchups, applay_situations)
        print(f"[{i}] {hit[0]} {hit[1]['command']}: " + (", ".join(done) if done else "nothing to apply (note only)"))
    save(CURATED / "notes.json", notes_cur)
    save(CURATED / "matchup_situations.json", situations)
    save(CURATED / "matchups.json", matchups)
    print("Saved. Rebuild: python -I -X utf8 scripts/build_web_data.py")


if __name__ == "__main__":
    main()
