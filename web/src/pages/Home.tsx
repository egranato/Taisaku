import { Link } from 'react-router-dom'
import { Loading, Portrait } from '../components'
import { useIndex } from '../hooks'
import { HOME_DESCRIPTION, HOME_TITLE, usePageMeta } from '../seo'

export default function Home() {
  const { data, error } = useIndex()
  usePageMeta(HOME_TITLE, HOME_DESCRIPTION)
  if (!data) return <Loading error={error} />
  return (
    <main className="page home">
      <h1>Characters</h1>
      <p className="muted">
        Pick your main at the top. Every move then shows what you can do about it as that character.
      </p>
      <ul className="char-grid">
        {data.characters.map((c) => (
          <li key={c.slug}>
            <Link to={`/${c.slug}`} className="char-card">
              <Portrait c={c} size="md" />
              <span className="char-name">{c.character}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="muted">
        <Link to="/lab">Your lab list</Link>: every move you've marked, across all characters.
      </p>
    </main>
  )
}
