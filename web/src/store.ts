// Personal data, kept only in this browser (localStorage).
import { useSyncExternalStore } from 'react'

export type Status = 'to_lab' | 'practicing' | 'solved'
export const STATUSES: { value: Status; label: string }[] = [
  { value: 'to_lab', label: 'To lab' },
  { value: 'practicing', label: 'Practicing' },
  { value: 'solved', label: 'Solved' },
]

/** Structured answers someone can send in for review (scripts/review_notes.py). */
export interface Answers {
  step?: { dir: 'left' | 'right' | 'either'; on?: 'reaction' | 'prediction'; hit?: number }
  duck?: { hit: number }
  /** for a throw: 1, 2, 1+2, 1 or 2, unbreakable */
  break?: string
  /** your punish for it, as the main this note is for */
  punish?: string
}

export interface PersonalNote {
  status?: Status
  note?: string
  answers?: Answers
  counters?: { type: string; hit?: number; detail?: string }[]
  updated?: string
}

export const hasAnswers = (a?: Answers) => !!a && Object.values(a).some((v) => v != null && v !== '')

/** Notes are keyed "<moveId>|<main slug>" or "<moveId>|*" for notes that apply to every main. */
export type NoteKey = `${string}|${string}`
export const noteKey = (moveId: string, main?: string | null): NoteKey => `${moveId}|${main || '*'}`

interface State {
  main: string | null
  notes: Record<string, PersonalNote>
}

const KEY = 'tk.v1'
let state: State = read()
const listeners = new Set<() => void>()

function read(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw)
      return { main: s.main ?? null, notes: s.notes ?? {} }
    }
  } catch {
    /* corrupted storage: start fresh */
  }
  return { main: null, notes: {} }
}

function write(next: State) {
  state = next
  localStorage.setItem(KEY, JSON.stringify(state))
  listeners.forEach((l) => l())
}

window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    state = read()
    listeners.forEach((l) => l())
  }
})

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useStore(): State {
  return useSyncExternalStore(subscribe, () => state)
}

export function setMain(main: string | null) {
  write({ ...state, main })
}

export function saveNote(key: NoteKey, patch: Partial<PersonalNote>) {
  const cur = state.notes[key] ?? {}
  const next: PersonalNote = { ...cur, ...patch, updated: new Date().toISOString().slice(0, 10) }
  const notes = { ...state.notes }
  if (!next.status && !next.note?.trim() && !next.counters?.length && !hasAnswers(next.answers)) delete notes[key]
  else notes[key] = next
  write({ ...state, notes })
}

/** Notes visible for a move: the every-main note, plus the selected main's. */
export function notesFor(notes: Record<string, PersonalNote>, moveId: string, main: string | null) {
  const out: { key: NoteKey; main: string | null; note: PersonalNote }[] = []
  const all = notes[noteKey(moveId)]
  if (all) out.push({ key: noteKey(moveId), main: null, note: all })
  if (main && notes[noteKey(moveId, main)]) {
    out.push({ key: noteKey(moveId, main), main, note: notes[noteKey(moveId, main)] })
  }
  return out
}

export function exportData(): string {
  return JSON.stringify({ app: 'tk', version: 1, ...state }, null, 1)
}

/** Notes worth sending in: written notes and answers, without status-only marks.
 *  Each is labeled with its character and move so the file reads on its own. */
export function exportShare(label: (moveId: string) => { char?: string; command?: string }, from?: string): string {
  const notes = Object.entries(state.notes)
    .filter(([, n]) => n.note?.trim() || hasAnswers(n.answers))
    .map(([key, n]) => {
      const [moveId, main] = key.split('|')
      return { moveId, ...label(moveId), as: main === '*' ? null : main, note: n.note?.trim() || undefined, answers: n.answers, updated: n.updated }
    })
  return JSON.stringify({ app: 'tk-share', version: 1, from: from || undefined, created: new Date().toISOString().slice(0, 10), notes }, null, 1)
}

export function shareCount(): number {
  return Object.values(state.notes).filter((n) => n.note?.trim() || hasAnswers(n.answers)).length
}

/** Merge a backup into the current data. Returns how many notes were imported. */
export function importData(text: string): number {
  const data = JSON.parse(text)
  if (data.app !== 'tk' || typeof data.notes !== 'object') throw new Error('Not a backup from this site')
  write({ main: state.main ?? data.main ?? null, notes: { ...state.notes, ...data.notes } })
  return Object.keys(data.notes).length
}
