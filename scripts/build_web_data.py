"""Build the website's static data from data/normalized/.

Usage: python -I scripts/build_web_data.py
Writes web/public/data/index.json and web/public/data/chars/<slug>.json.

Everything here is general knowledge shared by all visitors: Wavu frame
data, derived counters, throw breaks, and a punish ladder per character
(curated in data/curated/punishes.json, otherwise generated from Wavu),
curated per-move caveats from data/curated/notes.json, and matchup-specific
answers (data/curated/matchups.json, imported from Applay's sheet).
Personal notes are never included; the site keeps those in the browser.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NORM = ROOT / "data" / "normalized"
CURATED = ROOT / "data" / "curated"
OUT = ROOT / "web" / "public" / "data"
PORTRAITS = ROOT / "web" / "public" / "portraits"

LADDER_FRAMES = range(10, 21)


def slugify_input(cmd):
    """URL-friendly input that keeps case (DF vs df are different moves):
    'f,F+3,1' -> 'fF3,1', 'df+2,1' -> 'df2,1', 'HSP.3,3,3' stays."""
    c = (cmd or "").replace("\u200b", "")
    c = re.sub(r"(?<=[A-Za-z])\+", "", c)
    c = re.sub(r"(?<=[A-Za-z]),(?=[A-Za-z])", "", c)
    c = c.replace("/", "|")  # keep '/' out of URL paths
    return re.sub(r"\s+", "_", c.strip())


def canon(cmd):
    return slugify_input(cmd).lower()


THROW_BREAK_RE = re.compile(r"throw break:?\s*([0-9+ or]+)", re.I)


def throw_break(notes):
    for n in notes:
        if re.search(r"cannot (?:be )?(?:throw )?break|unbreakable", n, re.I):
            return "unbreakable"
        m = THROW_BREAK_RE.search(n)
        if m:
            return m.group(1).strip()
    return None


def adv(a):
    if not a:
        return None
    return {k: a[k] for k in ("text", "min", "max", "flags", "stance", "after") if a.get(k) not in (None, [], False)}


# ---------------------------------------------------------------- punish ladders

def guaranteed_string(m, by_id):
    """True if every follow-up of a string is a natural combo from the hit before."""
    cur = m
    while cur.get("parent"):
        if "natural_combo" not in cur["properties"]:
            return False
        cur = by_id.get(cur["parent"])
        if cur is None:
            return False
    return True


EXCLUDE_PROPS = {"rage_art", "heat_smash", "heat_burst", "throw", "unblockable"}


def awkward(m):
    """Inputs nobody uses as a reliable punish: just frames, electrics, sidesteps."""
    c = m["command"]
    return (":" in c or "f,n,d" in c.lower() or re.match(r"(?i)ss[lr]?\d", c) is not None
            or any("just frame" in n.lower() for n in m["notes"]))


def launches(m, uses_links):
    """Leads to a full combo on normal hit. Where the character's Wavu page links
    advantages to its combo page, trust the link (#Staples). Otherwise fall back
    to the numbers: airborne, +25 or more, and +15 or more after the float."""
    h = m["hit"]
    if not h:
        return False
    if uses_links:
        return h.get("combo") == "staples"
    return "airborne" in h["flags"] and (h["min"] or 0) >= 25 and (h["after"] is None or h["after"] >= 15)


MOTIONS = {"qcf": 2, "qcb": 2, "hcf": 4, "hcb": 4}


def input_frames(cmd):
    """Frames spent on directional taps before the button: f,f,F+2 needs 2 more
    frames than its startup, b,f+2 one more. Held/single directions cost nothing."""
    body = re.sub(r"^(?:[A-Za-z0-9]+\.)+", "", cmd)  # drop stance prefixes like FC.
    extra = 0
    for tok in body.split(","):
        tok = tok.strip()
        motion = re.match(r"(qcf|qcb|hcf|hcb)", tok, re.I)
        if motion:
            return extra + MOTIONS[motion.group(1).lower()]
        if re.fullmatch(r"[udfbnUDFBN]{1,2}", tok):
            extra += 1
            continue
        break
    return extra


def auto_ladder(moves, uses_links):
    by_id = {m["id"]: m for m in moves}

    def pool(crouching):
        out = []
        for m in moves:
            if not m["startup_first"] or EXCLUDE_PROPS & set(m["properties"]) or awkward(m):
                continue
            states = set(m["states"])
            crouch_jab = (m["name"] or "").lower() == "crouch jab" and not states - {"hFC", "FC"}
            if crouching:
                ok = states <= {"ws"} and "ws" in states or crouch_jab
            else:
                ok = not states
            if ok and guaranteed_string(m, by_id) and m["damage_total"]:
                out.append(m)
        return out

    # The *_mids ladders skip anything starting high: the fallback when highs
    # whiff (they recover crouching) and the main ladder has no mid that fits.
    ladders = {}
    for stance, crouching, mids in (("standing", False, False), ("crouching", True, False),
                                    ("standing_mids", False, True), ("crouching_mids", True, True)):
        cands, rungs, last = pool(crouching), [], None
        if mids:
            cands = [m for m in cands if m["levels"] and (m["levels"][0].get("level") or "").lower() in ("m", "sm")]
        for n in LADDER_FRAMES:
            eff = lambda m: m["startup_first"]["first"] + input_frames(m["command"])
            fits = [m for m in cands if eff(m) <= n]
            if not fits:
                continue
            best = max(fits, key=lambda m: (launches(m, uses_links), m["damage_total"], -eff(m)))
            if best is not last:
                rungs.append({"move": best["command"]})
                last = best
        ladders[stance] = rungs
    return ladders


def resolve(entries, moves, source, uses_links):
    """Attach Wavu startup, launch flag and URL slug to each punisher."""
    by_canon = {}
    for m in moves:
        by_canon.setdefault(canon(m["command"]), m)
    out = []
    for p in entries:
        m = by_canon.get(canon(p["move"]))
        startup = m["startup_first"]["first"] if m and m["startup_first"] else None
        extra = input_frames(m["command"]) if m else 0
        frames = p.get("frames") or (startup + extra if startup is not None else None)
        first = (m["levels"][0].get("level") or "") if m and m["levels"] else ""
        # "mini": launches, but only into a mini combo (instant screw/tornado),
        # so it ranks like a non-launcher. Wavu marks these with #Mini-combos.
        if "launch" in p:  # curated says explicitly
            mini = p["launch"] == "mini"
            launch = bool(p["launch"]) and not mini
        else:
            mini = bool(m and m["hit"] and m["hit"].get("combo") == "mini")
            launch = bool(m and launches(m, uses_links))
        out.append({k: v for k, v in {
            "move": m["command"] if m else p["move"], "slug": m["slug"] if m else None,
            "frames": frames, "note": p.get("note"), "launch": launch or None,
            "mini": mini or None,
            "damage": m["damage_total"] if m else None,
            "when": p.get("when"),
            "high": True if first.lower() == "h" else None,
            "grounded": True if m and m["levels"] and m["levels"][0].get("hits_grounded") else None,
            "startup": startup if extra and not p.get("frames") else None,
            "found": bool(m), "source": source}.items() if v is not None})
    return out


def merge_ladder(curated, generated):
    """Your curated punishers come first. Generated ones only fill frames your
    ladder doesn't reach: below its fastest entry, and above its slowest unless
    the ladder already has a launcher (slower generated launchers are usually
    instant tornadoes nobody uses). At equal frames the curated entry wins."""
    if not curated:
        return generated
    known = [p for p in curated if p.get("frames") is not None and not p.get("when")]
    if not known:
        return curated + generated
    lo = min(p["frames"] for p in known)
    hi = max(p["frames"] for p in known)
    tops_out = any(p.get("launch") for p in known)
    extra = [g for g in generated if g.get("frames") is not None
             and (g["frames"] < lo or (g["frames"] > hi and not tops_out))]
    return sorted(curated + extra, key=lambda p: (p.get("frames") is None, p.get("frames") or 0))


# ---------------------------------------------------------------- export

def export_move(m):
    keep = {
        "id": m["id"], "slug": m["slug"], "command": m["command"], "name": m["name"],
        "parent": m["parent"], "alias": m["alias"], "states": m["states"],
        "hit_level": m["hit_level"], "levels": [l.get("level") for l in m["levels"]],
        "damage": m["damage"], "startup": m["startup"],
        "startup_first": m["startup_first"]["first"] if m["startup_first"] else None,
        "block": adv(m["block"]), "block_class": m["block_class"],
        "hit": adv(m["hit"]), "counter_hit": adv(m["counter_hit"]),
        "recovery": m["recovery"]["text"] if m["recovery"] else None,
        "crush": [{k: v for k, v in c.items() if k != "code" and v is not None} for c in m["crush"]],
        "properties": m["properties"], "transitions": m["transitions"],
        "stance_options": m.get("stance_options"),
        "throw_break": throw_break(m["notes"]),
        "counters": [{k: v for k, v in c.items() if v is not None} for c in m["counters"]],
        "notes": m["notes"],
        "video": m["video"],
        "reach": m["reach"],
    }
    return {k: v for k, v in keep.items() if v not in (None, [], "")}


def reaction(startup):
    """Rough rule: faster than i22 you have to predict it, i22~25 is borderline
    (Jin d2 is i22 and trainable), slower than i25 you can react. Same as
    REACTION in logic.ts."""
    return "prediction" if startup < 22 else "borderline" if startup <= 25 else "reaction"


def assign_slugs(moves):
    """URL slugs: case-preserving input; numbered if two moves share one."""
    seen = {}
    for m in moves:
        s = slugify_input(m["command"])
        seen[s] = seen.get(s, 0) + 1
        m["slug"] = s if seen[s] == 1 else f"{s}~{seen[s]}"


def load_matchups():
    """Answers to specific moves (yours, plus Applay's when present), keyed by the opponent move they answer.
    Returns (per_target, per_main): per_target[(char, canon)] = {id, hit,
    answers: {main: text}, no_ladder: [main]}; per_main[main] = [{id, char, move,
    slug, title, text}]. An answer is a string, or {"text": ..., "ladder": false}
    when your usual ladder pick doesn't work on that move (range, crushes)."""
    # Applay's answers (applay_*.json) are local only, not in the public repo;
    # matchups.json / matchup_situations.json are yours and win on the same id.
    def read(name):
        path = CURATED / name
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    situations = {k: v for name in ("applay_situations.json", "matchup_situations.json")
                  for k, v in read(name).items() if k != "_about"}
    answers = {}
    for name in ("applay_matchups.json", "matchups.json"):
        for main, by_sid in read(name).items():
            answers.setdefault(main, {}).update(by_sid)
    answers = {main: dict(sorted(by_sid.items())) for main, by_sid in answers.items()}  # stable order, whichever file
    if not situations:
        return {}, {}
    targets = {}
    for sid, s in situations.items():
        if s["char"] == "*":
            targets[sid] = {"command": s["move"], "name": s.get("title"), "slug": None}
            continue
        moves = json.loads((NORM / "characters" / f"{s['char']}.json").read_text(encoding="utf-8"))["moves"]
        assign_slugs(moves)
        m = next((m for m in moves if canon(m["command"]) == canon(s["move"])), None)
        if not m:
            print(f"  matchup situation {sid}: {s['char']} {s['move']} not found on Wavu")
            continue
        targets[sid] = {"command": m["command"], "name": m.get("name"), "slug": m["slug"]}
    per_target, per_main = {}, {}
    for main, by_sid in answers.items():
        for sid, text in by_sid.items():
            ladder = True
            if isinstance(text, dict):
                ladder, text = text.get("ladder", True), text["text"]
            if sid not in targets:
                continue
            s, t = situations[sid], targets[sid]
            if s["char"] != "*":
                entry = per_target.setdefault((s["char"], canon(s["move"])), {"id": sid, "hit": s.get("hit"), "answers": {}})
                entry["answers"][main] = text
                if not ladder:
                    entry.setdefault("no_ladder", []).append(main)
            per_main.setdefault(main, []).append({k: v for k, v in {
                "id": sid, "char": None if s["char"] == "*" else s["char"], "move": t["command"],
                "slug": t["slug"], "title": s.get("title") or t["name"], "hit": s.get("hit"),
                "text": text}.items() if v is not None})
    return per_target, per_main


def main():
    index = json.loads((NORM / "index.json").read_text(encoding="utf-8"))
    matchups_by_target, matchups_by_main = load_matchups()
    curated_punishes = {}
    if (CURATED / "punishes.json").exists():
        curated_punishes = json.loads((CURATED / "punishes.json").read_text(encoding="utf-8"))
    applay_punishes = {}
    if (CURATED / "applay_punishes.json").exists():
        applay_punishes = json.loads((CURATED / "applay_punishes.json").read_text(encoding="utf-8"))
    curated_notes = {}
    if (CURATED / "notes.json").exists():
        curated_notes = json.loads((CURATED / "notes.json").read_text(encoding="utf-8"))

    (OUT / "chars").mkdir(parents=True, exist_ok=True)
    portraits = {p.stem: p.name for p in PORTRAITS.iterdir()} if PORTRAITS.exists() else {}
    chars = []
    for c in index["characters"]:
        if c["slug"] == "generic":
            continue
        doc = json.loads((NORM / "characters" / f"{c['slug']}.json").read_text(encoding="utf-8"))
        moves = doc["moves"]

        assign_slugs(moves)

        # Your curated ladder wins, then Applay's; generated punishers only fill
        # the frames those don't cover.
        uses_links = any((m["hit"] or {}).get("combo") for m in moves)
        generated = auto_ladder(moves, uses_links)
        cur, app = curated_punishes.get(c["slug"], {}), applay_punishes.get(c["slug"], {})
        punishes = {}
        for st in ("standing", "crouching"):
            base = (resolve(cur[st], moves, "curated", uses_links) if cur.get(st)
                    else resolve(app.get(st, []), moves, "applay", uses_links))
            punishes[st] = merge_ladder(base, resolve(generated[st], moves, "generated", uses_links))
            mids = f"{st}_mids"
            punishes[mids] = merge_ladder(resolve(cur.get(mids, []), moves, "curated", uses_links),
                                          resolve(generated[mids], moves, "generated", uses_links))

        # Curated per-move warnings, e.g. Yoshimitsu flash's tiny hitbox.
        curated = {canon(k): v for k, v in curated_notes.get(c["slug"], {}).items()}
        exported = []
        for m in moves:
            e = export_move(m)
            extra = curated.get(canon(m["command"])) or {}
            if extra.get("caveat"):
                e["caveat"] = extra["caveat"]
            # A specific punish for this move: {"frames": 12, "mids_only": true,
            # "note": "..."} caps the window and/or filters out high punishers.
            # General advice everyone should know about this move (static, public).
            if extra.get("tip"):
                e["tip"] = extra["tip"]
            # Curated sidesteps: {"step": {"dir": "left", "on": "reaction", "hit": 2,
            # "note": "..."}}. "on" is reaction or prediction; "hit" defaults to the
            # last hit. Replaces Wavu's step counter for the same hit.
            if extra.get("step"):
                st = extra["step"]
                hit = st.get("hit") or max(len(m["levels"]), 1)
                timing = st.get("on")
                if not timing and hit == 1 and m["startup_first"]:
                    timing = reaction(m["startup_first"]["first"])
                counter = {k: v for k, v in {
                    "type": "step", "hit": hit, "after_hit": hit - 1 or None,
                    "direction": st["dir"], "timing": timing, "note": st.get("note"),
                    "curated": True}.items() if v is not None}
                e["counters"] = [c for c in e.get("counters") or []
                                 if not (c["type"] == "step" and c.get("hit") == hit)] + [counter]
            # Curated duck: {"duck": {"hit": 3, "note": "..."}} adds or replaces Wavu's.
            if extra.get("duck"):
                dk = extra["duck"]
                counter = {k: v for k, v in {"type": "duck", "hit": dk["hit"], "note": dk.get("note"),
                                             "curated": True}.items() if v is not None}
                e["counters"] = [c for c in e.get("counters") or []
                                 if not (c["type"] == "duck" and c.get("hit") == dk["hit"])] + [counter]
            if extra.get("throw_break"):
                e["throw_break"] = extra["throw_break"]
            if extra.get("punish"):
                e["punish_rule"] = extra["punish"]
            mu = matchups_by_target.get((c["slug"], canon(m["command"])))
            if mu:
                e["matchup"] = {k: v for k, v in mu.items() if v is not None}
            # Curated stance options replace Wavu's for the same stance.
            for opt in extra.get("stance_options", []):
                rest = [o for o in e.get("stance_options", []) if o["stance"] != opt["stance"]]
                e["stance_options"] = rest + [{**opt, "curated": True}]
            exported.append(e)
        out = {
            "character": c["character"], "slug": c["slug"], "stances": c["stances"],
            "stance_names": c.get("stance_names", {}),
            "snapshot": doc["snapshot"],
            "punishes": punishes,
            "matchups": matchups_by_main.get(c["slug"], []),
            "moves": exported,
        }
        (OUT / "chars" / f"{c['slug']}.json").write_text(
            json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        chars.append({"character": c["character"], "slug": c["slug"], "moves": len(moves),
                      "stances": c["stances"], "portrait": portraits.get(c["slug"])})

    (OUT / "index.json").write_text(json.dumps({
        "snapshot": index["snapshot"], "synced_at": index["synced_at"], "characters": chars,
    }, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size = sum(f.stat().st_size for f in (OUT / "chars").iterdir())
    print(f"{len(chars)} characters, {size / 1e6:.1f} MB -> {OUT}")


if __name__ == "__main__":
    main()
