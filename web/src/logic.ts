// Context logic: what a move means for the player's selected main.
// Mirrors scripts/tk.py so the CLI and the site agree.
import type { CharData, Counter, Move, Punisher, StanceOption } from './data'

/** How people type inputs: 'f,F+3,1' -> 'ff3,1', 'df+2,1' -> 'df2,1'. */
/** Hit levels for display, all caps ("h,L" -> "H,L"). Wavu's case means
 *  "also hits grounded"; that's kept in the data and shown as a property. */
export function hitLevelText(level: string | undefined): string | undefined {
  return level?.toUpperCase()
}

export function canon(cmd: string | undefined): string {
  return (cmd ?? '')
    .replace(/\u200b/g, '')
    .replace(/\s+/g, '_')
    .replace(/(?<=[A-Za-z])\+/g, '')
    .replace(/(?<=[A-Za-z]),(?=[A-Za-z])/g, '')
    .replace(/\//g, '|')
    .toLowerCase()
}

export function moveHref(charSlug: string, m: Move | Punisher | { slug?: string }): string {
  return `/${charSlug}/${encodeURIComponent(m.slug ?? '')}`
}

/** Find a move from a URL or typed input. Exact slug first, then forgiving matches. */
export function findMove(moves: Move[], query: string): { move?: Move; candidates: Move[] } {
  const exact = moves.find((m) => m.slug === query)
  if (exact) return { move: exact, candidates: [] }
  const q = canon(query)
  for (const test of [
    (m: Move) => m.slug.toLowerCase() === query.toLowerCase(),
    (m: Move) => canon(m.command) === q,
    (m: Move) => (m.alias ?? '').split(/\s*;\s*/).some((a) => canon(a) === q),
  ]) {
    const found = moves.filter(test)
    if (found.length === 1) return { move: found[0], candidates: [] }
    if (found.length > 1) return { candidates: found }
  }
  return { candidates: searchMoves(moves, query).slice(0, 20) }
}

export function searchMoves(moves: Move[], query: string): Move[] {
  const q = canon(query)
  if (!q) return moves
  const words = query.toLowerCase()
  return moves.filter(
    (m) =>
      canon(m.command).includes(q) ||
      (m.name ?? '').toLowerCase().includes(words) ||
      canon(m.alias).includes(q),
  )
}

// ------------------------------------------------------------------ your main

export interface Fastest {
  frames: number
  command: string
  slug?: string
  caveat?: string
}

export interface Main {
  data: CharData
  fastest: Fastest
}

/** Universal fastest attack: a jab. Gaps tighter than this need something special. */
export const JAB = 10

/** Fastest standing, non-throw attack: Yoshimitsu's flash is i6, most are i10. */
/**
 * Attacks you can do straight out of blockstun from a standstill: at most one
 * direction, then buttons ("1", "df+1", "1+4"). Rules out dash inputs
 * (King's f,f,n,1+2 is i9 only at the end of a dash), stances and back-turned
 * moves (Nina's BT+1), and jumps (Xiaoyu's "While landing 4" is i8 from landing,
 * i39 in total).
 */
const FROM_NEUTRAL = /^(?:[udbf]{1,2}\+)?[1-4](?:\+[1-4])*(?:,|~|$)/

export function fastestAttack(data: CharData): Fastest {
  let best: Fastest = { frames: JAB, command: 'jab' }
  let found = false
  for (const m of data.moves) {
    if (m.parent || m.states?.length || m.startup_first == null) continue
    if (!FROM_NEUTRAL.test(m.command)) continue
    if (m.properties?.includes('throw')) continue
    if (!found || m.startup_first < best.frames) {
      best = { frames: m.startup_first, command: m.command, slug: m.slug, caveat: m.caveat }
      found = true
    }
  }
  return best
}

/**
 * If an interrupt is only possible because your main has something faster
 * than a jab (Yoshimitsu's flash), say which move, with its caveat.
 */
export function interruptNeeds(c: Counter, main: Main | null): Fastest | null {
  if (c.type !== 'interrupt' || !main || (c.max_startup ?? 0) >= JAB) return null
  return main.fastest
}

export function blockedCrouching(m: Move): boolean {
  const last = m.levels?.[m.levels.length - 1]
  return last === 'l' || last === 'sl' || !!m.block?.flags?.includes('crouching')
}

export interface PunishInfo {
  frames: number
  crouching: boolean
  /** the attacker recovers crouching, so high punishers whiff */
  midsOnly: boolean
  /** the attacker ends up lying down (King db+4): only punishers that hit grounded work */
  grounded: boolean
  /** why this move has its own rule (curated), e.g. her BT power crush */
  ruleNote?: string
  /** they may go into a stance that ducks highs (Kuma b+1 into HBS): the best
   *  mids for that case. Only set when the usual pick is a high. */
  ifStance?: { stance: string; picks: Punisher[] }
  best?: Punisher
  /** equally good picks: every fitting punisher at the best one's speed and
   *  launch status (best first). They differ by note: wallsplat side, heat… */
  picks: Punisher[]
  /** other punishers that also fit, best first */
  others: Punisher[]
  /** best fitting punisher per stance, e.g. "in NSS: uf+3" */
  conditional: Punisher[]
}

/**
 * Rank punishers that fit: a launcher beats a non-launcher, then the slowest
 * one wins (slower punishes are usually bigger), then the most damage.
 * Curated entries win exact ties over generated ones.
 */
export function rankPunishers(a: Punisher, b: Punisher): number {
  return (
    Number(!!b.launch) - Number(!!a.launch) ||
    (b.frames ?? 0) - (a.frames ?? 0) ||
    (b.damage ?? 0) - (a.damage ?? 0) ||
    Number(a.source === 'generated') - Number(b.source === 'generated')
  )
}

/** The move leaves its user crouching (Wavu recovery "r30 FC"): highs whiff. */
export function recoversCrouching(m: Move): boolean {
  return /(?:^|\s)h?FC\b/.test(m.recovery ?? '')
}

/** The move leaves its user lying on the ground (Wavu recovery "r34 FDFT"). */
export function recoversGrounded(m: Move): boolean {
  return /\b(?:FD|FU)F[TA]\b/.test(m.recovery ?? '')
}

function totalDamage(d?: string): number | undefined {
  const parts = (d ?? '').match(/\d+/g)
  return parts ? parts.reduce((a, b) => a + Number(b), 0) : undefined
}

/** Crouch cancel: after blocking a low you're crouching, and a standing move
 *  needs you to stand first. Up inputs (u, ub, uf), ws and FC moves don't. */
export const CROUCH_CANCEL = 2

/** They still have to get up after the block frames run out, so slower moves
 *  often land too. How long depends on the player: suggestions past the
 *  window say so. */
export const GETUP_SLACK = 8

/** Parries and their follow-ups (Yoshimitsu 1+2,P) need an incoming attack,
 *  so they're no use as a punish or on a grounded opponent. */
export function parryCheck(moves: Move[]): (m: Move) => boolean {
  const byId = new Map(moves.map((x) => [x.id, x]))
  return (x: Move) =>
    /(^|,)P($|[,.])/.test(x.command) ||
    (x.properties ?? []).includes('parry') ||
    (!!x.parent && (byId.get(x.parent)?.properties ?? []).includes('parry'))
}

/** Suggestions for when your ladder has nothing that hits grounded: your moves
 *  that connect on a grounded opponent. Only moves you can do from where you
 *  are (no stance), and only single hits or strings where every hit hits
 *  grounded, since the rest of a string usually whiffs on someone lying down. */
function groundedPunishers(main: Main, frames: number, crouching: boolean): Punisher[] {
  const parry = parryCheck(main.data.moves)
  return main.data.moves
    .flatMap((x): Punisher[] => {
      const levels = (x.hit_level ?? '').split(',').map((l) => l.trim())
      const states = x.states ?? []
      // after blocking a low you're crouching: ws and FC moves need no crouch cancel
      const ws = states.length > 0 && states.every((s) => ['ws', 'FC', 'hFC'].includes(s))
      if (
        !levels.length ||
        !levels.every((l) => /^[HMLS]/.test(l)) ||
        !(states.length === 0 || (crouching && ws)) ||
        x.startup_first == null ||
        (x.properties ?? []).some((p) => ['throw', 'rage_art', 'heat_smash', 'unblockable'].includes(p)) ||
        /[:#(]|,n,|~/.test(x.command) ||
        parry(x)
      )
        return []
      const cc = crouching && !ws && !/^u/i.test(x.command)
      // direction taps before the button: f,f,F+3 spends 2 frames on f,f
      const taps = x.command.split(',').slice(0, -1).filter((t) => /^[fbdu]{1,2}$/i.test(t)).length
      const eff = x.startup_first + taps + (cc ? CROUCH_CANCEL : 0)
      if (eff > frames + GETUP_SLACK) return []
      const notes = [eff > frames ? 'lands if they get up slowly' : null]
      return [
        {
          move: x.command,
          slug: x.slug,
          frames: eff,
          startup: cc || taps ? x.startup_first : undefined,
          added: [taps ? 'input' : null, cc ? 'crouch cancel' : null].filter(Boolean).join(' + ') || undefined,
          damage: totalDamage(x.damage),
          note: notes.filter(Boolean).join('; ') || undefined,
          found: true,
          source: 'suggested',
          grounded: true,
        },
      ]
    })
    .sort((a, b) => (b.damage ?? 0) - (a.damage ?? 0) || (a.frames ?? 0) - (b.frames ?? 0))
    .slice(0, 4)
}

/** The best of a ranked list plus its ties: equal picks, though generated ones
 *  aren't worth listing side by side. */
function topPicks(fits: Punisher[]): Punisher[] {
  const best = fits[0]
  return fits.filter(
    (p) =>
      p === best ||
      (p.source !== 'generated' && p.source !== 'suggested' && p.frames === best.frames && !!p.launch === !!best.launch),
  )
}

/** Your punish for a move, picked from your main's ladder. */
export function punishFor(m: Move, main: Main | null): PunishInfo | null {
  const rule = m.punish_rule
  const max = m.block?.max
  if (!rule && (max == null || max > -10)) return null
  // guaranteed: the least minus end of the range; a curated rule can narrow it
  const frames = rule?.frames ?? -(max ?? 0)
  const crouching = blockedCrouching(m)
  const midsOnly = recoversCrouching(m) || !!rule?.mids_only
  const grounded = recoversGrounded(m)
  const ruleNote = rule?.note
  if (!main) return { frames, crouching, midsOnly, grounded, ruleNote, picks: [], others: [], conditional: [] }
  const inTime = (p: Punisher) => p.frames != null && p.frames <= frames && !(grounded && !p.grounded)
  const ladder = main.data.punishes[crouching ? 'crouching' : 'standing'].filter(inTime).sort(rankPunishers)
  // mids from your ladder, else the best one in the movelist (generated)
  const mids = ladder.filter((p) => !p.high)
  if (!mids.some((p) => !p.when))
    mids.push(...main.data.punishes[crouching ? 'crouching_mids' : 'standing_mids'].filter(inTime).sort(rankPunishers).slice(0, 1))
  let all = midsOnly ? mids : ladder
  if (grounded && !all.some((p) => !p.when)) all = groundedPunishers(main, frames, crouching)
  const fits = all.filter((p) => !p.when)
  const conditional: Punisher[] = []
  for (const p of all) if (p.when && !conditional.some((c) => c.when === p.when)) conditional.push(p)
  const best = fits[0]
  let picks = topPicks(fits)
  const ifStance =
    rule?.if_stance && picks.some((p) => p.high)
      ? { stance: rule.if_stance, picks: topPicks(mids.filter((p) => !p.when)) }
      : undefined
  // a mid that ties with a high is already shown for the stance case
  if (ifStance) picks = picks.filter((p) => !ifStance.picks.includes(p))
  const others = fits.filter((p) => !picks.includes(p) && !ifStance?.picks.includes(p)).slice(0, best?.source === 'suggested' ? 3 : 2)
  return { frames, crouching, midsOnly, grounded, ruleNote, ifStance, best, picks, others, conditional }
}

export function punisherDetails(p: Punisher): string {
  const extra = p.added ?? 'input'
  const speed = p.startup != null && p.startup !== p.frames ? `i${p.frames}: i${p.startup} + ${extra}` : `i${p.frames}`
  return [speed, p.launch ? 'launch' : p.mini ? 'mini combo' : null, p.damage ? `${p.damage} dmg` : null].filter(Boolean).join(', ')
}

export function interruptThreshold(main: Main | null): number {
  return main ? Math.min(main.fastest.frames, JAB) : JAB
}

export function usableCounters(m: Move, main: Main | null): Counter[] {
  const t = interruptThreshold(main)
  return (m.counters ?? []).filter(
    (c) =>
      c.type === 'duck' ||
      c.type === 'step' ||
      (c.type === 'interrupt' && (c.max_startup ?? 0) >= t),
  )
}

/** Counters about the move's own last hit, so each follow-up appears once in lists. */
export function lastHitCounters(m: Move, main: Main | null): Counter[] {
  const n = m.levels?.length ?? 0
  // curated counters are on the hit that matters (step Heihachi's uf3 and the 4 never comes)
  return usableCounters(m, main).filter((c) => c.hit === n || c.curated)
}

/** Rule of thumb: faster than i22 you have to predict it, i22~25 is borderline
 *  (Jin d2 is i22 and trainable), slower than i25 you can react.
 *  Same as reaction() in build_web_data.py. */
export const REACTION = { predict: 22, react: 25 }

export function reactability(startup: number | undefined): 'reaction' | 'prediction' | 'borderline' | undefined {
  if (startup == null) return undefined
  return startup < REACTION.predict ? 'prediction' : startup <= REACTION.react ? 'borderline' : 'reaction'
}

/** A throw: its first hit is a grab. Wavu's "block" frames for these are
 *  the frames after the throw is broken. */
export function isThrow(m: Move): boolean {
  return /^t/i.test((m.hit_level ?? '').split(/[,\s/]/)[0].trim())
}

/** "1 or 2" -> "Break with 1 or 2"; unbreakable throws say so. */
export function throwBreakText(m: Move): string | undefined {
  if (!m.throw_break) return undefined
  return m.throw_break === 'unbreakable' ? "Can't be broken" : `Break with ${m.throw_break}`
}

/** For a move that starts with a low: can you block it on reaction? */
export function lowReaction(m: Move): string | undefined {
  const first = (m.levels?.[0] ?? '').toLowerCase()
  if (first !== 'l') return undefined
  const r = reactability(m.startup_first)
  if (!r) return undefined
  const i = `i${m.startup_first}`
  if (r === 'prediction') return `Low at ${i}: too fast to block on reaction, you have to predict it`
  if (r === 'borderline') return `Low at ${i}: borderline, reactable with practice if you know the animation`
  return `Low at ${i}: slow enough to block on reaction`
}

export function describeCounter(c: Counter): string {
  const hit = c.hit ? ` hit ${c.hit}` : ''
  switch (c.type) {
    case 'duck':
      return `Duck${hit}${c.note ? ` (${c.note})` : ''}`
    case 'step': {
      const dir = c.direction === 'either' ? 'either way' : c.direction
      // a single hit (or the first) has no "before hit N": you step the move itself
      const before = c.hit && (c.after_hit || c.hit > 1) ? ` before${hit}` : ''
      const timing = c.timing === 'borderline' ? ' (borderline to react to)' : c.timing ? ` on ${c.timing}` : ''
      return `Step ${dir}${before}${timing}${c.note ? ` (${c.note})` : ''}`
    }
    case 'interrupt':
      return `Interrupt before${hit} (i${c.max_startup} or faster)`
    case 'jails':
      return `Hit ${c.hit} jails${c.attacks_only ? ' attack inputs only' : ''}`
    default:
      return c.type
  }
}

/** Wavu notation to words: 'B' -> 'hold b', 'u_d' stays, '1+2' stays. */
export function inputWords(input: string): string {
  return input.replace(/\b([UDFB]{1,2}|N)\b/g, (d) => (d === 'N' ? 'neutral' : `hold ${d.toLowerCase()}`))
}

const GENERIC_STANCE_NAMES: Record<string, string> = {
  BT: 'back turned',
  FC: 'full crouch',
  hFC: 'half crouch',
  SS: 'sidestep',
}

export function stanceName(code: string, names: Record<string, string> | undefined): string {
  return names?.[code] ?? GENERIC_STANCE_NAMES[code] ?? code
}

/** "KIN (1+2)", "NSS (automatic on hit or block)" */
export function describeStanceOption(o: StanceOption, names?: Record<string, string>): string {
  const how = o.input ? inputWords(o.input) : 'automatic'
  const when = o.on ? ` on ${o.on}` : ''
  const name = stanceName(o.stance, names)
  return `${name === o.stance ? o.stance : `${name} (${o.stance})`}: ${how}${when}`
}

export function ordinal(n: number): string {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`
}

// ------------------------------------------------------------ matchup answers

export interface AnswerPart {
  /** separator before this alternative: '', ' ― ' or ' or ' */
  sep: string
  /** text before the move, e.g. "(dash) " */
  pre: string
  /** the move as written, linked when it's found in the main's movelist */
  text: string
  move?: Move
  /** qualifier after the move, e.g. " float", " (except max range)" */
  rest: string
}

/** Split "b+4 (except max range) ― FC df+4,1 float" into alternatives and
 *  find each one's move in your main's list, so it can be linked. */
export function answerParts(answer: string, moves: Move[]): AnswerPart[] {
  const out: AnswerPart[] = []
  const pieces = answer.split(/(\s+―\s+|\s+or\s+)/)
  for (let i = 0; i < pieces.length; i += 2) {
    const sep = i ? (pieces[i - 1].includes('―') ? ' ― ' : ' or ') : ''
    const alt = pieces[i]
    const lead = /^(\([^)]*\)\s*)?(.*)$/.exec(alt)!
    const pre = lead[1] ?? ''
    const body = lead[2]
    // optional stance word ("FC df+4,1"), then the input itself
    const cmd = /^((?:[A-Z]{2,4}\s+)?[A-Za-z0-9+,~:*().]+?)(?=$|\s|\s*\()/.exec(body)
    let move: Move | undefined
    let text = body
    let rest = ''
    if (cmd) {
      text = cmd[1]
      rest = body.slice(text.length)
      const tries = [text, text.replace(/\s+/, '.'), text.replace(/~[A-Za-z]+$/, ''), text.replace(/^[A-Z]{2,4}\s+/, '')]
      for (const t of tries) {
        const found = findMove(moves, t).move
        if (found) {
          move = found
          break
        }
      }
    }
    out.push({ sep, pre, text, move, rest })
  }
  return out
}

// ------------------------------------------------------- moves that hit grounded

/** Each hit of a move, with whether it connects on a grounded opponent
 *  (Wavu writes those hit levels in caps: "h,L"). */
export function groundedHits(m: Move): { level: string; grounded: boolean }[] {
  return (m.hit_level ?? '')
    .split(',')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => ({ level: l.toUpperCase(), grounded: /^[HMLS]/.test(l) }))
}

/** Your attacks that can hit a grounded opponent: ones whose first hit does
 *  come first (they work as a punish or on a knockdown), then by speed. */
export function groundedMoves(moves: Move[]): Move[] {
  const isThrow = (m: Move) => /^t/i.test(m.hit_level ?? '') || (m.properties ?? []).includes('throw')
  const parry = parryCheck(moves)
  return moves
    .filter((m) => !isThrow(m) && !parry(m) && groundedHits(m).some((h) => h.grounded))
    .sort(
      (a, b) =>
        Number(!groundedHits(a)[0]?.grounded) - Number(!groundedHits(b)[0]?.grounded) ||
        (a.startup_first ?? 999) - (b.startup_first ?? 999),
    )
}
