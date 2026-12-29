// Static data built by scripts/build_web_data.py into public/data/.

export interface Adv {
  text: string
  min?: number
  max?: number
  flags?: string[]
  stance?: string
  after?: number
}

export interface Counter {
  type: 'duck' | 'step' | 'interrupt' | 'jails' | 'punish' | string
  hit?: number
  after_hit?: number
  direction?: 'left' | 'right' | 'either'
  max_startup?: number
  usable?: boolean
  on_block?: number
  launch?: boolean
  attacks_only?: boolean
  evidence?: string
  /** sidesteps: whether you can react to it or have to guess it's coming */
  timing?: 'reaction' | 'prediction' | 'borderline'
  note?: string
  /** from data/curated/notes.json rather than Wavu */
  curated?: boolean
}

export interface StanceOption {
  stance: string
  /** Wavu notation: uppercase direction = hold (B = hold back) */
  input?: string
  automatic?: boolean
  /** "hit", "block", "hit or block", "ch"… */
  on?: string
  recovery?: number
  block?: string
  hit?: string
  /** the Wavu note it was read from */
  text?: string
  curated?: boolean
}

export interface Move {
  id: string
  slug: string
  command: string
  name?: string
  parent?: string
  alias?: string
  states?: string[]
  hit_level?: string
  levels?: (string | null)[]
  damage?: string
  startup?: string
  startup_first?: number
  block?: Adv
  block_class?: 'plus' | 'neutral' | 'safe' | 'unsafe'
  hit?: Adv
  counter_hit?: Adv
  recovery?: string
  crush?: { type: string; from?: number; to?: number }[]
  properties?: string[]
  transitions?: string[]
  stance_options?: StanceOption[]
  /** short video; of = the longer string it was taken from, when the move has none of its own */
  clip?: { src: string; of?: string }
  throw_break?: string
  counters?: Counter[]
  notes?: string[]
  video?: string
  reach?: string
  /** Curated warning, e.g. "tiny hitbox: can whiff" */
  caveat?: string
  /** Applay's answer to this move, per main (slug -> "b+4 (except max range)") */
  matchup?: {
    id: string
    hit?: number
    answers: Record<string, string>
    /** mains whose usual ladder punish doesn't work here (the answer says why) */
    no_ladder?: string[]
  }
  /** curated general advice, e.g. a mix-up with no clean answer */
  tip?: string
  /** curated punish rule for this move, e.g. "only an i12 mid, or her BT power crush wins" */
  punish_rule?: PunishRule
}

export interface PunishRule {
  /** fastest window that's actually safe to use, e.g. 12 even though the move is -13 */
  frames?: number
  /** high punishers lose (crouching recovery, stance that ducks highs, power crush…) */
  mids_only?: boolean
  /** they can choose to go into this stance, which ducks highs: show a mid for
   *  that case, then the usual punish */
  if_stance?: string
  note?: string
}

export interface Punisher {
  move: string
  slug?: string
  frames?: number
  note?: string
  launch?: boolean
  /** launches, but only into a mini combo (instant screw/tornado): ranks as a non-launcher */
  mini?: boolean
  /** total damage of the punisher itself (not the combo after a launch) */
  damage?: number
  /** Wavu startup, when frames includes extra input time (f,f,F+2: i13 + 2) */
  startup?: number
  /** what the extra frames are for, when not just input: "crouch cancel" */
  added?: string
  /** only applies in this stance/state, e.g. "NSS"; shown next to the main pick */
  when?: string
  /** first hit is high: whiffs on an opponent who recovers crouching */
  high?: boolean
  /** first hit connects on a grounded opponent (Wavu's uppercase hit level) */
  grounded?: boolean
  found: boolean
  /** curated = checked by you; applay = from Applay's sheet; generated = picked from frame data, unchecked;
   *  suggested = a best guess for an odd situation (opponent on the ground), worth trying */
  source: 'curated' | 'applay' | 'generated' | 'suggested'
}

/** A stance code explained: what it's called and how to get into it */
export interface StanceInfo {
  code: string
  name?: string
  /** install = a power-up you gain, not a position; throw = a position in a throw chain */
  kind?: 'install' | 'throw'
  note?: string
  /** direct inputs (data/curated/stances.json) */
  entry: { input: string; slug?: string; note?: string }[]
  /** other moves that go there; no input = automatic. text = Wavu's note when it isn't a plain input */
  via: { command: string; slug: string; input?: string; on?: string; text?: string }[]
  /** how many moves are done from it */
  moves: number
}

export interface CharData {
  character: string
  slug: string
  stances: string[]
  /** code -> name from Wavu, e.g. KIN -> Kincho */
  stance_names: Record<string, string>
  stance_guide: StanceInfo[]
  snapshot: string
  punishes: {
    standing: Punisher[]
    crouching: Punisher[]
    /** generated ladders without highs, for when the main ladder has no mid that fits */
    standing_mids: Punisher[]
    crouching_mids: Punisher[]
  }
  /** this character's answers to specific opponent moves (Applay's matchup table) */
  matchups: MatchupAnswer[]
  moves: Move[]
}

export interface MatchupAnswer {
  id: string
  /** opponent's character slug; missing for generic moves like the running slide */
  char?: string
  move: string
  slug?: string
  title?: string
  hit?: number
  text: string
}

export interface CharSummary {
  character: string
  slug: string
  moves: number
  stances: string[]
  portrait?: string
}

export interface Index {
  snapshot: string
  synced_at: string
  characters: CharSummary[]
}

let indexPromise: Promise<Index> | null = null
const charCache = new Map<string, Promise<CharData>>()

export function loadIndex(): Promise<Index> {
  indexPromise ??= fetch('/data/index.json').then((r) => {
    if (!r.ok) throw new Error('Could not load the character list')
    return r.json()
  })
  return indexPromise
}

export function loadChar(slug: string): Promise<CharData> {
  let p = charCache.get(slug)
  if (!p) {
    p = fetch(`/data/chars/${slug}.json`).then((r) => {
      if (!r.ok) throw new Error(`No character "${slug}"`)
      return r.json()
    })
    p.catch(() => charCache.delete(slug))
    charCache.set(slug, p)
  }
  return p
}

/** Where the clips are served from. Paths match Wavu's, so a copy can be hosted by changing this. */
const CLIP_BASE = import.meta.env.VITE_CLIP_BASE ?? 'https://wavu.wiki/w/images/'

export const clipUrl = (src: string) => CLIP_BASE + src

export function portraitUrl(c: CharSummary | undefined): string | undefined {
  return c?.portrait ? `/portraits/${c.portrait}` : undefined
}

export function videoUrl(m: Move): string | undefined {
  return m.video ? `https://wavu.wiki/t/${encodeURIComponent(m.video.replace(/ /g, '_'))}` : undefined
}
