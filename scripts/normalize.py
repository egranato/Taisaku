"""Turn a raw Wavu snapshot into per-character, filterable move data.

Usage: python -I scripts/normalize.py [snapshot_dir] [out_dir]
Defaults: latest data/wavu/snapshots/<date>/ -> data/normalized/

Every field keeps its original text (the display value) next to the parsed
numbers used for filtering. Anything the parser can't read is listed in the
move's parse_issues and in parse_report.json, so it never fails silently.

Notation follows https://wavu.wiki/t/Notation:
  hit levels  h m l sm sl (uppercase = also hits grounded), ! = unblockable, t = throw
  crush       pc powercrush, ps parry, js low crush, cs high crush,
              fs floating, is intangible, gs grounded
  advantage   a airborne, b back turned, c crouching, d downed,
              g guardable recovery, s stagger, w wall crush
"""
import html
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Input prefixes that describe a universal state rather than a character stance.
GENERIC_STATES = {
    "FC": "full crouch", "hFC": "half crouch", "ws": "while standing",
    "wr": "while running", "SS": "sidestep", "SSL": "sidestep left",
    "SSR": "sidestep right", "BT": "back turned", "H": "heat", "R": "rage",
    "CD": "crouch dash", "OTG": "opponent grounded", "FUFT": "face up feet towards",
    "FUFA": "face up feet away", "FDFT": "face down feet towards",
    "FDFA": "face down feet away", "CH": "counter hit",
    "WR": "while running", "AIR": "airborne", "WALL": "against the wall",
    "FUFL": "face up feet left", "FUFR": "face up feet right",
    "FDFL": "face down feet left", "FDFR": "face down feet right",
}
CRUSH_TYPES = {
    "pc": "power_crush", "ps": "parry", "js": "low_crush", "cs": "high_crush",
    "fs": "floating", "is": "intangible", "gs": "grounded",
}
ADV_FLAGS = {
    "a": "airborne", "b": "back_turned", "c": "crouching", "d": "downed",
    "g": "guardable", "s": "stagger", "w": "wall_crush",
}


# ---------------------------------------------------------------- text helpers

def strip_wiki(text):
    """Remove wiki links and HTML, keeping visible text. Bullets become ' ; '."""
    if not text:
        return ""
    t = html.unescape(text).replace("\u200b", "")  # Wavu has stray zero-width spaces
    t = re.sub(r"\[\[[^\]|]*\|([^\]]*)\]\]", r"\1", t)   # [[target|label]]
    t = re.sub(r"\[\[([^\]]*)\]\]", r"\1", t)              # [[target]]
    t = re.sub(r"<[^>]+>", " ", t)
    t = re.sub(r"\n\*+\s*", " ; ", t)
    t = re.sub(r"\s+", " ", t).strip(" ;")
    return t


# Wavu's property icons, longest first so 'Heat Dash' wins over 'Heat'.
ICON_LABELS = sorted([
    "Balcony Break", "Tornado", "Weapon", "Homing", "Spike", "Floor Break",
    "Heat Engager", "Heat Dash", "Heat Smash", "Heat Burst", "Elbow", "Knee",
    "Strong Aerial Tailspin", "Tailspin", "Reversal Break",
    "Removes Recoverable Health", "Rage Art", "Shoulder", "Head",
    "Guard Break", "Wall Crush",
], key=len, reverse=True)

ICON_RE = re.compile(r'<div[^>]*class="movedata-icon ([^"]*)"[^>]*>(.*?)</div>', re.S)


def parse_notes(raw):
    """Split notes into (bullet lines, property icons)."""
    if not raw:
        return [], []
    raw = html.unescape(raw)
    icons = []

    def take_icon(m):
        text = strip_wiki(m.group(2))
        label = next((l for l in ICON_LABELS if text.lower().startswith(l.lower())), None)
        if not label:
            return "\n" + m.group(2) + "\n"  # free text styled as an icon: keep as a note
        icons.append({"key": label.lower().replace(" ", "_"), "label": text,
                      "detail": text[len(label):].strip() or None})
        return ""

    body = ICON_RE.sub(take_icon, raw)
    body = re.sub(r"\[\[[^\]|]*\|([^\]]*)\]\]", r"\1", body)
    body = re.sub(r"\[\[([^\]]*)\]\]", r"\1", body)
    body = re.sub(r"<[^>]+>", "\n", body)
    lines = []
    for line in body.split("\n"):
        line = re.sub(r"^\*+\s*", "", line.strip()).strip()
        if line:
            lines.append(line)
    return lines, icons


# ---------------------------------------------------------------- field parsers

ADV_RE = re.compile(r"([+\-±]{0,2})\s*(\d+)([a-zA-Z]*)")


def _signed(sign, num, inherit=None):
    if "±" in sign:
        return None  # handled by caller
    if "-" in sign:
        return -num
    if "+" in sign:
        return num
    return -num if inherit is not None and inherit < 0 else num


def parse_adv(raw):
    """Frame advantage like '+15a (+6)', '-11~-9', '-5 BT', '±2', '!'."""
    text = strip_wiki(raw)
    if not text:
        return None, True
    out = {"text": text, "min": None, "max": None, "flags": [], "stance": None,
           "after": None, "variants": "/" in text, "combo": None}
    # Wavu links an advantage to the combo page when it leads to a combo:
    # "#Staples" = full launch combo, "#Mini-combos" = small follow-up.
    link = re.search(r"\[\[[^\]|]*combos#([^\]|]+)\|", raw or "", re.I)
    if link:
        sec = link.group(1).lower().replace("_", "-")
        out["combo"] = "staples" if "staple" in sec else "mini" if "mini" in sec else sec
    primary = text.split("/")[0]
    paren = re.search(r"[({]\s*([^)]*)\)?", primary)
    if paren:
        alt = ADV_RE.search(paren.group(1))
        if alt:
            out["after"] = _signed(alt.group(1), int(alt.group(2)))
        primary = primary[:paren.start()]
    stance = re.findall(r"\b([A-Z]{2,5})\b", primary)
    if stance:
        out["stance"] = stance[0]
        primary = re.sub(r"\b[A-Z]{2,5}\b", "", primary)
    if text.strip() == "!":
        out["flags"].append("unblockable")
        return out, True
    if text.strip().upper() == "N/A":
        return out, True
    parts = [p for p in primary.split("~") if p.strip()]
    nums = []
    for p in parts[:2]:
        m = ADV_RE.search(p)
        if not m:
            continue
        sign, n, suffix = m.group(1), int(m.group(2)), m.group(3).lower()
        if "±" in sign:
            nums += [-n, n]
        else:
            nums.append(_signed(sign, n, nums[0] if nums else None))
        for ch in suffix:
            flag = ADV_FLAGS.get(ch)
            if flag and flag not in out["flags"]:
                out["flags"].append(flag)
    if not nums:
        return out, bool(out["stance"])  # e.g. 'KND': only a resulting state
    out["min"], out["max"] = min(nums), max(nums)
    return out, True


START_RE = re.compile(r"i(\d+)(\?)?(?:\s*~\s*i?(\d+)?)?")


def parse_startup(raw):
    text = strip_wiki(raw)
    if not text:
        return None, None, True
    m = START_RE.search(text) or re.match(r"()(\d+)", text)
    if not m:
        # '(depends)' and crush-only entries like 'js12' carry no startup.
        return text, None, not re.search(r"\d", text) or bool(CRUSH_RE.match(text))
    if m.re is not START_RE:
        return text, {"first": int(m.group(2)), "last": int(m.group(2))}, True
    first = int(m.group(1))
    end = int(m.group(3)) if m.group(3) else first
    return text, {"first": first, "last": max(first, end)}, True


CRUSH_RE = re.compile(r"(pc|ps|js|cs|fs|is|gs)(\d+)?\??(~)?(\d+)?\??")


def parse_crush(raw):
    text = strip_wiki(raw)
    if not text:
        return [], True
    found = []
    for m in CRUSH_RE.finditer(text):
        start = int(m.group(2)) if m.group(2) else None
        end = int(m.group(4)) if m.group(4) else (None if m.group(3) else start)
        found.append({"type": CRUSH_TYPES[m.group(1)], "code": m.group(1),
                      "from": start, "to": end})
    return found, bool(found)


def parse_recovery(raw):
    text = strip_wiki(raw)
    if not text or text == "r":  # bare 'r' is an unfilled placeholder on Wavu
        return None, True
    m = re.search(r"r?(\d+)", text)
    stance = re.findall(r"\b(h?[A-Z][A-Za-z0-9]{1,5})\b", text)
    out = {"text": text, "frames": int(m.group(1)) if m else None,
           "stance": stance[0] if stance else None}
    return out, bool(m or stance)


def parse_levels(full_target):
    """'h,m!,L' -> per-hit levels."""
    hits = []
    for tok in [t.strip() for t in full_target.split(",") if t.strip()]:
        base = re.match(r"(th|t|sm|sl|sp|ub|r|h|m|l|a)", tok, re.I)
        if not base:
            hits.append({"raw": tok, "level": None})
            continue
        b = base.group(1)
        level = b.lower()
        if level in ("t", "th"):
            level = "throw"
        hits.append({
            "raw": tok,
            "level": level,
            "hits_grounded": b != b.lower(),
            "unblockable": "!" in tok,
        })
    return hits


def parse_damage(full):
    hits = []
    for seg in [s for s in re.split(r",", full) if s.strip()]:
        m = re.search(r"\d+", re.sub(r"\(.*?\)", "", seg))
        hits.append(int(m.group(0)) if m else None)
    total = sum(hits) if hits and None not in hits else None
    return hits, total


def input_states(full_input):
    """'X.' prefixes and ws/wr at the start of the string or of any later hit:
    'H.RLX.2' -> ['H', 'RLX'];  'f,F+2,H.1+2' -> ['H']."""
    states = []
    for seg in re.split(r"[,~]", full_input):
        s = seg.strip()
        while True:
            m = re.match(r"([A-Za-z][A-Za-z0-9]{0,5})\.", s)
            if not m:
                break
            if m.group(1) not in states:
                states.append(m.group(1))
            s = s[m.end():]
        m = re.match(r"(ws|wr)(?=\d)", s)
        if m and m.group(1) not in states:
            states.append(m.group(1))
    return states


TRANSITION_RE = re.compile(
    r"(?:[Ee]nter|[Cc]ancel to|[Tt]ransition to|[Ss]hift to|into)\s+(h?[A-Z][A-Z0-9]{1,5})\b")

# Stance options read from notes like
#   "Enter KIN r25 with 1+2"                 -> KIN with 1+2, recovery 25
#   "Enter HSP -5 +6 r24 with F"             -> HSP with F (held), -5 on block, +6 on hit
#   "Transitions to NSS on hit or block only" -> NSS automatically, on hit or block
VERB_RE = re.compile(r"\b(?:enters?|transitions? (?:in)?to|cancel to|shifts? to|switch(?:es)? to"
                     r"|can immediately transition into)\b", re.I)
GENERIC_STANCES = {"BT", "FC", "hFC", "SS"}


def stance_options(notes, known):
    out = []
    for note in notes:
        if re.match(r"cancel \S+ transition", note, re.I):
            continue  # leaving a stance, not entering one
        v = VERB_RE.search(note)
        if not v:
            continue
        rest = note[v.end():]
        code = next((m.group(1) for m in re.finditer(r"\b(h?[A-Za-z][A-Za-z0-9]{1,5})\b", rest)
                     if m.group(1) in known), None)
        if not code:
            continue
        opt = {"stance": code}
        w = re.search(r"\bwith (?:alternate )?(?:input )?(.+?)(?=\s+(?:on|at|from|during|after)\b|\s*[;(]|$)", rest)
        if w:
            opt["input"] = w.group(1).strip()
        on = re.search(r"\bon ((?:normal |airborne |standing |crouching )?(?:hit or block|hit|block|ch|counter hit|whiff))"
                       r"( only)?\b", rest, re.I)
        if on:
            opt["on"] = on.group(1).lower()
        if "input" not in opt:
            opt["automatic"] = True
        r = re.search(r"\br(\d+)\??", rest)
        if r:
            opt["recovery"] = int(r.group(1))
        adv = re.search(r"([+-]\d+[a-z]*)\s*[ /]\s*([+-]\d+[a-z]*)", rest)
        if adv:
            opt["block"], opt["hit"] = adv.group(1), adv.group(2)
        opt["text"] = note
        if not any(o["stance"] == opt["stance"] and o.get("input") == opt.get("input") for o in out):
            out.append(opt)
    return out


# ---------------------------------------------------------------- counters
# Universal answers to a blocked string, read from Wavu's per-hit notes.
# Each follow-up row of a string describes the hit(s) it adds, e.g.
#   "Jail from 1st block"            -> can't duck/step it after blocking hit 1
#   "Interrupt with i13 from 2nd block" -> a move of i13 or faster beats it
#   "Whiffs vs SSR, SWR from 1st block" -> step right after blocking hit 1

ORD = r"(\d+)(?:st|nd|rd|th)"
JAIL_RE = re.compile(
    rf"\bjail(?:s|ing)?\b(?: attack inputs)?(?: from {ORD} (block|attack|hit|ch))?"
    r"(?: with (no|\d+\??|\?)f? delay)?", re.I)
INTERRUPT_RE = re.compile(
    rf"interrupt (?:with i(\d+)\??(?:/i\d+)?(?: ws)?(?: (?:from|on) (?:{ORD}|any) (block|hit|ch))?"
    rf"|from {ORD} (block) with i(\d+))", re.I)
WHIFF_RE = re.compile(rf"whiffs vs (delayed )?([a-z ,/]+?)(?: \(.*?\))? from {ORD} (block|hit)", re.I)


def step_direction(text):
    t = text.lower()
    right = bool(re.search(r"\b(ssr|swr)\b", t))
    left = bool(re.search(r"\b(ssl|swl)\b", t))
    if right and not left:
        return "right"
    if left and not right:
        return "left"
    return "either"


def hit_counters(notes, new_levels, first_hit):
    """Counters for the hit(s) one string row adds. first_hit is 1-based."""
    text = " ; ".join(notes)
    found = []

    jail = None
    for m in JAIL_RE.finditer(text):
        if re.search(r"does not jail", text, re.I):
            break
        if m.group(2) and m.group(2).lower() in ("hit", "ch"):
            continue  # only matters if you got hit, not if you blocked
        # Newer notes say "Jails attack inputs (crouch assist bufferable)":
        # you can't press, but you can still duck.
        jail = {"after_hit": int(m.group(1)) if m.group(1) else first_hit - 1,
                "delay": m.group(3),
                "attacks_only": "attack inputs" in m.group(0).lower()}
        break

    for m in INTERRUPT_RE.finditer(text):
        if m.group(1):
            frames, after, on = int(m.group(1)), m.group(2), (m.group(3) or "block")
        else:
            frames, after, on = int(m.group(6)), m.group(4), "block"
        if on.lower() != "block":
            continue
        # Nothing is faster than i10, so smaller gaps can't be used.
        found.append({"type": "interrupt", "hit": first_hit,
                      "after_hit": int(after) if after else first_hit - 1,
                      "max_startup": frames, "usable": frames >= 10,
                      "evidence": m.group(0)})
        break

    for m in WHIFF_RE.finditer(text):
        if m.group(4).lower() != "block":
            continue
        found.append({"type": "step", "hit": first_hit, "after_hit": int(m.group(3)),
                      "direction": step_direction(m.group(2)),
                      "delayed": bool(m.group(1)), "evidence": m.group(0)})
        break

    duck_note = re.search(r"\bduckable\b|evaded by crouching", text, re.I)
    for i, lvl in enumerate(new_levels):
        high = lvl.get("level") == "h"
        if duck_note and i == 0:
            evidence = "Wavu: Duckable"
        elif high and not jail:
            evidence = "high, no jail listed"
        elif high and jail["attacks_only"]:
            evidence = "high, jails attack inputs only"
        else:
            continue  # high but jailed from block: not duckable on reaction
        found.append({"type": "duck", "hit": first_hit + i, "evidence": evidence})
    if jail:
        found.append({"type": "jails", "hit": first_hit, **jail})
    return found


def string_counters(move_id, by_id, full_levels, notes_of):
    """Walk the parent chain and collect counters for every follow-up hit."""
    chain, cur = [], by_id.get(move_id)
    while cur and cur["id"] not in [c["id"] for c in chain]:
        chain.insert(0, cur)
        cur = by_id.get(cur["parent"]) if cur["parent"] else None
    counters = []
    for depth, row in enumerate(chain[1:], start=1):
        prev_levels = full_levels(chain[depth - 1])
        all_levels = full_levels(row)
        first_hit = (len(prev_levels) + 1) if prev_levels else depth + 1
        new_levels = all_levels[len(prev_levels):] if prev_levels else all_levels[-1:]
        counters += hit_counters(notes_of(row), new_levels, first_hit)
    return counters


# ---------------------------------------------------------------- main

def slugify(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def completeness(row):
    return sum(1 for v in row.values() if v)


def dedupe(rows):
    """Keep one row per id: prefer movelist pages, then the most filled-in row."""
    best, dropped = {}, []
    for r in rows:
        cur = best.get(r["id"])
        key = (r["page"].endswith(" movelist"), completeness(r))
        if cur is None:
            best[r["id"]] = r
        elif key > (cur["page"].endswith(" movelist"), completeness(cur)):
            dropped.append(cur["id"])
            best[r["id"]] = r
        else:
            dropped.append(r["id"])
    return best, dropped


def build(rows):
    by_id, dropped = dedupe(rows)
    issues = defaultdict(list)

    def full(row, field, seen=()):
        """Concatenate a string field along the parent chain.

        Follow-up hits are usually stored as ',x' but sometimes without the
        comma, so for data fields a separator is added when missing.
        """
        own = (row.get(field) or "").strip()
        parent = row.get("parent")
        if not (parent and parent in by_id and parent not in seen):
            return own if field == "input" else own.lstrip(",")
        head = full(by_id[parent], field, seen + (row["id"],))
        if field != "input" and head and own and not own.startswith(","):
            own = "," + own
        return (head + own) if head else own.lstrip(",")

    level_cache, notes_cache = {}, {}

    def full_levels(row):
        if row["id"] not in level_cache:
            level_cache[row["id"]] = parse_levels(strip_wiki(full(row, "target")))
        return level_cache[row["id"]]

    def notes_of(row):
        if row["id"] not in notes_cache:
            notes_cache[row["id"]] = parse_notes(row["notes"])[0]
        return notes_cache[row["id"]]

    moves = []
    for mid, r in by_id.items():
        if not r["page"].endswith(" movelist"):
            continue
        character = r["page"][: -len(" movelist")]
        problems = []
        if r["parent"] and r["parent"] not in by_id:
            problems.append("parent_missing")

        command = strip_wiki(full(r, "input"))
        target = strip_wiki(full(r, "target"))
        damage_text = strip_wiki(full(r, "damage"))
        startup_full = full(r, "startup")

        s_text, s_first, ok = parse_startup(startup_full)
        if not ok:
            problems.append("startup")
        _, s_own, _ = parse_startup(r["startup"])

        adv = {}
        for field in ("block", "hit", "ch"):
            val, ok = parse_adv(r[field])
            adv[field] = val
            if not ok:
                problems.append(field)

        crush, ok = parse_crush(r["crush"])
        if not ok:
            problems.append("crush")
        recovery, ok = parse_recovery(r["recv"])
        if not ok:
            problems.append("recovery")

        notes, icons = parse_notes(r["notes"])
        levels = parse_levels(target)
        dmg_hits, dmg_total = parse_damage(damage_text)

        props = {i["key"] for i in icons}
        props |= {c["type"] for c in crush}
        if any(h.get("level") == "throw" for h in levels):
            props.add("throw")
        if any(h.get("unblockable") for h in levels):
            props.add("unblockable")
        if levels and levels[-1].get("hits_grounded"):
            props.add("hits_grounded")
        for field in ("block", "hit", "ch"):
            if adv[field] and "crouching" in adv[field]["flags"]:
                props.add("force_crouch")
        if adv["ch"]:
            props.add("counter_hit_bonus")
        note_text = " ".join(notes).lower()
        if "chip" in note_text:
            props.add("chip")
        if "jail" in note_text:
            props.add("jails")
        if re.search(r"\bparr(y|ies)\b", note_text):
            props.add("parry")
        # "Combo(s) from 1st hit" = true combo; "from 1st CH" only on counter hit.
        if re.search(r"combos? from \d+(?:st|nd|rd|th) hit", note_text):
            props.add("natural_combo")
        if re.search(r"combos? from \d+(?:st|nd|rd|th) ch\b", note_text):
            props.add("ch_combo")

        transitions = []
        for cand in ([recovery["stance"]] if recovery else []) + \
                    [adv[f]["stance"] for f in adv if adv[f]] + \
                    TRANSITION_RE.findall(" ".join(notes)):
            if cand and cand not in transitions:
                transitions.append(cand)

        block = adv["block"]
        if block and block["min"] is not None:
            worst = block["min"]
            block_class = ("plus" if worst > 0 else "neutral" if worst == 0
                           else "safe" if worst >= -9 else "unsafe")
        else:
            block_class = None

        counters = string_counters(mid, by_id, full_levels, notes_of)
        if block and block["min"] is not None and block["min"] <= -10:
            counters.append({"type": "punish", "on_block": block["min"],
                             "launch": block["min"] <= -15})
        actionable = sorted({c["type"] for c in counters
                             if c["type"] in ("duck", "step")
                             or (c["type"] == "interrupt" and c["usable"])})

        move = {
            "id": mid,
            "character": character,
            "command": command,
            "input": strip_wiki(r["input"]),
            "name": strip_wiki(r["name"]).replace(" ; ", " / ") or None,  # some names are bullet lists
            "parent": r["parent"],
            "alias": strip_wiki(r["alias"]) or None,
            "alt": strip_wiki(r["alt"]) or None,
            "states": input_states(command),
            "hit_level": target or None,
            "levels": levels,
            "damage": damage_text or None,
            "damage_hits": dmg_hits,
            "damage_total": dmg_total,
            "startup": s_text,
            "startup_first": s_first,
            "startup_this_hit": s_own,
            "block": block,
            "block_class": block_class,
            "hit": adv["hit"],
            "counter_hit": adv["ch"],
            "recovery": recovery,
            "total_frames": strip_wiki(r["tot"]) or None,
            "crush": crush,
            "reach": strip_wiki(r["reach"]) or None,
            "tracks_left": strip_wiki(r["tracksLeft"]) or None,
            "tracks_right": strip_wiki(r["tracksRight"]) or None,
            "properties": sorted(props),
            "property_labels": [i["label"] for i in icons],
            "transitions": transitions,
            "notes": notes,
            "counters": counters,
            "string_counters": actionable,
            "video": r["video"],
            "parse_issues": problems,
        }
        moves.append(move)
        for p in problems:
            issues[p].append(mid)
    return moves, dropped, issues


def latest_snapshot():
    snaps = sorted((ROOT / "data" / "wavu" / "snapshots").iterdir())
    if not snaps:
        sys.exit("No Wavu snapshots found; run sync_wavu.py first.")
    return snaps[-1]


def main():
    snap = Path(sys.argv[1]) if len(sys.argv) > 1 else latest_snapshot()
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "data" / "normalized"
    rows = json.loads((snap / "raw.json").read_text(encoding="utf-8"))
    manifest = json.loads((snap / "manifest.json").read_text(encoding="utf-8"))
    stance_names = {}
    if (snap / "stances.json").exists():
        stance_names = json.loads((snap / "stances.json").read_text(encoding="utf-8"))

    moves, dropped, issues = build(rows)

    by_char = defaultdict(list)
    for m in moves:
        by_char[m["character"]].append(m)

    # A prefix used by most characters is a universal state, not a stance.
    prefix_chars = defaultdict(set)
    for m in moves:
        for s in m["states"]:
            prefix_chars[s].add(m["character"])
    n_chars = len([c for c in by_char if c != "Generic"])
    generic = set(GENERIC_STATES) | {p for p, cs in prefix_chars.items() if len(cs) > n_chars / 2}

    (out / "characters").mkdir(parents=True, exist_ok=True)
    index = []
    for character, cmoves in sorted(by_char.items()):
        cmoves.sort(key=lambda m: m["id"])
        # Stances are short all-caps codes (HSP, RLX). Codes with digits or
        # lowercase are throw-chain steps or positions (King's MMD3, 'Behind').
        stances = Counter(s for m in cmoves for s in m["states"]
                          if s not in generic and re.fullmatch(r"[A-Z]{2,5}", s))
        names = stance_names.get(character, {})
        known = set(stances) | set(names) | GENERIC_STANCES
        for m in cmoves:
            m["stance_options"] = stance_options(m["notes"], known)
            # A move whose recovery ends in a stance ("r27 DGF") enters it automatically.
            end = (m["recovery"] or {}).get("stance")
            if end in known and end not in ("FC", "hFC") and not any(o["stance"] == end for o in m["stance_options"]):
                m["stance_options"].append({"stance": end, "automatic": True,
                                            "recovery": m["recovery"]["frames"],
                                            "text": f"Recovers in {end} ({m['recovery']['text']})"})
        slug = slugify(character)
        doc = {
            "character": character,
            "slug": slug,
            "source": "wavu.wiki",
            "snapshot": snap.name,
            "synced_at": manifest.get("fetched_at"),
            "stances": [s for s, _ in stances.most_common()],
            "stance_names": names,
            "moves": cmoves,
        }
        (out / "characters" / f"{slug}.json").write_text(
            json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
        index.append({"character": character, "slug": slug, "moves": len(cmoves),
                      "stances": doc["stances"], "stance_names": names,
                      "parse_issues": sum(1 for m in cmoves if m["parse_issues"])})

    (out / "index.json").write_text(json.dumps({
        "snapshot": snap.name, "synced_at": manifest.get("fetched_at"),
        "generic_states": GENERIC_STATES, "characters": index,
    }, ensure_ascii=False, indent=1), encoding="utf-8")

    report = {
        "snapshot": snap.name,
        "moves": len(moves),
        "duplicates_dropped": dropped,
        "issues": {k: {"count": len(v), "examples": v[:15]} for k, v in sorted(issues.items())},
    }
    (out / "parse_report.json").write_text(json.dumps(report, indent=1), encoding="utf-8")

    print(f"{len(moves)} moves across {len(by_char)} files from snapshot {snap.name}")
    print(f"Dropped duplicate rows: {dropped}")
    for k, v in sorted(issues.items(), key=lambda kv: -len(kv[1])):
        print(f"  unparsed {k:10} {len(v):4}  e.g. {v[:4]}")
    print(f"Saved to {out}")


if __name__ == "__main__":
    main()
