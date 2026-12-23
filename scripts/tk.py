"""Query moves and track your own counters, from the point of view of your main.

  python -I scripts/tk.py me shaheen                      pick your character (like the top of a page)
  python -I scripts/tk.py show king b3                    one move, with your punish and your notes
  python -I scripts/tk.py list paul --actionable          strings you can do something about
  python -I scripts/tk.py list paul --punish              punishable moves, with your punish
  python -I scripts/tk.py note paul "3,2" --status practicing --counter duck:2 --note "..."
  python -I scripts/tk.py note paul "f+1+4" --as armor-king --counter punish::db2,3
  python -I scripts/tk.py ladder                          your punish ladder, startups from Wavu
  python -I scripts/tk.py lab --status to_lab             what to lab next, all characters

Filters for list: --actionable --duck --step --interrupt --punish --launch
                  --strings --tracked --status S --search TEXT
--as MAIN on any command overrides the main picked with `me` (--as none: no main).

With a main picked:
  * punishable moves show your punish from your ladder in data/notes/profile.json:
    the slowest punisher whose Wavu startup fits the guaranteed frames.
    Lows (and blocks that leave you crouching) use your crouching ladder.
  * interrupt gaps count from your fastest standing attack (Yoshimitsu's flash: i6)
  * notes written with --as for that main are shown; other mains' notes are hidden
Statuses: to_lab, practicing, solved
Counter syntax: TYPE[:HIT[:DETAIL]]  e.g. duck:2  step:2:right  interrupt:2:i13
                low_parry:2  power_crush  backdash  wait:3  punish::db2,3
"""
import argparse
import datetime
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NORM = ROOT / "data" / "normalized"
NOTES = ROOT / "data" / "notes"
PROFILE = NOTES / "profile.json"
CURATED_PUNISHES = ROOT / "data" / "curated" / "punishes.json"  # shared with the website
STATUSES = ("to_lab", "practicing", "solved")
COUNTER_TYPES = ("duck", "step", "interrupt", "punish", "low_parry", "parry",
                 "power_crush", "backdash", "block_low", "wait", "other")
LOW_LEVELS = ("l", "sl")


# ---------------------------------------------------------------- loading

def canon(cmd):
    """'f,F+3,1' -> 'ff3,1', 'df+2,1' -> 'df2,1'. Matches how people write inputs."""
    c = (cmd or "").replace("\u200b", "").replace(" ", "").lower()
    c = re.sub(r"(?<=[a-z])\+", "", c)        # direction+button -> directionbutton
    c = re.sub(r"(?<=[a-z]),(?=[a-z])", "", c)  # f,f -> ff
    return c


_index = None


def load_index():
    global _index
    if _index is None:
        _index = json.loads((NORM / "index.json").read_text(encoding="utf-8"))["characters"]
    return _index


def find_character(name):
    flat = lambda s: canon(s).replace("-", "").replace(".", "").replace(" ", "")
    q = flat(name)
    for c in load_index():
        if q in (flat(c["slug"]), flat(c["character"])):
            return c
    matches = [c for c in load_index() if flat(c["slug"]).startswith(q)]
    if len(matches) == 1:
        return matches[0]
    sys.exit(f"Unknown character: {name}")


_moves = {}


def load_moves(slug):
    if slug not in _moves:
        _moves[slug] = json.loads((NORM / "characters" / f"{slug}.json").read_text(encoding="utf-8"))["moves"]
    return _moves[slug]


def load_notes(slug, character):
    path = NOTES / f"{slug}.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return {"character": character, "moves": []}


def save_json(path, doc):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")


def load_profile():
    if PROFILE.exists():
        return json.loads(PROFILE.read_text(encoding="utf-8"))
    return {"main": None, "mains": {}}


def link_notes(moves, notes):
    """Map move id -> list of notes. Falls back to the input if Wavu renamed the id."""
    by_id = {m["id"]: m for m in moves}
    by_cmd = {}
    for m in moves:
        by_cmd.setdefault(canon(m["command"]), m)
    linked, orphans = {}, []
    for n in notes["moves"]:
        m = by_id.get(n["id"]) or by_cmd.get(canon(n.get("command")))
        if m:
            if m["id"] != n["id"]:
                print(f"  relinked note {n['id']} -> {m['id']}")
                n["id"] = m["id"]
            linked.setdefault(m["id"], []).append(n)
        else:
            orphans.append(n)
    return linked, orphans


def find_moves(moves, query):
    q = canon(query)
    exact = [m for m in moves if canon(m["command"]) == q or canon(m.get("alias")) == q]
    if exact:
        return exact
    return [m for m in moves if q in canon(m["command"]) or q in (m["name"] or "").lower()]


def exact_move(moves, query):
    """An exact input or alias match, or exit listing candidates. Never guesses."""
    q = canon(query)
    exact = [m for m in moves if canon(m["command"]) == q]
    exact = exact or [m for m in moves
                      if q in [canon(x) for x in re.split(r"\s*;\s*", m.get("alias") or "")]]
    if len(exact) == 1:
        return exact[0]
    found = exact or find_moves(moves, query)
    print(f"No single exact match for {query!r}. Candidates:" if found else f"No move matches {query!r}.")
    for m in found[:20]:
        print(f"  {m['command']}" + (f"   (alias {m['alias']})" if m.get("alias") else ""))
    sys.exit(1)


# ---------------------------------------------------------------- your main

class Me:
    """The selected main: punish ladder, interrupt speed, which notes to show."""

    def __init__(self, override=None):
        self.profile = load_profile()
        slug = override if override is not None else self.profile.get("main")
        self.slug = None if slug in (None, "", "none") else find_character(slug)["slug"]
        self.name = next((c["character"] for c in load_index() if c["slug"] == self.slug), None)
        self.fastest = (10, "jab")
        self.ladder = {"standing": [], "crouching": []}
        if self.slug:
            self.fastest = fastest_attack(self.slug)
            curated = (json.loads(CURATED_PUNISHES.read_text(encoding="utf-8"))
                       if CURATED_PUNISHES.exists() else {})
            cfg = ({"punishes": curated[self.slug]} if self.slug in curated
                   else self.profile.get("mains", {}).get(self.slug, {}))
            self.ladder = resolve_ladder(self.slug, cfg)

    @property
    def threshold(self):
        return self.fastest[0]

    def punish_for(self, m):
        """Your punish for a move, from the ladder. None if not punishable or no fit."""
        b = m["block"]
        if not self.slug or not b or b["max"] is None or b["max"] > -10:
            return None
        frames = -b["max"]  # guaranteed: the least minus end of the range
        crouching = blocked_crouching(m)
        rung = [p for p in self.ladder["crouching" if crouching else "standing"]
                if p["frames"] is not None and p["frames"] <= frames and not p.get("when")]
        return {"frames": frames, "crouching": crouching,
                "best": max(rung, key=lambda p: p["frames"]) if rung else None}

    def visible(self, notes):
        """Universal notes plus the selected main's. With no main, show everything."""
        return [n for n in notes if not n.get("as") or not self.slug or n["as"] == self.slug]


def blocked_crouching(m):
    """You blocked it crouching if the last hit was a low, or Wavu marks 'c' on block."""
    last = m["levels"][-1]["level"] if m["levels"] else None
    return last in LOW_LEVELS or "crouching" in (m["block"] or {}).get("flags", [])


def fastest_attack(slug):
    """Fastest standing, non-throw attack: Yoshimitsu's flash is i6, most are i10."""
    best = None
    for m in load_moves(slug):
        if m["parent"] or m["states"] or not m["startup_first"] or "throw" in m["properties"]:
            continue
        f = m["startup_first"]["first"]
        if best is None or f < best[0]:
            best = (f, m["command"])
    return best or (10, "jab")


def resolve_ladder(slug, main_cfg):
    """Attach Wavu startups to your punishers. 'frames' in profile overrides Wavu."""
    moves = load_moves(slug)
    out = {"standing": [], "crouching": []}
    for stance in out:
        for p in main_cfg.get("punishes", {}).get(stance, []):
            q = canon(p["move"])
            m = next((x for x in moves if canon(x["command"]) == q), None)
            wavu = m["startup_first"]["first"] if m and m["startup_first"] else None
            out[stance].append({**p, "command": m["command"] if m else p["move"],
                                "frames": p.get("frames", wavu), "wavu_startup": wavu,
                                "found": bool(m)})
    return out


def interrupt_ok(c, threshold):
    return c["type"] == "interrupt" and c["max_startup"] >= threshold


def actionable_types(m, threshold):
    types = {t for t in m["string_counters"] if t != "interrupt"}
    if any(interrupt_ok(c, threshold) for c in m["counters"]):
        types.add("interrupt")
    return types


# ---------------------------------------------------------------- display

def fmt_counter(c):
    t, hit = c["type"], c.get("hit")
    h = f" hit {hit}" if hit else ""
    if t == "duck":
        return f"duck{h}"
    if t == "step":
        d = c.get("direction") or c.get("detail") or ""
        return f"step {d}{h}".replace("  ", " ")
    if t == "interrupt":
        frames = c.get("max_startup") or (c.get("detail") or "").lstrip("i") or "?"
        return f"interrupt{h} (i{frames})"
    if t == "punish":
        v = c.get("on_block", c.get("detail"))
        return "punish" + (f" {v}" if v is not None else "") + (" LAUNCH" if c.get("launch") else "")
    if t == "jails":
        return None
    detail = f" {c['detail']}" if c.get("detail") else ""
    return f"{t.replace('_', ' ')}{h}{detail}"


def auto_counters(m, me):
    out = []
    for c in m["counters"]:
        if c["type"] == "interrupt" and not interrupt_ok(c, me.threshold):
            continue
        if c["type"] == "punish" and me.slug:
            continue  # replaced by your actual punish
        s = fmt_counter(c)
        if s and c["type"] == "interrupt" and c["max_startup"] < 10 and me.slug:
            s += f" only with {me.fastest[1]}: check its hitbox, frames alone may not be enough"
        if s:
            out.append(s)
    p = me.punish_for(m)
    if p:
        where = "crouching " if p["crouching"] else ""
        if p["best"]:
            out.append(f"punish -{p['frames']}: {where}{p['best']['command']} (i{p['best']['frames']})")
        else:
            out.append(f"punish -{p['frames']}: nothing in your {where or 'standing '}ladder fits")
    return out


def note_line(n):
    mine = "; ".join(filter(None, (fmt_counter(c) for c in n.get("counters", []))))
    who = f"as {n['as']} " if n.get("as") else ""
    return f"[{who}{n.get('status', '?')}] {mine}{(' | ' + n['note']) if n.get('note') else ''}"


def show(moves, linked, me, character=None):
    if not moves:
        print("  (no moves match)")
        return
    for m in moves:
        head = f"{(character + ' ') if character else ''}{m['command']}"
        b = m["block"]["text"] if m["block"] else "-"
        print(f"{head:26} {m['hit_level'] or '-':12} {m['startup'] or '-':12} "
              f"blk {b:8} {'; '.join(auto_counters(m, me)) or '-'}")
        for n in me.visible(linked.get(m["id"], [])):
            print(f"{'':26} {note_line(n)}")


def banner(me):
    if me.slug:
        print(f"As {me.name} (fastest attack i{me.fastest[0]}: {me.fastest[1]})")


# ---------------------------------------------------------------- commands

def cmd_me(a):
    prof = load_profile()
    if a.main is None:
        print(f"Selected main: {prof.get('main') or 'none'}")
        print(f"Mains with a ladder: {', '.join(prof.get('mains', {})) or 'none'}")
        return
    slug = None if a.main == "none" else find_character(a.main)["slug"]
    prof["main"] = slug
    save_json(PROFILE, prof)
    banner(Me())
    if slug and slug not in prof.get("mains", {}):
        print("  (no punish ladder yet for this character: add one in data/notes/profile.json)")


def cmd_show(a):
    me = Me(a.as_main)
    c = find_character(a.character)
    moves = load_moves(c["slug"])
    m = exact_move(moves, a.command)
    linked, _ = link_notes(moves, load_notes(c["slug"], c["character"]))
    banner(me)
    adv = lambda x: x["text"] if x else "-"
    print(f"\n{c['character']} {m['command']}" + (f"  \"{m['name']}\"" if m["name"] else ""))
    print(f"  {m['hit_level'] or '-'}   startup {m['startup'] or '-'}   damage {m['damage'] or '-'}")
    print(f"  block {adv(m['block'])}   hit {adv(m['hit'])}   counter {adv(m['counter_hit'])}"
          f"   recovery {adv(m['recovery'])}")
    if m["properties"]:
        print(f"  {', '.join(p.replace('_', ' ') for p in m['properties'])}")
    counters = auto_counters(m, me)
    if counters:
        print("\n  What you can do:")
        for s in counters:
            print(f"    - {s}")
    notes = me.visible(linked.get(m["id"], []))
    if notes:
        print("\n  Your notes:")
        for n in notes:
            print(f"    - {note_line(n)}")
    if m["notes"]:
        print("\n  Wavu:")
        for n in m["notes"]:
            print(f"    - {n}")


def cmd_list(a):
    me = Me(a.as_main)
    c = find_character(a.character)
    moves = load_moves(c["slug"])
    linked, orphans = link_notes(moves, load_notes(c["slug"], c["character"]))
    linked = {k: me.visible(v) for k, v in linked.items() if me.visible(v)}
    sel = moves
    if a.strings:
        sel = [m for m in sel if m["parent"]]
    if a.search:
        sel = [m for m in find_moves(moves, a.search) if m in sel]
    if a.actionable:
        sel = [m for m in sel if actionable_types(m, me.threshold) or m["id"] in linked]
    for t in ("duck", "step", "interrupt"):
        if getattr(a, t):
            sel = [m for m in sel if t in actionable_types(m, me.threshold)
                   or any(x["type"] == t for n in linked.get(m["id"], []) for x in n.get("counters", []))]
    if a.punish or a.launch:
        sel = [m for m in sel if m["block"] and m["block"]["max"] is not None
               and m["block"]["max"] <= (-15 if a.launch else -10)]
    if a.tracked:
        sel = [m for m in sel if m["id"] in linked]
    if a.status:
        sel = [m for m in sel if any(n.get("status") == a.status for n in linked.get(m["id"], []))]
    banner(me)
    print(f"{c['character']}: {len(sel)} moves")
    show(sel, linked, me)
    for o in orphans:
        print(f"  ! note for {o['id']} ({o.get('command')}) no longer matches a move")


def parse_counter(spec):
    parts = spec.split(":")
    if parts[0] not in COUNTER_TYPES:
        sys.exit(f"Unknown counter type {parts[0]!r}; use one of {', '.join(COUNTER_TYPES)}")
    c = {"type": parts[0]}
    if len(parts) > 1 and parts[1]:
        c["hit"] = int(parts[1])
    if len(parts) > 2 and parts[2]:
        c["detail"] = ":".join(parts[2:])
    return c


def cmd_note(a):
    c = find_character(a.character)
    moves = load_moves(c["slug"])
    move = exact_move(moves, a.command)
    who = None if a.as_main in (None, "none") else find_character(a.as_main)["slug"]

    doc = load_notes(c["slug"], c["character"])
    linked, _ = link_notes(moves, doc)
    n = next((x for x in linked.get(move["id"], []) if x.get("as") == who), None)
    if n is None:
        n = {"id": move["id"], "command": move["command"], "status": "to_lab", "counters": []}
        if who:
            n["as"] = who
        doc["moves"].append(n)
    if a.status:
        n["status"] = a.status
    if a.clear_counters:
        n["counters"] = []
    for spec in a.counter or []:
        n["counters"].append(parse_counter(spec))
    if a.note is not None:
        n["note"] = a.note
    n["command"] = move["command"]
    n["updated"] = datetime.date.today().isoformat()
    save_json(NOTES / f"{c['slug']}.json", doc)
    show([move], {move["id"]: [n]}, Me(who or "none"), c["character"])


def cmd_ladder(a):
    me = Me(a.as_main)
    if not me.slug:
        sys.exit("Pick a main first: tk.py me <character>, or pass --as")
    banner(me)
    for stance in ("standing", "crouching"):
        rung = sorted(me.ladder[stance], key=lambda p: (p["frames"] is None, p["frames"] or 0))
        print(f"\n  {stance}:")
        for p in rung:
            flag = "" if p["found"] else "   ! not found on Wavu: check the input"
            over = (f"   (you set {p['frames']}, Wavu says i{p['wavu_startup']})"
                    if p["found"] and p["frames"] != p["wavu_startup"] else "")
            cmd = f"[{p['when']}] {p['command']}" if p.get("when") else p["command"]
            print(f"    -{p['frames'] if p['frames'] is not None else '?':<3} {cmd:14} "
                  f"{p.get('note', '')}{over}{flag}")


def cmd_lab(a):
    me = Me(a.as_main)
    banner(me)
    for c in load_index():
        path = NOTES / f"{c['slug']}.json"
        if not path.exists():
            continue
        moves = load_moves(c["slug"])
        linked, orphans = link_notes(moves, json.loads(path.read_text(encoding="utf-8")))
        linked = {k: [n for n in me.visible(v) if not a.status or n.get("status") == a.status]
                  for k, v in linked.items()}
        sel = [m for m in moves if linked.get(m["id"])]
        if sel or orphans:
            print(f"\n== {c['character']}")
            show(sel, linked, me)
            for o in orphans:
                print(f"  ! note for {o['id']} ({o.get('command')}) no longer matches a move")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    as_help = "view as this main (overrides `me`; 'none' for no main)"

    s = sub.add_parser("me")
    s.add_argument("main", nargs="?")
    s.set_defaults(fn=cmd_me)

    s = sub.add_parser("show")
    s.add_argument("character")
    s.add_argument("command")
    s.add_argument("--as", dest="as_main", metavar="MAIN", help=as_help)
    s.set_defaults(fn=cmd_show)

    s = sub.add_parser("list")
    s.add_argument("character")
    for f in ("actionable", "duck", "step", "interrupt", "punish", "launch", "strings", "tracked"):
        s.add_argument(f"--{f}", action="store_true")
    s.add_argument("--status", choices=STATUSES)
    s.add_argument("--search")
    s.add_argument("--as", dest="as_main", metavar="MAIN", help=as_help)
    s.set_defaults(fn=cmd_list)

    s = sub.add_parser("note")
    s.add_argument("character")
    s.add_argument("command")
    s.add_argument("--as", dest="as_main", metavar="MAIN", help="note only applies when playing this main")
    s.add_argument("--status", choices=STATUSES)
    s.add_argument("--counter", action="append", help="TYPE[:HIT[:DETAIL]], repeatable")
    s.add_argument("--clear-counters", action="store_true")
    s.add_argument("--note")
    s.set_defaults(fn=cmd_note)

    s = sub.add_parser("ladder")
    s.add_argument("--as", dest="as_main", metavar="MAIN", help=as_help)
    s.set_defaults(fn=cmd_ladder)

    s = sub.add_parser("lab")
    s.add_argument("--status", choices=STATUSES)
    s.add_argument("--as", dest="as_main", metavar="MAIN", help=as_help)
    s.set_defaults(fn=cmd_lab)

    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
