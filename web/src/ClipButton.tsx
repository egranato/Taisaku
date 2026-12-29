import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Play } from 'lucide-react'
import { clipUrl, type Move } from './data'

const WIDTH = 440
const EDGE = 12

/** Closes whichever clip is open, so there's only ever one. */
let closeOpen: (() => void) | null = null

/** Popup spot: beside the button if there's room, else under or over it. */
function place(r: DOMRect) {
  const width = Math.min(WIDTH, window.innerWidth - EDGE * 2)
  const height = (width * 9) / 16 + 40 // video + caption
  const beside = r.right + 10 + width <= window.innerWidth - EDGE
  const below = r.bottom + 8 + height <= window.innerHeight - EDGE
  const top = beside ? r.top + r.height / 2 - height / 2 : below ? r.bottom + 8 : r.top - 8 - height
  const left = beside ? r.right + 10 : r.left
  return {
    width,
    left: Math.max(EDGE, Math.min(left, window.innerWidth - EDGE - width)),
    top: Math.max(EDGE, Math.min(top, window.innerHeight - EDGE - height)),
  }
}

/** Plays the move in a popup: hover to peek, click or tap to keep it open.
 *  Nothing is downloaded until then. */
export function ClipButton({ m, label }: { m: Move; label?: string }) {
  const button = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const [spot, setSpot] = useState<ReturnType<typeof place> | null>(null)
  const [pinned, setPinned] = useState(false)
  const [failed, setFailed] = useState(false)
  const open = spot !== null

  const close = useCallback(() => {
    window.clearTimeout(timer.current)
    setSpot(null)
    setPinned(false)
  }, [])

  const show = () => {
    if (!button.current) return
    if (closeOpen !== close) closeOpen?.()
    closeOpen = close
    setFailed(false)
    setSpot(place(button.current.getBoundingClientRect()))
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!button.current?.contains(t) && !popup.current?.contains(t)) close()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('scroll', close, { passive: true })
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('scroll', close)
      window.removeEventListener('resize', close)
    }
  }, [open, close])

  useEffect(
    () => () => {
      window.clearTimeout(timer.current)
      if (closeOpen === close) closeOpen = null
    },
    [close],
  )

  if (!m.clip) return null
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`clip-button${label ? ' has-label' : ''}`}
        aria-label={label ? undefined : `Watch ${m.command}`}
        aria-expanded={open}
        onPointerEnter={(e) => {
          // a short wait, so moving the mouse down the list doesn't load every clip
          if (e.pointerType === 'mouse' && !open) timer.current = window.setTimeout(show, 150)
        }}
        onPointerLeave={() => {
          window.clearTimeout(timer.current)
          if (!pinned) close()
        }}
        onClick={() => {
          window.clearTimeout(timer.current)
          if (pinned) return close()
          if (!open) show()
          setPinned(true)
        }}
      >
        <Play size={label ? 15 : 12} fill="currentColor" aria-hidden="true" />
        {label}
      </button>
      {spot &&
        createPortal(
          <div ref={popup} className={`clip-popup${pinned ? ' pinned' : ''}`} style={spot}>
            {failed ? (
              <p className="clip-failed">This clip didn't load.</p>
            ) : (
              <video src={clipUrl(m.clip.src)} autoPlay muted loop playsInline onError={() => setFailed(true)} />
            )}
            <div className="clip-caption">
              <span>
                <span className="input">{m.command}</span>
                {m.clip.of && (
                  <span className="muted">
                    {' '}
                    shown in <span className="input">{m.clip.of}</span>
                  </span>
                )}
              </span>
              <a href="https://wavu.wiki" target="_blank" rel="noreferrer">Wavu Wiki</a>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
