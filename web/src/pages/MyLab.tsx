import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Loading, MoveTable } from '../components'
import { loadChar, type CharData } from '../data'
import { useAsync, useIndex, useMain } from '../hooks'
import { STATUSES, useStore } from '../store'
import { useSearchParams } from 'react-router-dom'
import { SITE_NAME, usePageMeta } from '../seo'

/** Every move you've marked, across all characters. */
export default function MyLab() {
  const { data: index, error } = useIndex()
  const { main } = useMain()
  usePageMeta(`Your Lab List – Tekken 8 | ${SITE_NAME}`)
  const notes = useStore().notes
  const [params, setParams] = useSearchParams()
  const status = params.get('status')

  // Note keys start with the Wavu move id, which starts with the character's name.
  const ids = useMemo(() => {
    const out = new Map<string, string>() // move id -> note key
    for (const [key, note] of Object.entries(notes)) {
      const [id, scope] = key.split('|')
      if (scope !== '*' && scope !== main?.data.slug) continue
      if (status && note.status !== status) continue
      out.set(id, key)
    }
    return out
  }, [notes, main, status])

  const slugs = useMemo(() => {
    if (!index) return []
    const names = [...index.characters].sort((a, b) => b.character.length - a.character.length)
    const set = new Set<string>()
    for (const id of ids.keys()) {
      const c = names.find((n) => id.startsWith(n.character + '-'))
      if (c) set.add(c.slug)
    }
    return [...set].sort()
  }, [index, ids])

  const { data: chars } = useAsync<CharData[]>(() => Promise.all(slugs.map(loadChar)), [slugs.join(',')])

  if (!index) return <Loading error={error} />
  return (
    <main className="page my-lab">
      <h1>Your lab list</h1>
      <p className="muted">Saved in this browser. Back it up from Settings.</p>
      <div className="filter-group">
        <button className={`chip ${!status ? 'active' : ''}`} onClick={() => setParams({}, { replace: true })}>
          All
        </button>
        {STATUSES.map((s) => (
          <button
            key={s.value}
            className={`chip ${status === s.value ? 'active' : ''}`}
            onClick={() => setParams({ status: s.value }, { replace: true })}
          >
            {s.label}
          </button>
        ))}
      </div>
      {ids.size === 0 && (
        <p>
          Nothing here yet. Open a character's <em>What to lab</em> page and mark moves.
        </p>
      )}
      {chars?.map((c) => (
        <section key={c.slug}>
          <h2>
            <Link to={`/${c.slug}/lab`}>{c.character}</Link>
          </h2>
          <MoveTable moves={c.moves.filter((m) => ids.has(m.id))} charSlug={c.slug} main={main} showStatus />
        </section>
      ))}
    </main>
  )
}
