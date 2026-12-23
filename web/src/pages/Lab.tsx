import { useMemo } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { CharTabs, Loading, MoveTable, Portrait } from '../components'
import type { Move } from '../data'
import { useChar, useIndex, useMain } from '../hooks'
import { lastHitCounters, punishFor, type Main } from '../logic'
import { notesFor, useStore, type PersonalNote } from '../store'
import { SITE_NAME, usePageMeta } from '../seo'

/**
 * "What to lab": strings you beat if you know them and lose to if you don't.
 * Each follow-up appears once, on the move whose last hit it is.
 */
function sections(moves: Move[], main: Main | null) {
  const by = (type: string) => moves.filter((m) => lastHitCounters(m, main).some((c) => c.type === type))
  const punish = moves
    .filter((m) => punishFor(m, main))
    .sort((a, b) => (a.block?.max ?? 0) - (b.block?.max ?? 0))
  return [
    { id: 'duck', title: 'Duck these', blurb: 'A high you can crouch under after blocking the hit before it.', moves: by('duck') },
    { id: 'step', title: 'Step these', blurb: 'Sidestep the hit, in the direction shown: after blocking the hit before it, for strings. Some you can step on reaction, others you have to predict.', moves: by('step') },
    {
      id: 'interrupt',
      title: 'Interrupt these',
      blurb: main && main.fastest.frames < 10
        ? `A gap a jab (i10) can beat, plus tighter gaps only ${main.data.character}'s ${main.fastest.command} (i${main.fastest.frames}) is fast enough for.${main.fastest.caveat ? ` ${main.fastest.command}: ${main.fastest.caveat}.` : ''}`
        : 'A gap a jab (i10) can beat.',
      moves: by('interrupt'),
    },
    { id: 'punish', title: 'Punish these', blurb: 'Unsafe on block: −10 or worse.', moves: punish },
  ]
}

export default function Lab() {
  const { char } = useParams()
  const { data, error } = useChar(char)
  const { data: index } = useIndex()
  const { main } = useMain()
  const notes = useStore().notes
  const [params, setParams] = useSearchParams()
  const showSolved = params.get('solved') === 'show'
  const secs = useMemo(() => (data ? sections(data.moves, main) : []), [data, main])
  usePageMeta(
    data && `What to Lab vs ${data.character} – Tekken 8 | ${SITE_NAME}`,
    data &&
      `${data.character}'s strings you beat if you know them: what to duck, sidestep, interrupt and punish against ${data.character} in Tekken 8.`,
  )

  if (!data) return <Loading error={error} />
  const summary = index?.characters.find((c) => c.slug === data.slug)
  const isSolved = (m: Move) =>
    notesFor(notes, m.id, main?.data.slug ?? null).some(({ note }: { note: PersonalNote }) => note.status === 'solved')

  return (
    <main className="page lab">
      <header className="page-head">
        <Portrait c={summary} size="lg" />
        <div>
          <h1>What to lab vs {data.character}</h1>
          <CharTabs slug={data.slug} active="lab" />
        </div>
      </header>
      {!main && <p className="hint">Pick your main at the top to see your punishes and interrupt options.</p>}
      <label className="toggle">
        <input
          type="checkbox"
          checked={showSolved}
          onChange={(e) => {
            const next = new URLSearchParams(params)
            if (e.target.checked) next.set('solved', 'show')
            else next.delete('solved')
            setParams(next, { replace: true })
          }}
        />
        Show moves I've marked solved
      </label>
      <nav className="section-links">
        {secs.map((s) => (
          <a key={s.id} href={`#${s.id}`}>
            {s.title} ({s.moves.length})
          </a>
        ))}
      </nav>
      {secs.map((s) => {
        const shown = showSolved ? s.moves : s.moves.filter((m) => !isSolved(m))
        return (
          <section key={s.id} id={s.id}>
            <h2>
              {s.title} <span className="muted">({shown.length})</span>
            </h2>
            <p className="muted">{s.blurb}</p>
            <MoveTable moves={shown} charSlug={data.slug} main={main} showStatus />
          </section>
        )
      })}
    </main>
  )
}
