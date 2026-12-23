# Site

React + TypeScript + Vite single-page app. All data is static JSON in `public/data/`, built by `scripts/build_web_data.py`. Personal notes and the selected main live in the browser (localStorage).

```
npm install
npm run dev      # http://localhost:5173
npm run build    # -> dist/
```

Needs a current Node LTS (22.12+). On older Node, npm skips the bundler's native package and the build fails with "Cannot find module '@rolldown/binding-…'": upgrade Node, delete `node_modules` and run `npm install` again.

## URLs

| URL | Page |
|---|---|
| `/` | characters |
| `/king` | movelist; filters are in the query string, e.g. `/paul?counter=duck&strings=1` |
| `/king/lab` | what to lab vs King |
| `/king/b3` | one move; typed inputs work (`/jin/ff3,1`, `/paul/qcb+3,2`, `/eddy/hsp.3,3,3`) |
| `/lab` | every move you've marked |
| `/:char/learn` | playing that character: punish ladder, answers to specific moves, moves that hit grounded |
| `/settings` | backup/restore notes, send notes in, data credits |
| any page `?as=shaheen` | show it as that main without changing your saved main |

The site is on Firebase Hosting (project `taisaku-dfdce`, set in `.firebaserc`). Deploy with:

```
firebase login        # once
npm run deploy        # build (type check, vite, prerender), then firebase deploy --only hosting
```

`firebase.json` serves pre-rendered pages first (`/king` is `dist/king.html`), sends every other path to `index.html`, drops trailing slashes, and caches hashed assets for a year and data for no time (so a data rebuild shows up right away). The custom domain taisaku.duskbird.com is connected in the Firebase console (Hosting → Add custom domain), with the DNS records it gives you added on name.com.

Elsewhere: `public/_redirects` gives the same `index.html` fallback on Netlify and Cloudflare Pages. On GitHub Pages, copy `index.html` to `404.html`.

## Search engines

`npm run build` ends with `scripts/prerender.mjs`, which writes real HTML for search engines:

- the home page with a link to every character
- `dist/<char>.html` (and `<char>/index.html`): each character's own title and description, punishers and full frame data table
- `robots.txt`, and with a site URL, `sitemap.xml` listing every character, lab and move page (~6,800 URLs)

The app replaces that HTML as soon as it loads. Move pages are rendered by the app, which sets their title, description and canonical link (`src/seo.ts`); Google runs JavaScript, and the sitemap points it at every one.

The site's address defaults to https://taisaku.duskbird.com for canonical links and the sitemap. To build for another address:

```
SITE_URL=https://new-domain VITE_SITE_URL=https://new-domain npm run build   # only after a move; the default is https://taisaku.duskbird.com
```

After the first deploy, submit `https://taisaku.duskbird.com/sitemap.xml` in Google Search Console (and Bing Webmaster Tools). That's the biggest single step to getting indexed.

The site name (Taisaku) and address are in `src/seo.ts`, `index.html` and `scripts/prerender.mjs`.

## Code

- `src/data.ts`: data types and loading
- `src/logic.ts`: move lookup, your punish, interrupt cutoff, what-to-lab rules (same rules as `scripts/tk.py`)
- `src/store.ts`: personal notes and main in localStorage, backup/restore
- `src/pages/`: Home, Character (movelist), Lab, Learn, Move, MyLab, Settings
- `src/seo.ts`: page titles, descriptions and canonical links
- `scripts/prerender.mjs`: static HTML, sitemap and robots.txt after the build
- `src/index.css`: plain placeholder styling; colors and spacing are CSS variables at the top
