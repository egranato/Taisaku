import { useEffect } from 'react'
import type { Move } from './data'

/** Site name: also hard-coded in index.html and scripts/prerender.mjs; rename all three together. */
export const SITE_NAME = 'Taisaku'

/** Where people send their notes file (Settings → Send your notes). Empty hides the email link. */
export const CONTACT_EMAIL = 'notes@duskbird.com'
/** The public repo, for "or make a pull request". Empty: the link is hidden. */
export const REPO_URL = 'https://github.com/egranato/Taisaku'

/** The site's address, for canonical links. VITE_SITE_URL at build time overrides it (e.g. after a domain move). */
export const SITE_URL = ((import.meta.env.VITE_SITE_URL as string | undefined) || 'https://taisaku.duskbird.com').replace(/\/$/, '')

export const HOME_TITLE = `Tekken 8 Frame Data, Punishes & What to Lab | ${SITE_NAME}`
export const HOME_DESCRIPTION =
  'Tekken 8 frame data for every character: startup, block and hit advantage, punishers, ' +
  'duckable and steppable strings, throw breaks, and what to lab. Pick your main and every move shows your punish.'

export function characterTitle(name: string): string {
  return `${name} Frame Data & Punishes – Tekken 8 | ${SITE_NAME}`
}

export function characterDescription(name: string, moves: number): string {
  return (
    `${name} frame data for Tekken 8: all ${moves} moves with startup, block and hit advantage, ` +
    `how to punish, duck or sidestep ${name}'s strings, throw breaks and ${name}'s punishers.`
  )
}

export function moveTitle(name: string, m: Move): string {
  return `${name} ${m.command}${m.name ? ` (${m.name})` : ''} Frame Data – Tekken 8 | ${SITE_NAME}`
}

export function moveDescription(name: string, m: Move): string {
  const facts = [
    m.hit_level ? `hits ${m.hit_level.toUpperCase()}` : null,
    m.startup ? `${m.startup} startup` : null,
    m.block?.text ? `${m.block.text} on block` : null,
    m.hit?.text ? `${m.hit.text} on hit` : null,
    m.damage ? `${m.damage} damage` : null,
  ].filter(Boolean)
  const punish = m.block?.max != null && m.block.max <= -10 ? ` Punishable at ${m.block.max}.` : ''
  return `${name} ${m.command}${m.name ? ` (${m.name})` : ''} in Tekken 8: ${facts.join(', ')}.${punish} How to punish, duck or step it, for your main.`
}

function setMeta(attr: 'name' | 'property', key: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = value
}

/** Title, description, social tags and canonical link for the current page. */
export function usePageMeta(title: string | undefined, description?: string) {
  useEffect(() => {
    if (!title) return
    document.title = title
    setMeta('property', 'og:title', title)
    setMeta('name', 'twitter:title', title)
    if (description) {
      setMeta('name', 'description', description)
      setMeta('property', 'og:description', description)
      setMeta('name', 'twitter:description', description)
    }
    if (SITE_URL) {
      const url = SITE_URL + window.location.pathname // no query: filtered views share one canonical page
      let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
      if (!link) {
        link = document.createElement('link')
        link.rel = 'canonical'
        document.head.appendChild(link)
      }
      link.href = url
      setMeta('property', 'og:url', url)
    }
  }, [title, description])
}
