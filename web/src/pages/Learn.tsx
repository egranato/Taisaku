import { useEffect } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { CharTabs, Loading, MatchupText, Portrait } from '../components'
import { useChar, useIndex } from '../hooks'
import { fastestAttack, groundedHits, groundedMoves, inputWords, moveHref, ordinal } from '../logic'
import { SITE_NAME, usePageMeta } from '../seo'
import type { StanceInfo } from '../data'

/** One stance: its code and name, how to get in, and which moves lead there. */
function StanceRow({ s, char }: { s: StanceInfo; char: string }) {
  return (
    <li id={`stance-${s.code}`}>
      <div className="stance-name">
        <strong>{s.code}</strong>
        {s.name && <span>{s.name}</span>}
        {s.kind && <span className="muted">{s.kind === 'install' ? 'power-up' : 'throw position'}</span>}
      </div>
      <div className="stance-how">
        {s.entry.length > 0 && (
          <ul className="stance-entry">
            {s.entry.map((e) => (
              <li key={e.input}>
                {e.slug ? (
                  <Link to={moveHref(char, { slug: e.slug })} className="input">{e.input}</Link>
                ) : (
                  <span className="input">{e.input}</span>
                )}
                {e.note && <span className="muted"> {e.note}</span>}
              </li>
            ))}
          </ul>
        )}
        {s.note && <div>{s.note}</div>}
        {!s.entry.length && !s.note && !s.via.length && <div className="muted">Entry not listed yet.</div>}
        {s.via.length > 0 && (
          <details open={!s.entry.length && s.via.length <= 6}>
            <summary>
              {s.entry.length ? 'Also from' : 'From'} {s.via.length} {s.via.length === 1 ? 'move' : 'moves'}
            </summary>
            <ul className="stance-via">
              {s.via.map((v) => (
                <li key={v.slug}>
                  <Link to={moveHref(char, v)} className="input">{v.command}</Link>{' '}
                  <span className="muted">
                    {v.text ?? [v.input ? `then ${inputWords(v.input)}` : 'automatic', v.on && `on ${v.on}`].filter(Boolean).join(' ')}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {s.moves > 0 && (
          <Link to={`/${char}?stance=${s.code}`}>
            {s.moves} {s.moves === 1 ? 'move' : 'moves'} from {s.code}
          </Link>
        )}
      </div>
    </li>
  )
}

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

  // the movelist links to /<char>/learn#stances
  const { hash } = useLocation()
  const loaded = data?.slug
  useEffect(() => {
    if (hash && loaded) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [hash, loaded])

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

      {data.stance_guide.length > 0 && (
        <section id="stances">
          <h2>Stances</h2>
          <p className="muted">
            What the codes in {data.character}'s movelist mean, and how to get into each one. Inputs are from Wavu Wiki.
          </p>
          <ul className="stance-list">
            {data.stance_guide.map((s) => (
              <StanceRow key={s.code} s={s} char={data.slug} />
            ))}
          </ul>
        </section>
      )}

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
