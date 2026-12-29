# CLAUDE.md

Tekken 8 frame data site, Taisaku (https://taisaku.duskbird.com), focused on knowledge checks: what to duck, sidestep, interrupt and punish, from the point of view of the visitor's main. README.md is the full reference; this file is the short version plus conventions.

## Commands

```
python -I -X utf8 scripts/sync_wavu.py        # Wavu -> data/wavu/snapshots/<date>/
python -I -X utf8 scripts/normalize.py        # -> data/normalized/
python -I -X utf8 scripts/build_web_data.py   # -> web/public/data/   (run after ANY data/curated edit)
cd web && npx tsc -b && npm run build          # type check, build, prerender
```

- Python: always `-I -X utf8`. Isolated mode means scripts can't import each other: small helpers (slugify_input, canon) are duplicated on purpose, keep them in sync.
- Node: current LTS. Run `npm run lint` (oxlint) alongside tsc. If npm ever reports "Cannot find native binding", delete `web/node_modules` and reinstall rather than patching packages by hand.
- Test TS logic without a browser: `node --experimental-strip-types --no-warnings` with `import('file:///D:/Development/tekken/web/src/logic.ts')` and the built JSON in `web/public/data/chars/`. Put throwaway test scripts in the scratchpad, not the repo.
- If the user reports a runtime error that tsc doesn't show, suspect the dev server caching a half-edited file: ask them to restart `npm run dev`. Don't stop their dev server (port 5173).

## Layout

- `scripts/`: pipeline (sync_wavu, normalize, build_web_data), review_notes (notes people send in), tk.py (CLI, older punish logic), export_notes_for_site. import_applay.py is local only (gitignored).
- `data/curated/`: hand-edited, committed. punishes.json (user's ladders, win), matchups.json + matchup_situations.json (the user's own answers to specific opponent moves, per main), notes.json (per-move step/duck/throw_break/tip/caveat/punish/stance_options), stances.json (what each stance code is and its entry inputs, shown on Learn). Formats are in README.
- `web/src/`: data.ts (types), logic.ts (all rules: punish ranking, mids-only, grounded, crouch cancel, reaction, counters, answer parsing), components.tsx (WhatToDo, MoveTable, Frames), store.ts (localStorage notes + answers + share export), seo.ts (titles, SITE_NAME, CONTACT_EMAIL), pages/.
- `web/scripts/prerender.mjs`: static HTML per character + sitemap after vite build. Titles mirror seo.ts.

## Decisions to respect

- Wavu is the upstream; data is CC0. Applay data was imported once and is now hand-maintained: edit the curated JSON directly, never re-import.
- Applay asked that their work not be redistributed: everything from it is local only (gitignored data/curated/applay_punishes.json, applay_matchups.json, applay_situations.json, data/applay/, scripts/import_applay.py). The build merges them under the user's files (user's win). Corrections to an Applay answer go in matchups.json (the user's), never in the applay_ files' place in the repo. The repo is CC0 (LICENSE).
- REPO_URL in seo.ts shows "make a pull request" links (Settings, corner card) once set.
- General knowledge goes in static data (`data/curated`); personal notes stay in the browser. Nothing personal in the build.
- Every page is URL-addressable; filters live in the query string.
- Name and address: Taisaku on taisaku.duskbird.com, the default in seo.ts and prerender.mjs (SITE_URL / VITE_SITE_URL override it after a domain move). Don't put "Tekken" in the site name or domain; "Tekken 8" in page titles is fine. Don't copy official logos, fonts or art, or make it look official.
- The site's public contact address is notes@duskbird.com (CONTACT_EMAIL in seo.ts). Never put the user's personal email anywhere public.
- Commit and push only when asked. Repo: github.com/egranato/Taisaku (public, CC0), branch main. Before committing, check nothing private is staged (okizeme, notes, Applay ladders, portraits, CLAUDE.local.md).
- Deploys are manual: `cd web && npm run deploy` from the user's machine. No deploy-on-push: GitHub can't build the full site because the data, portraits and Applay files aren't in the repo, and a partial deploy would replace the live site.
- The user's game knowledge beats the frame data. When they correct a punish, step or note, put it in curated data, keep their wording close, and don't guess directions or punishes they didn't give.
- Wording: say what a note means from the reader's side and avoid ambiguity ("still works if they recover crouching", not "when").
- Labels for unchecked data: "generated, unchecked" (ladder fill from frame data), "suggested" (grounded punish guesses), "Applay" (source of specific answers).

## Rules of thumb in the code

- Punishable at −10 or worse; launch ranks first, then slowest startup, then damage.
- Reaction: faster than i22 predict, i22–25 borderline, i26+ reactable (logic.ts REACTION and build_web_data.py reaction(): keep in sync).
- Crouch cancel +2 frames; getting up from the ground: 8 frames of slack for suggestions.
- Wavu caps in hit levels = hits grounded (data keeps case; display is all caps).
- Throws: first hit level starts with t; their block frames are frames after a break.
