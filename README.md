# Taisaku

Tekken 8 frame data from Wavu Wiki, plus what to do about each move: which hits to duck or sidestep, gaps you can interrupt, and your punish as the character you play. The site's focus is knowledge checks: the strings you lose to until you've labbed them.

Live at https://taisaku.duskbird.com (Taisaku, 対策: the work you do against a specific character or move). Notes people send in go to notes@duskbird.com.

## Quick start

```
python -I -X utf8 scripts/sync_wavu.py        # download Wavu's move table
python -I -X utf8 scripts/normalize.py        # parse it into data/normalized/
python -I -X utf8 scripts/build_web_data.py   # build the site's JSON into web/public/data/
cd web && npm install && npm run dev          # http://localhost:5173
```

- Always run Python with `-I -X utf8`. `-I` (isolated) keeps scripts from importing each other or anything in the folder; `-X utf8` stops the Windows console from failing on characters like `―`.
- The web app needs a current Node LTS (22.12 or newer). If npm reports a missing native binding, delete `web/node_modules` and run `npm install` again.
- After editing anything in `data/curated/`, run `build_web_data.py` again. If the dev server shows an error that `npx tsc -b` doesn't, restart `npm run dev`: it sometimes caches a half-saved file.

## Where the data comes from

| Source | What | Where it lives |
|---|---|---|
| [Wavu Wiki](https://wavu.wiki) (CC0) | All frame data, hit levels, notes, stances | Downloaded by `sync_wavu.py`, not committed |
| [Applay's Tekken 8 sheet](https://docs.google.com/spreadsheets/d/e/2PACX-1vTsgbCJNSTKajMNlJvQleJOl0eTiEcV-PbeU0obDg1lsSqmz0lTtcD2k6NzfTPt7Db9Ua2dz1o_34Sv/pubhtml) | Punish ladders and answers to specific moves, imported once | `applay_*.json`, local only (not in this repo) |
| You | Corrections, your ladders, step directions, tips | `data/curated/*.json` |
| Visitors | Personal notes, their main | Their browser only (localStorage) |

General knowledge (frames, counters, throw breaks, punishes, step directions) is public and static. Personal notes never leave the visitor's browser unless they send them in.

Applay asked that their work not be redistributed, so we're honoring that as best we can: nothing we used from it is in this repo. [See Applay's original sheet](https://docs.google.com/spreadsheets/d/e/2PACX-1vTsgbCJNSTKajMNlJvQleJOl0eTiEcV-PbeU0obDg1lsSqmz0lTtcD2k6NzfTPt7Db9Ua2dz1o_34Sv/pubhtml). The live site is built with it and credits Applay on every answer that comes from it.

## Curated data: what you edit by hand

All in `data/curated/`. Inputs are written in Wavu notation (`f,F+2`, Paul's `qcb+3,2` is `SWA.3,2`); typed forms and Wavu aliases usually match too.

### `punishes.json`: your punish ladders

Wins over Applay's ladder for that character and stance (standing / crouching).

```json
"shaheen": {
  "standing": [
    {"move": "2,3", "note": "into SNK mix"},
    {"move": "f,b+2", "frames": 13, "note": "i13 with a perfect input"},
    {"move": "uf+4", "launch": true}
  ],
  "crouching": [{"move": "uf+4", "launch": true, "note": "works out of crouch"}]
}
```

| Key | Meaning |
|---|---|
| `move` | The punisher, Wavu notation |
| `frames` | Override the startup (default: Wavu's first startup, plus 1 frame per extra direction tap, e.g. f,f,F+2) |
| `launch` | `true`, `false`, or `"mini"` (launches but only into a mini combo, e.g. an instant tornado; ranks like a non-launcher) |
| `note` | Shown next to the punish (wallsplat side, gives heat, range…) |
| `when` | Only in a stance, e.g. `"NSS"`: shown as "in NSS: …" next to the main pick |

Optional `standing_mids` / `crouching_mids` lists (same format) hold mids to use only when highs whiff and the ladder has no mid that fits, e.g. Yoshimitsu's df+4 at i12. They never show as a normal punish.

### Applay's data: local only, not in this repo

Applay asked that their work not be redistributed, so we're honoring that as best we can: nothing we used from it is in this repo. [See Applay's original sheet](https://docs.google.com/spreadsheets/d/e/2PACX-1vTsgbCJNSTKajMNlJvQleJOl0eTiEcV-PbeU0obDg1lsSqmz0lTtcD2k6NzfTPt7Db9Ua2dz1o_34Sv/pubhtml).

The site's own copy lives next to the files above, but `.gitignore` keeps it out of the repo:

- `applay_punishes.json`: punish ladders for the characters you haven't curated, same format as `punishes.json`.
- `applay_matchups.json` and `applay_situations.json`: Applay's answers to specific moves and the moves they answer, same formats as the next section (plus `labels`, Applay's names for each situation).
- `data/applay/` and `scripts/import_applay.py`: the raw sheet download and the one-time import.

They were imported once and are maintained by hand now (the sheet rarely changes): add new characters and patch changes there. Your files win over Applay's for the same character or answer. A fresh clone builds without them: those characters' ladders fall back to entries generated from frame data (tagged "generated, unchecked"), and only your own answers to specific moves show.

### `matchup_situations.json` and `matchups.json`: answers to specific moves

`matchup_situations.json` lists opponent moves that need a specific answer and maps each to a Wavu move:

```json
"king-db4": {"char": "king", "move": "db+4"},
"slide": {"char": "*", "move": "WR.4", "title": "Running slide"}
```

`char: "*"` means every character's version of the move; `hit: 3` makes the answer apply to the 3rd hit.

`matchups.json` holds each main's answer, shown as "Specific answer" on the opponent's move page. These are the answers worked out or corrected by hand; Applay's own are in the local `applay_matchups.json` (see above).

```json
"yoshimitsu": {
  "king-db4": "f+1+2 (crouch cancel, i20) ― ub+1+2 ― hFC.df+4",
  "slide": "ws+4 or NSS.1+4 float ― ws+1 also floats, but no known follow-up"
},
"shaheen": {
  "kazuya-db12": {"text": "no reliable punish: …", "ladder": false}
}
```

- Separate alternatives with ` ― ` or ` or `; each move is linked if it's in that main's movelist.
- `"ladder": false` hides the usual ladder pick for that move (when it doesn't work there because of range, crushes and so on).

### `notes.json`: per-move facts for everyone

```json
"paul":       {"f,F+4": {"step": {"dir": "right", "note": "even a tiny step makes it whiff"}}},
"dragunov":   {"f,f,F+2": {"step": {"dir": "right", "on": "prediction"}}},
"lili":       {"df+3+4": {"tip": "Mix-up, not a punish: …"}},
"yoshimitsu": {"1+4": {"caveat": "…"}}
```

| Key | Meaning |
|---|---|
| `step` | `{dir: left/right, on: reaction/prediction/borderline, hit: N, note}`. `hit` defaults to the last hit; `on` defaults from startup (see the reaction rule). Replaces Wavu's step info for that hit. |
| `duck` | `{hit: N, note}` |
| `throw_break` | `"1"`, `"2"`, `"1+2"`, `"1 or 2"`, `"unbreakable"` (overrides what Wavu's notes say) |
| `tip` | General advice shown at the top of "What you can do" |
| `caveat` | Warning on a move used as an interrupt (Yoshimitsu's flash) |
| `punish` | `{frames, mids_only, if_stance, note}`: a punish rule for this move (narrower window, mids only). `"if_stance": "HBS"`: they can choose to go into a stance that ducks highs, so the site shows the best mid for that case, then the usual punish |
| `stance_options` | Replaces Wavu's stance transitions for the move |

### `stances.json`: what each stance is and how to get into it

```json
"anna": {"HAM": {"entry": ["f+3"]},
         "ROLL": {"name": "Forward Roll", "entry": [{"input": "CJM.df", "note": "From CJM"}]}}
```

Shown on the Learn page, in this order. `entry` is the direct inputs (each links to its move; `as` shows a different input than the move's id). `name` overrides Wavu's, `note` is one line for the reader, and `kind` is `"install"` (a power-up, not a position) or `"throw"` (a position in a throw chain: left out of the section, only its name is used). Other moves that lead into the stance are added by the build from Wavu's notes. The build prints any stance code that isn't in here and any input that doesn't match a move.

### Clips

The play button by each input opens Wavu's clip for the move, or the shortest longer string that starts with it (labelled "shown in 1,2,2"). The build stores each clip's path (`clip` in the character JSON). They play from wavu.wiki and load only on hover or click; to serve a copy instead, keep the same folders and set `VITE_CLIP_BASE`.

## How the site decides things

**Your punish** (pick a main at the top of the page):
1. Guaranteed frames = the least minus end of the block range (−10 or worse is punishable).
2. Ladder: your `punishes.json`, else Applay's (local only, see above). Generated entries from frame data fill only the frames neither covers (tagged "generated, unchecked"), and never above a ladder that already has a launcher.
3. Blocking a low (or a block Wavu says leaves you crouching) uses the crouching ladder.
4. Ranking among punishers that fit: launchers first, then the slowest, then damage. Ties show side by side with their notes.
5. **Mids only**: if the move leaves the attacker crouching (recovery ends in FC), punishers that start high are skipped. If no mid on the ladder fits, the site picks the best one from the movelist ("generated, unchecked").
6. **Grounded**: if the move leaves the attacker lying down (recovery FDFT, FUFA…), only punishers whose first hit hits grounded count. With none on the ladder, the site suggests your moves that hit grounded, adding 2 frames for a crouch cancel (not needed for ws, FC or up inputs) and allowing 8 frames for getting up; tagged "suggested".
7. A specific answer from `matchups.json` shows first; `"ladder": false` hides the ladder pick.

**Counters**, from Wavu's per-hit notes:
- Duck: a high that isn't jailed, or Wavu says "Duckable". "Jails attack inputs" means you can't press, but you can still duck.
- Step: from "Whiffs vs SSR…".
- Interrupt: a gap of i10 or more, or your faster move (Yoshimitsu's flash is i6, with a hitbox caveat).
- Punish: see above.

Curated steps and ducks from `notes.json` replace Wavu's for the same hit.

**Reaction rule** (steps and lows): faster than i22 you have to predict it, i22–25 is borderline (Jin d2), i26 and slower you can react. Moves starting with a low show "Low at iN: …" on their page.

**Hit levels** display in caps. In the data, Wavu's caps mean "also hits grounded" (`h,L`); that drives the grounded logic and the "Hits grounded" lists.

**Movelist sections**: attacks; throws (first hit is a grab, and their block column is shown as "Break": frames after a break); parries, stances, movement and wall jumps.

## Notes people send in

On any move's page, the note box has quick answers (which way to step and when, which hit to duck, the throw break, your punish for the selected main) next to the free text. Settings → "Send your notes" downloads them as a file labeled by move, to email in. Lab statuses and the visitor's main stay out of it.

```
python -I -X utf8 scripts/review_notes.py notes-to-share-*.json              # numbered, next to what the site says now
python -I -X utf8 scripts/review_notes.py notes-to-share-*.json --apply 1,3  # write the ones you accept (or: all)
python -I -X utf8 scripts/build_web_data.py
```

Steps, ducks and throw breaks go into `notes.json`; punishes go into `matchups.json` (adding the move to `matchup_situations.json` if needed). Written notes are only printed: turn good ones into tips by hand. Full backups from Settings → "Download backup" work as input too.

## Scripts

| Script | What it does |
|---|---|
| `sync_wavu.py` | Downloads Wavu's whole move table (paged Cargo API) and each character's stance names into `data/wavu/snapshots/<date>/`. `--stances-only` adds stance names to the latest snapshot. |
| `normalize.py` | Parses the latest snapshot into `data/normalized/`: frames, hit levels, crush ranges, properties, stance options, counters. Writes what it couldn't parse to `parse_report.json`. |
| `build_web_data.py` | Builds `web/public/data/`: per-character JSON with ladders, matchup answers and curated notes merged in. |
| `review_notes.py` | Reviews and applies notes people send in (above). |
| `import_applay.py` | The one-time Applay import. Local only: Applay asked that their work not be redistributed, so the script isn't in this repo either ([original sheet](https://docs.google.com/spreadsheets/d/e/2PACX-1vTsgbCJNSTKajMNlJvQleJOl0eTiEcV-PbeU0obDg1lsSqmz0lTtcD2k6NzfTPt7Db9Ua2dz1o_34Sv/pubhtml)). |
| `tk.py` | Command-line version of the notes and punish lookups (below). |
| `export_notes_for_site.py` | Converts `tk.py` notes into a site backup (`data/notes/site-backup.json`) for Settings → Restore from backup. |
| `web/scripts/prerender.mjs` | Runs as part of `npm run build`: static HTML for search engines, sitemap, robots.txt. |

### Command line (`tk.py`)

```
python -I -X utf8 scripts/tk.py me shaheen                        # pick your main
python -I -X utf8 scripts/tk.py show king b3                      # one move: your punish, notes, Wavu notes
python -I -X utf8 scripts/tk.py list paul --actionable --strings  # strings with a counter
python -I -X utf8 scripts/tk.py list paul --punish                # punishable moves, with your punish
python -I -X utf8 scripts/tk.py note paul "df2,1" --status practicing --counter duck:2 --note "..."
python -I -X utf8 scripts/tk.py note paul "f+1+4" --as armor-king --counter "punish::db2,3"   # note for one main
python -I -X utf8 scripts/tk.py ladder                            # your punish ladder
python -I -X utf8 scripts/tk.py lab --status to_lab               # what to lab next
```

- `--as MAIN` on any command overrides the main picked with `me` (`--as none`: no main). Notes written with `--as` only show for that main.
- Ladders come from `data/curated/punishes.json`, then `data/notes/profile.json`. The CLI's pick is older than the site's: the slowest entry that fits, without Applay ladders, launch ranking, mids-only or grounded rules.
- Notes are saved in `data/notes/<character>.json` (private, not committed), keyed by Wavu id plus input. Statuses: `to_lab`, `practicing`, `solved`.

## Website

React + TypeScript + Vite single-page app in `web/`. See [web/README.md](web/README.md) for URLs, code layout, hosting and search engines. Key points:

- Every page is a URL: character pages (`/king`), move pages, what to lab (`/king/lab`), learn a character (`/king/learn`: punish ladder, answers to specific moves, moves that hit grounded), filters in the query string, `?as=<main>` to show a page from a given main's view.
- `npm run build` runs `tsc -b`, the Vite build and the prerender, and writes `web/dist/`.
- The address `https://taisaku.duskbird.com` is the default for canonical links and the sitemap. After a domain move, build with `SITE_URL=https://… VITE_SITE_URL=https://… npm run build` (or change the defaults in `src/seo.ts` and `scripts/prerender.mjs`). Moving domains doesn't carry visitors' browser notes: serve a bridge page on the old domain that passes them along after the `#` (not built yet).
- Hosting needs a fallback to `index.html` for unknown paths; `web/public/_redirects` covers Netlify and Cloudflare Pages.
- Colors are the palette in `web/src/index.css` (gold, ember, sash, jade), with role variables (`--accent`, `--plus`, `--punishable`, `--warning`).

## Before launch

- `firebase login`, then `cd web && npm run deploy`; connect taisaku.duskbird.com under Hosting → Add custom domain and add its DNS records on name.com.
- Turn on email forwarding for notes@duskbird.com (name.com) to your inbox.
- Submit `https://taisaku.duskbird.com/sitemap.xml` in Google Search Console and Bing Webmaster Tools.
- Review the Applay ladders and generated punishes for characters you know.

## Normalized move format

`data/normalized/index.json` lists characters, move counts and stances; `data/normalized/characters/<slug>.json` holds one character's moves, keeping Wavu's original text plus parsed fields:

| Field | Example |
|---|---|
| `id` | `Eddy-f+3,4` (Wavu's id) |
| `command`, `name` | `f+3,4`, `Combo do Funâmbolo` |
| `hit_level`, `levels` | `h,m`; per hit: level, hits grounded, unblockable |
| `startup`, `startup_first` | `i16~18,i29~31`; first hit 16 to 18 |
| `block`, `hit`, `counter_hit` | text, min/max, flags (airborne, downed, crouching…), stance, `after` value in brackets |
| `block_class` | plus / neutral / safe / unsafe (worst case; unsafe is −10 or worse) |
| `recovery` | frames + the stance it ends in |
| `crush` | low_crush / high_crush / power_crush / parry / floating… with frame ranges |
| `states`, `transitions` | input prefixes (`H`, `FC`, `ws`…); stances the move can go into |
| `properties` | homing, tornado, heat_engager, chip, jails, force_crouch, throw… |
| `notes` | Wavu's notes as plain lines |
| `counters`, `string_counters` | duck / step / interrupt / jails / punish per hit; the ones you can actually use |

Notation reference: https://wavu.wiki/t/Notation

## License

[CC0 1.0 Universal](LICENSE): the code and the curated data in this repo are in the public domain, and you can use them for anything without asking. Frame data comes from [Wavu Wiki](https://wavu.wiki), also CC0. Applay asked that their work not be redistributed, so we're honoring that as best we can: nothing we used from it is in this repo. [See Applay's original sheet](https://docs.google.com/spreadsheets/d/e/2PACX-1vTsgbCJNSTKajMNlJvQleJOl0eTiEcV-PbeU0obDg1lsSqmz0lTtcD2k6NzfTPt7Db9Ua2dz1o_34Sv/pubhtml). The live site still uses their punish ladders and answers to specific moves, and credits them. Character portraits are Bandai Namco's art and aren't in this repo either (the site works without them; it shows an empty frame).

Corrections and additions are welcome: open a pull request against `data/curated/` (formats above), or send your notes from the site (Settings → Send your notes).
