// Static HTML for search engines, run after `vite build`:
//   node scripts/prerender.mjs
//
// - dist/index.html: the home page with a crawlable character list.
//   It's also the fallback for every other URL, so it gets no canonical link.
// - dist/<char>.html and dist/<char>/index.html: each character's page with its own title,
//   description, punishers and the full frame data table, so searches like
//   "king frame data tekken 8" have real HTML to index. The app replaces this
//   content as soon as it loads.
// - dist/sitemap.xml (home, characters, lab pages and every move) and
//   dist/robots.txt. Absolute URLs use https://taisaku.duskbird.com unless
//   SITE_URL (or VITE_SITE_URL) overrides it. Without an address the sitemap and
//   canonical links are skipped.
//
// Titles and descriptions match src/seo.ts; keep the two in step.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SITE_NAME = 'Taisaku'
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const SITE_URL = (process.env.SITE_URL || process.env.VITE_SITE_URL || 'https://taisaku.duskbird.com').replace(/\/$/, '')

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const read = (p) => JSON.parse(fs.readFileSync(path.join(DIST, p), 'utf8'))
const moveHref = (char, m) => `/${char}/${encodeURIComponent(m.slug)}`

// Undo an earlier run so this can be re-run on the same dist/.
const template = fs
  .readFileSync(path.join(DIST, 'index.html'), 'utf8')
  .replace(/\s*<[^>]*data-prerender[^>]*>(?:[\s\S]*?<\/script>)?/g, '')
  .replace(/<div id="root">[\s\S]*?<\/div>(?=\s*<noscript>)/, '<div id="root"></div>')
const index = read('data/index.json')

function page({ title, description, canonical, jsonld, body }) {
  let html = template
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/, `$1${esc(description)}$2`)
    .replace(/(<meta\s+property="og:title"\s+content=")[^"]*(")/, `$1${esc(title)}$2`)
    .replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/, `$1${esc(description)}$2`)
    .replace(/(<meta\s+name="twitter:title"\s+content=")[^"]*(")/, `$1${esc(title)}$2`)
    .replace(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/, `$1${esc(description)}$2`)
  const head = []
  if (canonical)
    head.push(
      `<link rel="canonical" href="${esc(canonical)}" data-prerender />`,
      `<meta property="og:url" content="${esc(canonical)}" data-prerender />`,
    )
  if (jsonld)
    head.push(`<script type="application/ld+json" data-prerender>${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>`)
  if (head.length) html = html.replace('</head>', `    ${head.join('\n    ')}\n  </head>`)
  return html.replace('<div id="root"></div>', () => `<div id="root">${body}</div>`)
}

function write(rel, html) {
  const file = path.join(DIST, rel)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, html)
}

// ---------------------------------------------------------------- home page
const homeTitle = `Tekken 8 Frame Data, Punishes & What to Lab | ${SITE_NAME}`
const homeDescription =
  'Tekken 8 frame data for every character: startup, block and hit advantage, punishers, duckable and steppable strings, throw breaks, and what to lab. Pick your main and every move shows your punish.'
const homeBody = `
<main class="page">
  <h1>Tekken 8 frame data</h1>
  <p>Frame data for all ${index.characters.length} Tekken 8 characters: startup, block and hit advantage, damage, hit levels and crush properties for every move. Pick your main and each move shows how you punish it, which hits you can duck or sidestep, and what's worth practicing in the lab.</p>
  <h2>Characters</h2>
  <ul>${index.characters
    .map((c) => `<li><a href="/${c.slug}">${esc(c.character)} frame data</a> (${c.moves} moves)</li>`)
    .join('')}</ul>
  <p>Frame data from Wavu Wiki. Fan-made, not affiliated with Bandai Namco.</p>
</main>`
write(
  'index.html',
  page({
    title: homeTitle,
    description: homeDescription,
    jsonld: SITE_URL && {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Tekken 8 characters',
      itemListElement: index.characters.map((c, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: `${c.character} frame data`,
        url: `${SITE_URL}/${c.slug}`,
      })),
    },
    body: homeBody,
  }),
)

// ----------------------------------------------------------- character pages
const counterText = (c) => {
  const hit = c.hit ? ` hit ${c.hit}` : ''
  if (c.type === 'duck') return `duck${hit}`
  if (c.type === 'step') return `step ${c.direction ?? ''}${hit}`.replace(/\s+/g, ' ')
  if (c.type === 'interrupt') return c.usable === false ? null : `interrupt before${hit}`
  if (c.type === 'punish') return `punishable (${c.on_block})`
  return null
}
const sitemap = ['/']
let pages = 0
for (const c of index.characters) {
  const d = read(`data/chars/${c.slug}.json`)
  const name = d.character
  const title = `${name} Frame Data & Punishes – Tekken 8 | ${SITE_NAME}`
  const description = `${name} frame data for Tekken 8: all ${d.moves.length} moves with startup, block and hit advantage, how to punish, duck or sidestep ${name}'s strings, throw breaks and ${name}'s punishers.`
  const ladder = (rows) =>
    rows
      .filter((p) => p.frames != null && p.source !== 'generated')
      .map((p) => `<li>i${p.frames}: ${esc(p.move)}${p.launch ? ' (launch)' : ''}${p.note ? ` – ${esc(p.note)}` : ''}</li>`)
      .join('')
  const rows = d.moves
    .map((m) => {
      const counters = (m.counters ?? []).map(counterText).filter(Boolean).join(', ')
      return `<tr><td><a href="${moveHref(d.slug, m)}">${esc(m.command)}</a></td><td>${esc(m.name)}</td><td>${esc(m.hit_level?.toUpperCase())}</td><td>${esc(m.damage)}</td><td>${esc(m.startup)}</td><td>${esc(m.block?.text)}</td><td>${esc(m.hit?.text)}</td><td>${esc(m.counter_hit?.text)}</td><td>${esc(counters)}${m.throw_break ? `${counters ? ', ' : ''}throw break ${esc(m.throw_break)}` : ''}</td></tr>`
    })
    .join('\n')
  const body = `
<main class="page">
  <h1>${esc(name)} frame data</h1>
  <p>${esc(description)} <a href="/${d.slug}/lab">What to lab vs ${esc(name)}</a> · <a href="/${d.slug}/learn">Learn ${esc(name)}</a>.</p>
  <h2>${esc(name)} punishers</h2>
  <h3>Standing</h3><ul>${ladder(d.punishes.standing)}</ul>
  <h3>Crouching (after blocking a low)</h3><ul>${ladder(d.punishes.crouching)}</ul>
  <h2>${esc(name)} moves</h2>
  <table>
    <thead><tr><th>Input</th><th>Name</th><th>Hit level</th><th>Damage</th><th>Startup</th><th>Block</th><th>Hit</th><th>Counter hit</th><th>Counters</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
  <p><a href="/">All Tekken 8 characters</a>. Frame data from Wavu Wiki. Fan-made, not affiliated with Bandai Namco.</p>
</main>`
  const url = SITE_URL && `${SITE_URL}/${d.slug}`
  const html = page({
      title,
      description,
      canonical: url,
      jsonld: SITE_URL && {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Tekken 8 frame data', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: `${name} frame data`, item: url },
        ],
      },
      body,
    })
  // /king is served from king.html (Netlify, Cloudflare Pages) and /king/ from king/index.html
  write(`${d.slug}.html`, html)
  write(path.join(d.slug, 'index.html'), html)
  pages++
  sitemap.push(`/${d.slug}`, `/${d.slug}/lab`, `/${d.slug}/learn`, ...d.moves.map((m) => moveHref(d.slug, m)))
}

// ------------------------------------------------------ sitemap and robots
const robots = ['User-agent: *', 'Allow: /', 'Disallow: /settings', 'Disallow: /*?as=']
if (SITE_URL) {
  const today = new Date().toISOString().slice(0, 10)
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...sitemap.map((u) => `  <url><loc>${esc(SITE_URL + u)}</loc><lastmod>${today}</lastmod></url>`),
    '</urlset>',
    '',
  ].join('\n')
  write('sitemap.xml', xml)
  robots.push('', `Sitemap: ${SITE_URL}/sitemap.xml`)
}
write('robots.txt', robots.join('\n') + '\n')

console.log(
  `prerender: home + ${pages} character pages` +
    (SITE_URL ? `, sitemap with ${sitemap.length} URLs for ${SITE_URL}` : '; no SITE_URL, so no sitemap or canonical links'),
)
