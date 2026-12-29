import { Fragment, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  CircleCheck,
  Dumbbell,
  FlaskConical,
  GraduationCap,
  Hand,
  LayoutGrid,
  Lightbulb,
  MessageSquarePlus,
  Settings as SettingsIcon,
  Swords,
  Target,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { ClipButton } from './ClipButton'
import { portraitUrl, type CharSummary, type Move, type Punisher } from './data'
import { useIndex, useMain } from './hooks'
import {
  answerParts,
  hitLevelText,
  isThrow,
  lowReaction,
  throwBreakText,
  describeCounter,
  describeStanceOption,
  interruptNeeds,
  lastHitCounters,
  moveHref,
  ordinal,
  punishFor,
  punisherDetails,
  usableCounters,
  type Main,
} from './logic'
import { STATUSES, noteKey, notesFor, saveNote, setMain, useStore, type Status } from './store'

/** Applay's answer, with each move linked into your main's movelist. */
export function MatchupText({ text, main }: { text: string; main: Main }) {
  return (
    <>
      {answerParts(text, main.data.moves).map((p, i) => (
        <span key={i}>
          {p.sep}
          {p.pre}
          {p.move ? <Link to={moveHref(main.data.slug, p.move)}>{p.text}</Link> : p.text}
          {p.rest}
        </span>
      ))}
    </>
  )
}

import { REPO_URL, SITE_NAME } from './seo'

export const APP_NAME = SITE_NAME

export function Portrait({ c, size = 'sm' }: { c?: CharSummary; size?: 'sm' | 'md' | 'lg' }) {
  const src = portraitUrl(c)
  if (!src) return <span className={`portrait portrait-${size} portrait-empty`} />
  const img = <img className={`portrait portrait-${size}`} src={src} alt="" loading="lazy" />
  // the large one gets an outline that follows the cut corners
  return size === 'lg' ? <span className="portrait-frame">{img}</span> : img
}

/** Top of every page: pick your main. Saved in this browser. */
const SUGGEST_SEEN = 'tk.suggestSeen'

function suggestSeen(): boolean {
  try {
    return localStorage.getItem(SUGGEST_SEEN) === '1'
  } catch {
    return true // storage blocked: don't pop up on every page
  }
}

/** Corner button inviting people to send in what's missing. Open on the first
 *  visit; once closed it stays closed (remembered in this browser) until the
 *  button is clicked again. Not shown on Settings, where the form is. */
export function SuggestButton() {
  const { pathname } = useLocation()
  const [open, setOpenState] = useState(() => !suggestSeen())
  const setOpen = (next: boolean) => {
    setOpenState(next)
    if (!next) {
      try {
        localStorage.setItem(SUGGEST_SEEN, '1')
      } catch {
        // storage blocked: it just opens again next visit
      }
    }
  }
  if (pathname === '/settings') return null
  return (
    <div className="suggest">
      {open && (
        <div className="suggest-card" role="dialog" aria-label="Send in what's missing">
          <button className="suggest-close" onClick={() => setOpen(false)} aria-label="Close">
            <X size={16} aria-hidden="true" />
          </button>
          <strong>Know something that's missing?</strong>
          <p>
            Which way to step a move, which hit to duck, a throw break or a better punish: add it to the move's notes and
            send them in. Everything that checks out goes on the site for everyone, with credit to you if you want it.
          </p>
          <Link to="/settings#send" className="suggest-link" onClick={() => setOpen(false)}>
            How to send your notes
          </Link>
          {REPO_URL && (
            <span className="suggest-alt">
              {' '}or{' '}
              <a href={REPO_URL} target="_blank" rel="noreferrer">
                make a pull request
              </a>
            </span>
          )}
        </div>
      )}
      <button
        className="suggest-button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label="Send in what's missing"
        title="Send in what's missing"
      >
        <MessageSquarePlus size={22} aria-hidden="true" />
      </button>
    </div>
  )
}

/** Tabs on every character page. */
export function CharTabs({ slug, active }: { slug: string; active: 'moves' | 'lab' | 'learn' }) {
  const tabs = [
    ['moves', `/${slug}`, 'Moves'],
    ['lab', `/${slug}/lab`, <><span className="tab-long">What to lab</span><span className="tab-short">Lab</span></>],
    ['learn', `/${slug}/learn`, 'Learn'],
  ] as const
  return (
    <nav className="tabs">
      {tabs.map(([id, to, label]) => (
        <Link key={id} to={to} className={id === active ? 'active' : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  )
}

export function TopBar() {
  const { data: index } = useIndex()
  const { slug, fromLink } = useMain()
  const saved = useStore().main
  const [params, setParams] = useSearchParams()
  const current = index?.characters.find((c) => c.slug === slug)

  return (
    <header className="topbar">
      <Link to="/" className="brand" aria-label="Characters">
        <LayoutGrid size={18} aria-hidden="true" />
        <span className="brand-text">Characters</span>
      </Link>
      <div className="topbar-center">
      <label className="main-picker">
        <Portrait c={current} />
        <span className="main-picker-label">Playing as</span>
        <select
          value={slug ?? ''}
          onChange={(e) => {
            setMain(e.target.value || null)
            if (params.has('as')) {
              params.delete('as')
              setParams(params, { replace: true })
            }
          }}
        >
          <option value="">No main selected</option>
          {index?.characters.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.character}
            </option>
          ))}
        </select>
      </label>
      {fromLink && (
        <span className="link-context">
          Showing this link as {current?.character}.{' '}
          <button
            className="linklike"
            onClick={() => {
              params.delete('as')
              setParams(params, { replace: true })
            }}
          >
            {saved ? 'Use my main' : 'Clear'}
          </button>
        </span>
      )}
      </div>
      <nav className="topnav">
        {current && (
          <Link to={`/${current.slug}/learn`} className="nav-learn" aria-label={`Learn ${current.character}`} title={`Learn ${current.character}`}>
            <GraduationCap size={17} aria-hidden="true" />
            <span className="nav-learn-label">Learn</span> <span className="nav-learn-name">{current.character}</span>
          </Link>
        )}
        <Link to="/lab" className="icon-button" title="Your lab list" aria-label="Your lab list">
          <FlaskConical size={18} aria-hidden="true" />
        </Link>
        <Link to="/settings" className="icon-button" title="Settings" aria-label="Settings">
          <SettingsIcon size={18} aria-hidden="true" />
        </Link>
      </nav>
    </header>
  )
}

export function Frames({ m }: { m: Move }) {
  const cls = (v?: number) => (v == null ? '' : v > 0 ? 'plus' : v === 0 ? 'neutral' : v >= -9 ? 'minus' : 'punishable')
  return (
    <dl className="frames">
      <div>
        <dt>Startup</dt>
        <dd>{m.startup ?? '—'}</dd>
      </div>
      <div>
        <dt>Hit level</dt>
        <dd>{hitLevelText(m.hit_level) ?? '—'}</dd>
      </div>
      <div>
        <dt>Damage</dt>
        <dd>{m.damage ?? '—'}</dd>
      </div>
      <div>
        <dt>{isThrow(m) ? 'On break' : 'On block'}</dt>
        <dd className={cls(m.block?.max)}>{m.block?.text ?? '—'}</dd>
      </div>
      <div>
        <dt>On hit</dt>
        <dd className={cls(m.hit?.min)}>{m.hit?.text ?? '—'}</dd>
      </div>
      <div>
        <dt>Counter hit</dt>
        <dd className={cls(m.counter_hit?.min)}>{m.counter_hit?.text ?? '—'}</dd>
      </div>
      <div>
        <dt>Recovery</dt>
        <dd>{m.recovery ?? '—'}</dd>
      </div>
    </dl>
  )
}

/** One line per thing you can do about a move, for the selected main. */
export function WhatToDo({ m, main, all = false }: { m: Move; main: Main | null; all?: boolean }) {
  const counters = all ? usableCounters(m, main) : lastHitCounters(m, main)
  const p = punishFor(m, main)
  const mainSlug = main?.data.slug
  const renderPicks = (picks: Punisher[]) =>
    picks.map((b, i) => (
      <span key={`pick-${i}`} className="pick">
        {i > 0 && ' · '}
        {b.slug && mainSlug ? <Link to={moveHref(mainSlug, b)}>{b.move}</Link> : b.move}{' '}
        <span className="muted">({punisherDetails(b)})</span>
        {b.note && <span className="pick-note"> {b.note}</span>}
        <StanceOptions m={main?.data.moves.find((x) => x.slug === b.slug)} names={main?.data.stance_names} compact />
        {b.source === 'generated' && (
          <span className="generated" title="Picked from frame data; nobody has checked it yet">
            {' '}
            generated, unchecked
          </span>
        )}
        {b.source === 'suggested' && (
          <span className="generated" title="A best guess from frame data: try it in practice">
            {' '}
            suggested
          </span>
        )}
      </span>
    ))
  const specific = main ? m.matchup?.answers[main.data.slug] : undefined
  const low = all ? lowReaction(m) : undefined
  const brk = throwBreakText(m)
  if (!counters.length && !p && !m.tip && !specific && !low && !brk) return null
  return (
    <ul className="todo">
      {specific && main && (
        <li className="todo-matchup">
          Specific answer{m.matchup?.hit ? ` (${ordinal(m.matchup.hit)} hit)` : ''}: <MatchupText text={specific} main={main} />{' '}
          <span className="muted source" title="From Applay's matchup punishment table">
            Applay
          </span>
        </li>
      )}
      {brk && <li className="todo-break">{brk}</li>}
      {m.tip && <li className="todo-tip">{m.tip}</li>}
      {low && <li className="todo-low">{low}</li>}
      {counters.map((c, i) => {
        const needs = interruptNeeds(c, main)
        return (
          <li key={i} className={`todo-${c.type}${needs ? ' todo-risky' : ''}`}>
            {describeCounter(c)}
            {needs && mainSlug && (
              <span className="caveat">
                {' '}
                only with{' '}
                {needs.slug ? <Link to={moveHref(mainSlug, needs)}>{needs.command}</Link> : needs.command} (i
                {needs.frames})
                {needs.caveat && (
                  <>
                    {' '}
                    <span className="caveat-icon" aria-hidden="true">
                      ⚠
                    </span>{' '}
                    {needs.caveat}
                  </>
                )}
              </span>
            )}
          </li>
        )
      })}
      {p && (
        <li className="todo-punish">
          Punishable: <span className="punishable">−{p.frames}</span>
          {p.crouching ? ' (you block it crouching)' : ''}
          {p.grounded && (
            <span className="pick-note" title="Only moves whose first hit connects on a grounded opponent">
              {' '}
              (they end up on the ground: use something that hits grounded)
            </span>
          )}
          {p.ruleNote ? (
            <span className="pick-note"> ({p.ruleNote})</span>
          ) : (
            p.midsOnly && <span className="muted" title="Highs whiff on a crouching opponent"> (they recover crouching: mids only)</span>
          )}
          {main &&
            (specific && (p.best?.source === 'suggested' || m.matchup?.no_ladder?.includes(main.data.slug)) ? (
              <span className="muted"> on paper: see the specific answer above</span>
            ) : p.best ? (
              <>
                {' → '}
                {p.ifStance && (
                  <>
                    {`if ${p.ifStance.stance} transition: `}
                    {p.ifStance.picks.length ? renderPicks(p.ifStance.picks) : <span className="muted">no mid fast enough</span>}
                    {' · otherwise: '}
                  </>
                )}
                {renderPicks(p.picks)}
                {p.conditional.map((c, i) => (
                  <span key={`when-${i}`} className="conditional">
                    {` · in ${c.when}: `}
                    {c.slug && mainSlug ? <Link to={moveHref(mainSlug, c)}>{c.move}</Link> : c.move} ({punisherDetails(c)})
                    {c.note && <span className="muted"> {c.note}</span>}
                  </span>
                ))}
                {p.others.length > 0 && (
                  <span className="muted">
                    {' · or '}
                    {p.others.map((o, i) => (
                      <span key={i}>
                        {i > 0 && ', '}
                        {o.slug && mainSlug ? <Link to={moveHref(mainSlug, o)}>{o.move}</Link> : o.move} ({punisherDetails(o)})
                        {o.source === 'suggested' && o.note && <span className="muted"> {o.note}</span>}
                      </span>
                    ))}
                  </span>
                )}
              </>
            ) : (
              <span className="muted">
                {' '}
                → nothing in {main.data.character}'s ladder fits{p.midsOnly ? ' (no mid fast enough)' : ''}
              </span>
            ))}
        </li>
      )}
    </ul>
  )
}

/** Where a move can go next: stances and how to get there. */
export function StanceOptions({ m, names, compact = false }: { m?: Move; names?: Record<string, string>; compact?: boolean }) {
  const opts = m?.stance_options ?? []
  if (!opts.length) return null
  if (compact)
    return (
      <span className="stance-options compact">
        {' → '}
        {opts.map((o) => describeStanceOption(o, names)).join(' · ')}
      </span>
    )
  return (
    <ul className="stance-options">
      {opts.map((o, i) => (
        <li key={i} title={o.text}>
          {describeStanceOption(o, names)}
          {(o.block || o.hit || o.recovery != null) && (
            <span className="muted">
              {' '}
              ({[o.block && `${o.block} on block`, o.hit && `${o.hit} on hit`, o.recovery != null && `r${o.recovery}`]
                .filter(Boolean)
                .join(', ')}
              )
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

/** Lab status toggles. compact: icons only (in tables), with the name as tooltip. */
export function StatusButtons({ moveId, scope, compact = false }: { moveId: string; scope?: string | null; compact?: boolean }) {
  const notes = useStore().notes
  const key = noteKey(moveId, scope)
  const status = notes[key]?.status
  return (
    <span className={`status-buttons${compact ? ' compact' : ''}`} role="group" aria-label="Lab status">
      {STATUSES.map((s) => (
        <button
          key={s.value}
          className={status === s.value ? 'active' : ''}
          aria-pressed={status === s.value}
          aria-label={compact ? s.label : undefined}
          title={compact ? s.label : undefined}
          onClick={() => saveNote(key, { status: status === s.value ? undefined : (s.value as Status) })}
        >
          <StatusIcon status={s.value} size={compact ? 15 : 13} />
          {!compact && s.label}
        </button>
      ))}
    </span>
  )
}

const STATUS_ICONS: Record<Status, LucideIcon> = { to_lab: FlaskConical, practicing: Dumbbell, solved: CircleCheck }

export function StatusIcon({ status, size = 13 }: { status?: Status; size?: number }) {
  const Icon = status && STATUS_ICONS[status]
  return Icon ? <Icon size={size} aria-hidden="true" /> : null
}

export function NoteBadges({ moveId, main }: { moveId: string; main: string | null }) {
  const notes = notesFor(useStore().notes, moveId, main)
  if (!notes.length) return null
  return (
    <span className="note-badges">
      {notes.map(({ key, note }) => (
        <span key={key} className={`badge status-${note.status ?? 'none'}`} title={note.note}>
          <StatusIcon status={note.status} />
          {STATUSES.find((s) => s.value === note.status)?.label ?? 'Note'}
        </span>
      ))}
    </span>
  )
}

const LEVEL_NAMES: Record<string, string> = { high: 'High', mid: 'Mid', low: 'Low', throw: 'Throw', special: 'Special' }

/** One Wavu hit level token ("h", "M", "sl", "th(h)", "m!") to a display class. */
function levelKind(token: string): keyof typeof LEVEL_NAMES {
  const t = token.toLowerCase()
  if (/^t|^\(t\)/.test(t)) return 'throw'
  if (/^(ub|r|sp|special)/.test(t) || t.includes('!')) return 'special'
  if (/^s?l/.test(t)) return 'low'
  if (/^s?m/.test(t)) return 'mid'
  if (/^h/.test(t)) return 'high'
  return 'special'
}

/** Hit levels as small colored blocks. Wavu caps (hits grounded) get a marker. */
export function HitLevels({ level }: { level?: string }) {
  const tokens = (level ?? '').split(',').map((t) => t.trim()).filter(Boolean)
  if (!tokens.length) return <span className="muted">—</span>
  return (
    <span className="levels">
      {tokens.map((t, i) => {
        const kind = levelKind(t)
        const grounded = /^[HMLS]/.test(t)
        const unblockable = t.includes('!')
        const title = [LEVEL_NAMES[kind], unblockable && 'unblockable', grounded && 'hits grounded'].filter(Boolean).join(', ')
        return (
          <span key={i} className={`lvl lvl-${kind}${grounded ? ' lvl-grounded' : ''}`} title={title}>
            {hitLevelText(t)}
          </span>
        )
      })}
    </span>
  )
}

function Tag({ kind, title, icon: Icon, children }: { kind: string; title?: string; icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <span className={`tag tag-${kind}`} title={title}>
      {Icon && <Icon size={13} aria-hidden="true" className="tag-icon" />}
      {children}
    </span>
  )
}

const STEP_ICONS: Record<string, LucideIcon> = { left: ArrowLeft, right: ArrowRight, either: ArrowLeftRight }

const TIMING_SHORT = { reaction: 'react', prediction: 'predict', borderline: 'borderline' } as const

/** "What you can do" for a table row: short tags; the move page has the full sentences. */
export function TodoTags({ m, main, href }: { m: Move; main: Main | null; href: string }) {
  const counters = lastHitCounters(m, main)
  const p = punishFor(m, main)
  const mainSlug = main?.data.slug
  const specific = main ? m.matchup?.answers[main.data.slug] : undefined
  const brk = m.throw_break
  if (!counters.length && !p && !m.tip && !specific && !brk) return null
  const hit = (n?: number) => (n ? ` · hit ${n}` : '')
  const overridden = !!(main && specific && p && (p.best?.source === 'suggested' || m.matchup?.no_ladder?.includes(main.data.slug)))
  return (
    <div className="tags">
      {specific && main && (
        <Tag kind="answer" icon={Target} title="Specific answer, from Applay's matchup table">
          <MatchupText text={specific} main={main} />
        </Tag>
      )}
      {brk && <Tag kind="break" icon={Hand}>{brk === 'unbreakable' ? "Can't break" : `Break ${brk}`}</Tag>}
      {counters.map((c, i) => {
        if (c.type === 'duck') return <Tag key={i} kind="duck" icon={ArrowDown} title={describeCounter(c)}>Duck{hit(c.hit)}</Tag>
        if (c.type === 'step') {
          const dir = c.direction === 'either' ? 'either way' : c.direction
          return (
            <Tag key={i} kind={`step tag-${c.timing ?? 'any'}`} icon={STEP_ICONS[c.direction ?? 'either']} title={describeCounter(c)}>
              Step {dir}
              {hit(c.hit)}
              {c.timing && ` · ${TIMING_SHORT[c.timing]}`}
            </Tag>
          )
        }
        if (c.type === 'interrupt') {
          const needs = interruptNeeds(c, main)
          return (
            <Tag
              key={i}
              kind={`interrupt${needs ? ' tag-risky' : ''}`}
              icon={Zap}
              title={describeCounter(c) + (needs ? ` – only with ${needs.command} (i${needs.frames})${needs.caveat ? `: ${needs.caveat}` : ''}` : '')}
            >
              Interrupt{hit(c.hit)} · i{c.max_startup}
              {needs && ` (${needs.command} only)`}
            </Tag>
          )
        }
        return null
      })}
      {p && (
        <Tag
          kind="punish"
          icon={Swords}
          title={[
            p.crouching && 'You block it crouching',
            p.grounded && 'They end up on the ground: only moves that hit grounded',
            p.ruleNote ?? (p.midsOnly && 'They recover crouching: mids only'),
            ...(p.ifStance?.picks ?? []).map((b) => `If ${p.ifStance?.stance} transition: ${b.move} (${punisherDetails(b)})`),
            ...p.picks.map((b) => `${b.move} (${punisherDetails(b)})${b.note ? `: ${b.note}` : ''}`),
            ...p.conditional.map((c) => `In ${c.when}: ${c.move} (${punisherDetails(c)})`),
            p.others.length && `Or ${p.others.map((o) => o.move).join(', ')}`,
          ]
            .filter(Boolean)
            .join('\n')}
        >
          <span className="punish-frames">−{p.frames}</span>
          {main &&
            (overridden ? (
              <span className="muted"> see answer</span>
            ) : p.picks.length ? (
              <>
                {' → '}
                {p.ifStance && !p.ifStance.picks.length && `no mid if ${p.ifStance.stance}, else `}
                {[...(p.ifStance?.picks ?? []), ...p.picks].map((b, i) => (
                  <span key={i}>
                    {i > 0 && (i === p.ifStance?.picks.length ? ', else ' : ' / ')}
                    {b.slug && mainSlug ? <Link to={moveHref(mainSlug, b)}>{b.move}</Link> : b.move}
                    {(b.source === 'generated' || b.source === 'suggested') && (
                      <sup className="unchecked" title={b.source === 'generated' ? 'generated, unchecked' : 'suggested'}>
                        ?
                      </sup>
                    )}
                    {i + 1 === p.ifStance?.picks.length && ` if ${p.ifStance.stance}`}
                  </span>
                ))}
              </>
            ) : (
              <span className="muted"> nothing fits</span>
            ))}
          {(p.midsOnly || p.grounded || p.ruleNote) && <span className="tag-flag">{p.grounded ? 'grounded' : p.ruleNote ? 'rule' : 'mids'}</span>}
        </Tag>
      )}
      {m.tip && (
        <Link to={href} className="tag tag-tip" title={m.tip}>
          <Lightbulb size={13} aria-hidden="true" className="tag-icon" />
          Tip
        </Link>
      )}
    </div>
  )
}

/** Advantage as a badge: plus, neutral-ish, or punishable. */
function AdvCell({ adv, cls }: { adv?: { text: string; min?: number; flags?: string[] }; cls?: string }) {
  if (!adv?.text) return <span className="muted">—</span>
  // Several outcomes ("+29a (+19a) / +17a (+10) / ...") wrap between outcomes, never inside one.
  const parts = adv.text.split(' / ')
  return (
    <span className={`adv adv-${cls ?? 'none'}`}>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="adv-part">
            {p}
            {i < parts.length - 1 && ' /'}
          </span>
        </Fragment>
      ))}
    </span>
  )
}

function hitClass(adv?: { min?: number; flags?: string[] }) {
  if (!adv) return undefined
  if (adv.flags?.includes('airborne')) return 'launch'
  if (adv.flags?.includes('downed')) return 'down'
  if (adv.min == null) return undefined
  return adv.min > 0 ? 'plus' : adv.min === 0 ? 'neutral' : 'safe'
}

export function MoveTable({
  moves,
  charSlug,
  main,
  showStatus = false,
  blockLabel = 'Block',
}: {
  moves: Move[]
  charSlug: string
  main: Main | null
  showStatus?: boolean
  /** "Break" for a table of throws: their block frames are frames after a break */
  blockLabel?: string
}) {
  const { search } = useLocation()
  const as = new URLSearchParams(search).get('as')
  const suffix = as ? `?as=${encodeURIComponent(as)}` : ''
  if (!moves.length) return <p className="muted">No moves match.</p>
  return (
    <table className="moves">
      <thead>
        <tr>
          <th className="c-input">Input</th>
          <th className="c-level">Hits</th>
          <th className="c-num">Startup</th>
          <th className="c-num">{blockLabel}</th>
          <th className="c-num">Hit</th>
          <th className="c-num c-dmg">Dmg</th>
          <th className="c-todo">What you can do</th>
          {showStatus && <th className="c-status">Status</th>}
        </tr>
      </thead>
      <tbody>
        {moves.map((m) => {
          const href = moveHref(charSlug, m) + suffix
          return (
            <tr key={m.id}>
              <td className="c-input">
                <Link to={href} className="input">
                  {m.command}
                </Link>
                <ClipButton m={m} />
                {m.name && <div className="move-name">{m.name}</div>}
                <NoteBadges moveId={m.id} main={main?.data.slug ?? null} />
              </td>
              <td className="c-level" data-label="Hits">
                <HitLevels level={m.hit_level} />
              </td>
              <td className="c-num" data-label="Startup" title={m.startup}>
                {m.startup_first != null ? `i${m.startup_first}` : m.startup ?? '—'}
              </td>
              <td className="c-num" data-label={blockLabel}>
                <AdvCell adv={m.block} cls={m.block_class} />
              </td>
              <td className="c-num" data-label="Hit">
                <AdvCell adv={m.hit} cls={hitClass(m.hit)} />
              </td>
              <td className="c-num c-dmg" data-label="Dmg">
                {m.damage?.replace(/,/g, ',\u200b') ?? '—'}
              </td>
              <td className="c-todo">
                <TodoTags m={m} main={main} href={href} />
              </td>
              {showStatus && (
                <td className="c-status">
                  <StatusButtons moveId={m.id} compact />
                </td>
              )}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export function Loading({ error }: { error?: string }) {
  const nav = useNavigate()
  if (error)
    return (
      <div className="error">
        <p>{error}</p>
        <button onClick={() => nav('/')}>Back to characters</button>
      </div>
    )
  return <p className="muted">Loading…</p>
}
