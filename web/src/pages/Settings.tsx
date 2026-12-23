import { Download, MousePointerClick, PenLine, Save, Send, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useIndex } from '../hooks'
import { exportData, exportShare, importData, shareCount, useStore } from '../store'
import { CONTACT_EMAIL, REPO_URL, SITE_NAME, usePageMeta } from '../seo'

/** Applay's published sheet: credited and linked, never redistributed. */
const APPLAY_SHEET =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTsgbCJNSTKajMNlJvQleJOl0eTiEcV-PbeU0obDg1lsSqmz0lTtcD2k6NzfTPt7Db9Ua2dz1o_34Sv/pubhtml'

export default function Settings() {
  usePageMeta(`Settings | ${SITE_NAME}`)
  const { data: index } = useIndex()
  const notes = useStore().notes
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const download = () => {
    const blob = new Blob([exportData()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `taisaku-notes-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  // the corner button links to /settings#send
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [hash])

  const [from, setFrom] = useState('')
  const shareable = shareCount()
  const sendNotes = () => {
    const label = (moveId: string) => {
      const c = index?.characters.find((x) => moveId.startsWith(`${x.character}-`))
      return c ? { char: c.slug, command: moveId.slice(c.character.length + 1).replace(/\u200b/g, '') } : {}
    }
    const blob = new Blob([exportShare(label, from.trim())], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `notes-to-share-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <main className="page settings">
      <h1>Settings</h1>

      <section>
        <h2>Your notes</h2>
        <p>
          {Object.keys(notes).length} notes, saved only in this browser. Clearing site data deletes them, so keep a backup.
        </p>
        <button onClick={download}>
          <Download size={15} aria-hidden="true" /> Download backup
        </button>{' '}
        <button onClick={() => file.current?.click()}>
          <Upload size={15} aria-hidden="true" /> Restore from backup
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            try {
              setMsg(`Imported ${importData(await f.text())} notes.`)
            } catch (err) {
              setMsg(`Couldn't import: ${(err as Error).message}`)
            }
            e.target.value = ''
          }}
        />
        {msg && <p>{msg}</p>}
      </section>

      <section id="send">
        <h2>Send your notes</h2>
        <p>
          Know which way to step something, which hit to duck, a throw break or a better punish? Send it in: everything
          that checks out goes on the site for everyone.
        </p>
        <ol className="steps">
          <li>
            <MousePointerClick size={18} aria-hidden="true" />
            <div>
              <strong>Open the move.</strong> Click its input in any move list, or search for it under "Search and
              filters" on the character's page.
            </div>
          </li>
          <li>
            <PenLine size={18} aria-hidden="true" />
            <div>
              <strong>Fill in what you know.</strong> Under "Your notes" there are quick answers: which way to step and
              whether you can do it on reaction, which hit to duck, and the break for throws. To add your punish for the
              move, pick your main at the top first and use the "Only when playing …" box.
            </div>
          </li>
          <li>
            <Save size={18} aria-hidden="true" />
            <div>
              <strong>Add anything else in the text box.</strong> Notes save in this browser as you type, so do as many
              moves as you like.
            </div>
          </li>
          <li>
            <Send size={18} aria-hidden="true" />
            <div>
              <strong>Download the file below</strong>
              {CONTACT_EMAIL ? <> and email it to {CONTACT_EMAIL}.</> : ' and send it in.'}
            </div>
          </li>
        </ol>
        {REPO_URL && (
          <p className="muted">
            Comfortable with GitHub? You can also{' '}
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              make a pull request against the repo
            </a>
            : the curated data is plain JSON in <code>data/curated/</code>, and the README explains each file.
          </p>
        )}
        <p className="muted">
          The file has your written notes and answers ({shareable} so far), labeled by move. Lab statuses and your
          main stay private.
        </p>
        <p className="muted">
          Want credit? Add your name or handle below and I'll credit you for anything you send that goes on the site.
          Leave it empty to stay anonymous.
        </p>
        <label>
          Your name or handle (optional){' '}
          <input type="text" value={from} onChange={(e) => setFrom(e.target.value)} size={20} />
        </label>{' '}
        <button className="btn-primary" onClick={sendNotes} disabled={!shareable}>
          <Send size={16} aria-hidden="true" />
          Download notes to send
        </button>
        {CONTACT_EMAIL && (
          <p>
            Then email the file to{' '}
            <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`${SITE_NAME} notes`)}`}>{CONTACT_EMAIL}</a>.
          </p>
        )}
      </section>

      <section>
        <h2>About the data</h2>
        <p>
          Frame data comes from <a href="https://wavu.wiki">Wavu Wiki</a> (CC0), snapshot {index?.snapshot}. Counters
          like "duck hit 2" are read from Wavu's notes for each hit. Many punish ladders and answers to specific moves
          started from{' '}
          <a href={APPLAY_SHEET} target="_blank" rel="noreferrer">
            Applay's Tekken 8 character sheet
          </a>
          , used here with credit; go there for the original.
        </p>
        <p>
          Everything else is added by hand: which way to step a move and whether you can do it on reaction, which
          punish actually works in a match when the frames say otherwise, tips, corrections to the ladders, and answers
          to specific moves. I check it in game or it's sent in by players (see "Send your notes" above) and checked
          before it goes up. Labels on the site tell you which is which: "Applay" for answers from that sheet,
          "generated, unchecked" and "suggested" for picks made from frame data that nobody has confirmed yet.
        </p>
      </section>
    </main>
  )
}
