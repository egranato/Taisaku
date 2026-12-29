import { useState } from 'react'
import { Link as LinkIcon } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { ClipButton } from '../ClipButton'
import { Frames, Loading, Portrait, StanceOptions, StatusButtons, WhatToDo } from '../components'
import { videoUrl, type Move as MoveT } from '../data'
import { useChar, useIndex, useMain } from '../hooks'
import { describeCounter, findMove, isThrow, moveHref, ordinal } from '../logic'
import { noteKey, saveNote, useStore, type Answers } from '../store'
import { characterTitle, moveDescription, moveTitle, usePageMeta } from '../seo'

const pretty = (s: string) => s.replace(/_/g, ' ')

/** Dropdowns for the answers people most often know: which way to step, which
 *  hit to duck, the throw break, your punish. Saved with the note, and sent in
 *  with "Send your notes" on the settings page. */
function QuickAnswers({ m, scope, answers, onChange }: { m: MoveT; scope: string | null; answers?: Answers; onChange: (a: Answers) => void }) {
  const a = answers ?? {}
  const hits = m.levels?.length ?? 1
  const set = (patch: Partial<Answers>) => onChange({ ...a, ...patch })
  const hitOptions = Array.from({ length: hits }, (_, i) => i + 1)
  return (
    <div className="quick-answers">
      <label>
        Step{' '}
        <select
          value={a.step?.dir ?? ''}
          onChange={(e) =>
            set({ step: e.target.value ? { ...a.step, dir: e.target.value as 'left' | 'right' | 'either' } : undefined })
          }
        >
          <option value="">—</option>
          <option value="left">left</option>
          <option value="right">right</option>
          <option value="either">either way</option>
        </select>
      </label>
      {a.step && (
        <>
          <select
            aria-label="Step timing"
            value={a.step.on ?? ''}
            onChange={(e) => set({ step: { ...a.step!, on: (e.target.value || undefined) as 'reaction' | 'prediction' | undefined } })}
          >
            <option value="">timing?</option>
            <option value="reaction">on reaction</option>
            <option value="prediction">on prediction</option>
          </select>
          {hits > 1 && (
            <select
              aria-label="Which hit to step"
              value={a.step.hit ?? ''}
              onChange={(e) => set({ step: { ...a.step!, hit: Number(e.target.value) || undefined } })}
            >
              <option value="">last hit</option>
              {hitOptions.map((h) => (
                <option key={h} value={h}>
                  {ordinal(h)} hit
                </option>
              ))}
            </select>
          )}
        </>
      )}
      {hits > 1 && (
        <label>
          Duck{' '}
          <select value={a.duck?.hit ?? ''} onChange={(e) => set({ duck: Number(e.target.value) ? { hit: Number(e.target.value) } : undefined })}>
            <option value="">—</option>
            {hitOptions.slice(1).map((h) => (
              <option key={h} value={h}>
                {ordinal(h)} hit
              </option>
            ))}
          </select>
        </label>
      )}
      {isThrow(m) && !scope && (
        <label>
          Break{' '}
          <select value={a.break ?? ''} onChange={(e) => set({ break: e.target.value || undefined })}>
            <option value="">—</option>
            {['1', '2', '1+2', '1 or 2', 'unbreakable'].map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
      )}
      {scope && (
        <label>
          Punish with{' '}
          <input
            type="text"
            size={14}
            placeholder="e.g. uf4"
            value={a.punish ?? ''}
            onChange={(e) => set({ punish: e.target.value || undefined })}
          />
        </label>
      )}
    </div>
  )
}

function NoteEditor({ m, scope, label }: { m: MoveT; scope: string | null; label: string }) {
  const moveId = m.id
  const key = noteKey(moveId, scope)
  const note = useStore().notes[key]
  return (
    <div className="note-editor">
      <div className="note-editor-head">
        <strong>{label}</strong>
        <StatusButtons moveId={moveId} scope={scope} />
      </div>
      <QuickAnswers m={m} scope={scope} answers={note?.answers} onChange={(answers) => saveNote(key, { answers })} />
      {note?.counters?.length ? (
        <p className="muted">
          {note.counters.map((c) => [c.type.replace(/_/g, ' '), c.hit && `hit ${c.hit}`, c.detail].filter(Boolean).join(' ')).join('; ')}
        </p>
      ) : null}
      <textarea
        placeholder="How you beat it, what to watch for…"
        value={note?.note ?? ''}
        onChange={(e) => saveNote(key, { note: e.target.value })}
        rows={3}
      />
      {note?.updated && <span className="muted small">Saved in this browser · {note.updated}</span>}
    </div>
  )
}

function CopyLink({ mainSlug }: { mainSlug: string | null }) {
  const [copied, setCopied] = useState<string | null>(null)
  const copy = (withMain: boolean) => {
    const url = new URL(window.location.href)
    url.search = ''
    url.hash = ''
    if (withMain && mainSlug) url.searchParams.set('as', mainSlug)
    navigator.clipboard.writeText(url.toString()).then(() => {
      setCopied(withMain ? 'with your main' : 'link')
      setTimeout(() => setCopied(null), 1500)
    })
  }
  return (
    <span className="copy-link">
      <button onClick={() => copy(false)}>
        <LinkIcon size={15} aria-hidden="true" /> Copy link
      </button>
      {mainSlug && (
        <button onClick={() => copy(true)}>
          <LinkIcon size={15} aria-hidden="true" /> Copy link with my main
        </button>
      )}
      {copied && <span className="muted"> Copied {copied}</span>}
    </span>
  )
}

export default function Move() {
  const { char, move: moveParam } = useParams()
  const { data, error } = useChar(char)
  const { data: index } = useIndex()
  const { main } = useMain()
  const found = data ? findMove(data.moves, moveParam ?? '').move : undefined
  usePageMeta(
    data && found ? moveTitle(data.character, found) : data ? characterTitle(data.character) : undefined,
    data && found ? moveDescription(data.character, found) : undefined,
  )
  if (!data) return <Loading error={error} />

  const query = moveParam ?? '' // the router already decodes %23 etc.
  const { move: m, candidates } = findMove(data.moves, query)
  const summary = index?.characters.find((c) => c.slug === data.slug)

  if (!m) {
    return (
      <main className="page">
        <h1>
          {data.character}: no move "{query}"
        </h1>
        {candidates.length > 0 && (
          <>
            <p>Did you mean:</p>
            <ul>
              {candidates.map((c) => (
                <li key={c.id}>
                  <Link to={moveHref(data.slug, c)}>{c.command}</Link> {c.name && <span className="muted">{c.name}</span>}
                </li>
              ))}
            </ul>
          </>
        )}
        <Link to={`/${data.slug}`}>All of {data.character}'s moves</Link>
      </main>
    )
  }

  const byId = new Map(data.moves.map((x) => [x.id, x]))
  const chain: MoveT[] = []
  for (let cur: MoveT | undefined = m; cur; cur = cur.parent ? byId.get(cur.parent) : undefined) chain.unshift(cur)
  const followUps = data.moves.filter((x) => x.parent === m.id)
  const jails = (m.counters ?? []).filter((c) => c.type === 'jails')
  const video = videoUrl(m)
  const mainSlug = main?.data.slug ?? null

  return (
    <main className="page move">
      <nav className="crumbs">
        <Link to={`/${data.slug}`}>
          <Portrait c={summary} /> {data.character}
        </Link>
        {' / '}
        <Link to={`/${data.slug}/lab`}>What to lab</Link>
      </nav>

      <header className="move-head">
        <h1 className="input">{m.command}</h1>
        {m.name && <p className="move-name">{m.name}</p>}
        {m.alias && <p className="muted">Also written {m.alias}</p>}
        {m.caveat && (
          <p className="caveat">
            <span aria-hidden="true">⚠</span> {m.caveat}
          </p>
        )}
        <ClipButton m={m} label="Watch" />
        <CopyLink mainSlug={mainSlug} />
      </header>

      <Frames m={m} />

      {m.properties?.length ? (
        <ul className="props">
          {m.properties.map((p) => (
            <li key={p} className={`prop prop-${p}`}>
              {pretty(p)}
            </li>
          ))}
        </ul>
      ) : null}

      <section>
        <h2>What you can do{main ? ` as ${main.data.character}` : ''}</h2>
        <WhatToDo m={m} main={main} all />
        {jails.length > 0 && (
          <ul className="todo">
            {jails.map((c, i) => (
              <li key={i} className="todo-jails muted">
                {describeCounter(c)}
              </li>
            ))}
          </ul>
        )}
        {!main && <p className="hint">Pick your main at the top to see your punish.</p>}
      </section>

      {m.stance_options?.length ? (
        <section>
          <h2>Stance options</h2>
          <StanceOptions m={m} names={data.stance_names} />
        </section>
      ) : null}

      {(chain.length > 1 || followUps.length > 0) && (
        <section>
          <h2>String</h2>
          <ol className="chain">
            {chain.map((x) => (
              <li key={x.id} className={x.id === m.id ? 'current' : ''}>
                <Link to={moveHref(data.slug, x)}>{x.command}</Link>
              </li>
            ))}
          </ol>
          {followUps.length > 0 && (
            <p>
              Continues into:{' '}
              {followUps.map((x, i) => (
                <span key={x.id}>
                  {i > 0 && ', '}
                  <Link to={moveHref(data.slug, x)}>{x.command}</Link>
                </span>
              ))}
            </p>
          )}
        </section>
      )}

      <section>
        <h2>Your notes</h2>
        <NoteEditor m={m} scope={null} label="For every character you play" />
        {main && <NoteEditor m={m} scope={mainSlug} label={`Only when playing ${main.data.character}`} />}
      </section>

      {(m.notes?.length || video) && (
        <section>
          <h2>Wavu notes</h2>
          <ul>
            {m.notes?.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
          {video && (
            <p>
              <a href={video} target="_blank" rel="noreferrer">
                Video on Wavu Wiki
              </a>
            </p>
          )}
          {m.crush?.length ? (
            <p className="muted">
              {m.crush.map((c) => `${pretty(c.type)} ${c.from ?? '?'}~${c.to ?? ''}`).join(', ')}
            </p>
          ) : null}
        </section>
      )}
    </main>
  )
}
