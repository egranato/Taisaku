import { Link, useParams } from 'react-router-dom'
import { CharTabs, Loading, MatchupText, Portrait } from '../components'
import { useChar, useIndex } from '../hooks'
import { fastestAttack, groundedHits, groundedMoves, moveHref, ordinal } from '../logic'
import { SITE_NAME, usePageMeta } from '../seo'

/** Playing this character: punish ladder, answers to specific moves, moves that hit grounded. */
export default function Learn() {
  const { char } = useParams()
  const { data, error } = useChar(char)
  const { data: index } = useIndex()
  usePageMeta(
    data && `${data.character} Punishes & Answers – Tekken 8 | ${SITE_NAME}`,
    data &&
      `Playing ${data.character} in Tekken 8: punish ladder (standing and crouching), answers to specific opponent moves, and every move that hits grounded.`,
  )

  if (!data) return <Loading error={error} />
  const me = { data, fastest: fastestAttack(data) }
  const summary = index?.characters.find((c) => c.slug === data.slug)

  return (
    <main className="page learn">
      <header className="page-head">
        <Portrait c={summary} size="lg" />
        <div>
          <h1>Learn {data.character}</h1>
          <CharTabs slug={data.slug} active="learn" />
        </div>
      </header>

      <section>
        <h2>Punishes</h2>
        <p className="muted">
          Fastest attack: i{me.fastest.frames} ({me.fastest.command}). Startups are from Wavu Wiki. {' '}
          {me.data.punishes.standing.some((p) => p.source === 'applay') && "This ladder follows Applay's sheet. "}
          Entries marked "generated" were picked from frame data to fill gaps and haven't been checked by a person.
        </p>
        {(['standing', 'crouching'] as const).map((st) => (
          <div key={st}>
            <h3>{st === 'standing' ? 'Standing' : 'Crouching (after blocking a low)'}</h3>
            <table className="ladder">
              <tbody>
                {me.data.punishes[st].map((p, i) => (
                  <tr key={i}>
                    <td>−{p.frames ?? '?'}</td>
                    <td className="muted">{p.damage ? `${p.damage} dmg` : ''}</td>
                    <td>
                      {p.when && <span className="muted">in {p.when}: </span>}
                      {p.slug ? <Link to={moveHref(me.data.slug, p)}>{p.move}</Link> : p.move}
                    </td>
                    <td className="muted">
                      {[p.launch && !/launch/i.test(p.note ?? '') ? 'launch' : null, p.mini && !/mini/i.test(p.note ?? '') ? 'mini combo' : null, p.high ? 'high' : null, p.note].filter(Boolean).join('; ')}
                    </td>
                    <td>{p.source === 'generated' && <span className="generated">generated, unchecked</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      {me.data.matchups.length > 0 && (<>
      <section>
        <h2>Answers to specific moves</h2>
        <p className="muted">From Applay's matchup punishment table. These show up on the opponent's move page.</p>
        <table className="ladder">
          <tbody>
            {me.data.matchups.map((a) => {
              const who = index?.characters.find((c) => c.slug === a.char)
              return (
                <tr key={a.id}>
                  <td>
                    {who ? `${who.character} ` : ''}
                    {a.char && a.slug ? <Link to={moveHref(a.char, a)}>{a.move}</Link> : a.move}
                    {a.hit ? ` (${ordinal(a.hit)} hit)` : ''}
                  </td>
                  <td className="muted">{a.title}</td>
                  <td>
                    <MatchupText text={a.text} main={me} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>
      </>)}

      <section>
        <h2>Moves that hit grounded</h2>
        <p className="muted">
          Hits in <span className="grounded-hit">gold</span> connect on an opponent who's lying down: knockdowns, and
          moves that leave them on the ground like King db4. Ones whose first hit connects come first. Moves from a
          stance need you to be in it, and standing moves need a crouch cancel after blocking a low.
        </p>
        <table className="moves grounded-table">
          <thead>
            <tr>
              <th>Move</th>
              <th>Hits</th>
              <th>Startup</th>
              <th>Damage</th>
              <th>On hit</th>
            </tr>
          </thead>
          <tbody>
            {groundedMoves(me.data.moves).map((m) => (
              <tr key={m.id}>
                <td>
                  <Link to={moveHref(me.data.slug, m)} className="input">
                    {m.command}
                  </Link>
                  {m.name && <div className="move-name">{m.name}</div>}
                </td>
                <td>
                  {groundedHits(m).map((h, i) => (
                    <span key={i}>
                      {i > 0 && ','}
                      <span className={h.grounded ? 'grounded-hit' : 'muted'}>{h.level}</span>
                    </span>
                  ))}
                </td>
                <td>{m.startup ?? '—'}</td>
                <td>{m.damage ?? '—'}</td>
                <td>{m.hit?.text ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  )
}
