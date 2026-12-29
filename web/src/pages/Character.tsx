import { ChevronDown, Search, SlidersHorizontal } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { CharTabs, Loading, MoveTable, Portrait } from '../components'
import type { Move } from '../data'
import { useChar, useIndex, useMain } from '../hooks'
import { isThrow, lastHitCounters, punishFor, searchMoves, type Main } from '../logic'
import { characterDescription, characterTitle, usePageMeta } from '../seo'

// Every filter lives in the URL, so a filtered list can be shared as a link.
const BLOCK = ['plus', 'neutral', 'safe', 'unsafe'] as const
const COUNTERS = ['duck', 'step', 'interrupt', 'punish'] as const
const LEVELS = [
  ['h', 'High'],
  ['m', 'Mid'],
  ['l', 'Low'],
  ['sm', 'Special mid'],
  ['sl', 'Special low'],
  ['throw', 'Throw'],
] as const
const PROPS = [
  'homing', 'power_crush', 'heat_engager', 'tornado', 'low_crush', 'high_crush', 'parry',
  'chip', 'jails', 'force_crouch', 'hits_grounded', 'balcony_break', 'floor_break', 'wall_crush', 'spike',
] as const
const STARTUP = [10, 11, 12, 13, 14, 15, 16, 18, 20] as const

function applyFilters(moves: Move[], p: URLSearchParams, main: Main | null): Move[] {
  let out = p.get('q') ? searchMoves(moves, p.get('q')!) : moves
  const block = p.get('block')
  if (block) out = out.filter((m) => m.block_class === block)
  const counter = p.get('counter')
  if (counter === 'punish') out = out.filter((m) => punishFor(m, main))
  else if (counter) out = out.filter((m) => lastHitCounters(m, main).some((c) => c.type === counter))
  const level = p.get('level')
  if (level) out = out.filter((m) => m.levels?.includes(level))
  for (const prop of p.getAll('prop')) out = out.filter((m) => m.properties?.includes(prop))
  const stance = p.get('stance')
  if (stance) out = out.filter((m) => m.states?.includes(stance))
  const max = Number(p.get('startup'))
  if (max) out = out.filter((m) => m.startup_first != null && m.startup_first <= max)
  if (p.get('strings')) out = out.filter((m) => m.parent)
  return out
}

function Chip({ param, value, label, multi = false }: { param: string; value: string; label: string; multi?: boolean }) {
  const [params, setParams] = useSearchParams()
  const on = multi ? params.getAll(param).includes(value) : params.get(param) === value
  return (
    <button
      className={`chip ${on ? 'active' : ''}`}
      aria-pressed={on}
      onClick={() => {
        const next = new URLSearchParams(params)
        if (multi) {
          const rest = next.getAll(param).filter((v) => v !== value)
          next.delete(param)
          ;(on ? rest : [...rest, value]).forEach((v) => next.append(param, v))
        } else if (on) next.delete(param)
        else next.set(param, value)
        setParams(next, { replace: true })
      }}
    >
      {label}
    </button>
  )
}

/** Movelist sections: attacks first, then throws, then moves that don't hit
 *  (Ki Charge, stance entries, Jaguar Step). Strings that end in a throw
 *  start as attacks, so they stay with the attacks. */
const SECTIONS = [
  { key: 'moves', title: 'Moves' },
  { key: 'throws', title: 'Throws' },
  { key: 'other', title: 'Parries, stances, movement and wall jumps' },
] as const

// The universal wall jump (back to the wall, b,b,UB) is movement, even when it ends in an attack.
const WALL_JUMP = /back to wall|^b,b,ub$/i

function section(m: Move): (typeof SECTIONS)[number]['key'] {
  if (WALL_JUMP.test(m.command) || /wall jump/i.test(m.name ?? '')) return 'other'
  if (!(m.hit_level ?? '').trim()) return 'other'
  return isThrow(m) ? 'throws' : 'moves'
}

const pretty = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

export default function Character() {
  const { char } = useParams()
  const { data, error } = useChar(char)
  const { data: index } = useIndex()
  const { main } = useMain()
  const [params, setParams] = useSearchParams()
  // collapsed by default; open when the link already carries a search or filters
  const [filtersOpen, setFiltersOpen] = useState(() => [...params.keys()].some((k) => k !== 'as'))
  const moves = useMemo(() => (data ? applyFilters(data.moves, params, main) : []), [data, params, main])
  usePageMeta(data && characterTitle(data.character), data && characterDescription(data.character, data.moves.length))

  if (!data) return <Loading error={error} />
  const summary = index?.characters.find((c) => c.slug === data.slug)
  const active = [...params.keys()].filter((k) => k !== 'as')
  const filtered = active.length > 0

  return (
    <main className="page character">
      <header className="page-head">
        <Portrait c={summary} size="lg" />
        <div>
          <h1>{data.character}</h1>
          <CharTabs slug={data.slug} active="moves" />
        </div>
      </header>

      <details className="filters" open={filtersOpen} onToggle={(e) => setFiltersOpen(e.currentTarget.open)}>
        <summary>
          <SlidersHorizontal size={17} aria-hidden="true" />
          <span>Search and filters</span>
          {filtered && <span className="filters-count">{active.length} active</span>}
          <ChevronDown size={18} aria-hidden="true" className="filters-chevron" />
        </summary>
        <div className="filters-body">
        <label className="search-field">
          <Search size={17} aria-hidden="true" />
        <input
          type="search"
          placeholder='Search like "df2" or a move name'
          value={params.get('q') ?? ''}
          onChange={(e) => {
            const next = new URLSearchParams(params)
            if (e.target.value) next.set('q', e.target.value)
            else next.delete('q')
            setParams(next, { replace: true })
          }}
        />
        </label>
        <div className="filter-group">
          <span className="filter-label">You can</span>
          {COUNTERS.map((c) => (
            <Chip key={c} param="counter" value={c} label={pretty(c)} />
          ))}
          <Chip param="strings" value="1" label="Strings only" />
        </div>
        <div className="filter-group">
          <span className="filter-label">On block</span>
          {BLOCK.map((b) => (
            <Chip key={b} param="block" value={b} label={pretty(b)} />
          ))}
        </div>
        <div className="filter-group">
          <span className="filter-label">Hit level</span>
          {LEVELS.map(([v, l]) => (
            <Chip key={v} param="level" value={v} label={l} />
          ))}
        </div>
        <div className="filter-group">
          <span className="filter-label">Startup</span>
          {STARTUP.map((s) => (
            <Chip key={s} param="startup" value={String(s)} label={`≤ i${s}`} />
          ))}
        </div>
        <div className="filter-group">
          <span className="filter-label">Properties</span>
          {PROPS.map((p) => (
            <Chip key={p} param="prop" value={p} label={pretty(p)} multi />
          ))}
        </div>
        {data.stances.length > 0 && (
          <div className="filter-group">
            <span className="filter-label">Stances</span>
            {data.stances.map((s) => (
              <Chip key={s} param="stance" value={s} label={data.stance_names[s] ? `${s} (${data.stance_names[s]})` : s} />
            ))}
            <Link to={`/${data.slug}/learn#stances`}>How to get into each</Link>
          </div>
        )}
        {filtered && (
          <button
            className="linklike"
            onClick={() => {
              const next = new URLSearchParams()
              if (params.get('as')) next.set('as', params.get('as')!)
              setParams(next, { replace: true })
            }}
          >
            Clear filters
          </button>
        )}
        </div>
      </details>

      <p className="muted">
        {moves.length} of {data.moves.length} moves
      </p>
      {SECTIONS.map(({ key, title }) => {
        const rows = moves.filter((m) => section(m) === key)
        if (!rows.length) return null
        return (
          <section key={key} className="move-section">
            {/* the attack list needs no heading unless other sections follow */}
            {(key !== 'moves' || rows.length < moves.length) && (
              <h2>
                {title} <span className="muted small">{rows.length}</span>
              </h2>
            )}
            <MoveTable moves={rows} charSlug={data.slug} main={main} blockLabel={key === 'throws' ? 'Break' : 'Block'} />
          </section>
        )
      })}
    </main>
  )
}
