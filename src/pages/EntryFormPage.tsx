import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import ScanButton from '../components/ScanButton'
import { addEntry, deleteEntry, getEntry, updateEntry, type EntryType } from '../db'

// One form for adding and editing a quote or note.
export default function EntryFormPage() {
  const { id: bookId = '', entryId } = useParams()
  const isEdit = Boolean(entryId)
  const navigate = useNavigate()

  const [type, setType] = useState<EntryType>('quote')
  const [text, setText] = useState('')
  const [page, setPage] = useState('')
  const [chapter, setChapter] = useState('')
  const [loaded, setLoaded] = useState(!isEdit)

  useEffect(() => {
    if (!entryId) return
    getEntry(entryId).then((entry) => {
      if (entry) {
        setType(entry.type)
        setText(entry.text)
        setPage(entry.page ?? '')
        setChapter(entry.chapter ?? '')
      }
      setLoaded(true)
    })
  }, [entryId])

  const backTo = `/books/${bookId}`

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    const input = { type, text, page, chapter }
    if (entryId) await updateEntry(entryId, input)
    else await addEntry(bookId, input)
    navigate(backTo, { replace: true })
  }

  async function handleDelete() {
    if (!entryId) return
    const what = type === 'quote' ? 'quote' : 'note'
    if (!window.confirm(`Delete this ${what}? This can't be undone.`)) return
    await deleteEntry(entryId)
    navigate(backTo, { replace: true })
  }

  if (!loaded) return null

  return (
    <main className="page">
      <nav className="top-nav">
        <Link to={backTo}>Cancel</Link>
      </nav>

      <form onSubmit={handleSubmit} className="form">
        <div className="segmented" role="group" aria-label="Type">
          {(['quote', 'note'] as const).map((t) => (
            <button
              key={t}
              type="button"
              className={type === t ? 'active' : ''}
              aria-pressed={type === t}
              onClick={() => setType(t)}
            >
              {t === 'quote' ? 'Quote' : 'My note'}
            </button>
          ))}
        </div>

        {type === 'quote' && !isEdit && (
          <div className="scan-offer">
            <ScanButton bookId={bookId} className="wide" />
            <span className="muted">or type it below</span>
          </div>
        )}

        <label className="field">
          <span>{type === 'quote' ? 'Quote from the book' : 'Your thought'}</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={7}
            autoFocus={!isEdit && type === 'note'}
            required
            className={type === 'quote' ? 'quote-input' : ''}
          />
        </label>

        <div className="field-row">
          <label className="field">
            <span>Page (optional)</span>
            <input value={page} onChange={(e) => setPage(e.target.value)} inputMode="numeric" />
          </label>
          <label className="field">
            <span>Chapter (optional)</span>
            <input value={chapter} onChange={(e) => setChapter(e.target.value)} />
          </label>
        </div>

        <button type="submit" className="button primary wide" disabled={!text.trim()}>
          Save
        </button>
      </form>

      {isEdit && (
        <button type="button" className="button danger wide" onClick={handleDelete}>
          Delete {type === 'quote' ? 'quote' : 'note'}
        </button>
      )}
    </main>
  )
}
