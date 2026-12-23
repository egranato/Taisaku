import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { loadChar, loadIndex, type CharData, type Index } from './data'
import { fastestAttack, type Main } from './logic'
import { useStore } from './store'

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  // Results are tagged with the deps they were loaded for: while new deps load,
  // the previous data stays visible and loading is true.
  const key = JSON.stringify(deps)
  const [state, setState] = useState<{ key?: string; data?: T; error?: string }>({})
  useEffect(() => {
    let live = true
    fn().then(
      (data) => live && setState({ key, data }),
      (e) => live && setState({ key, error: String(e.message ?? e) }),
    )
    return () => {
      live = false
    }
    // fn is recreated every render; key covers its inputs
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const fresh = state.key === key
  return { data: state.data, error: fresh ? state.error : undefined, loading: !fresh }
}

export const useIndex = () => useAsync<Index>(loadIndex, [])
export const useChar = (slug: string | undefined) =>
  useAsync<CharData>(() => (slug ? loadChar(slug) : Promise.reject(new Error('No character'))), [slug])

/**
 * The main whose context is shown. A link can carry ?as=<slug> to show a
 * specific main's view without changing the visitor's saved main.
 */
export function useMain(): { main: Main | null; slug: string | null; fromLink: boolean } {
  const [params] = useSearchParams()
  const saved = useStore().main
  const linked = params.get('as')
  const slug = linked || saved
  const { data } = useAsync<CharData | null>(() => (slug ? loadChar(slug) : Promise.resolve(null)), [slug])
  const main = data && data.slug === slug ? { data, fastest: fastestAttack(data) } : null
  return { main, slug, fromLink: !!linked && linked !== saved }
}
