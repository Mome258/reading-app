import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate, useParams } from 'react-router'
import { getBook, listEntries, type Entry } from '../db'

export default function BookPage() {
  const { id = '' } = useParams()
  // useLiveQuery returns undefined while loading, so "null" means "not found".
  const book = useLiveQuery(async () => (await getBook(id)) ?? null, [id])
  const entries = useLiveQuery(() => listEntries(id), [id])
  const navigate = useNavigate()

  if (book === undefined || entries === undefined) return null
  if (book === null) return <NotFound />

  return (
    <main className="page with-fab">
      <nav className="top-nav">
        <Link to="/">← My books</Link>
        <Link to={`/books/${book.id}/edit`}>Edit</Link>
      </nav>

      <h1>{book.title}</h1>
      {book.author && <p className="author">{book.author}</p>}
      <span className={`status status-${book.status}`}>
        {book.status === 'reading' ? 'Currently reading' : 'Finished'}
      </span>

      {entries.length === 0 ? (
        <div className="empty">
          <p>Nothing saved yet.</p>
          <p className="muted">Tap “+ Add” to type a quote or thought, or “Scan page” to take a photo of a passage.</p>
        </div>
      ) : (
        <ul className="entry-list">
          {entries.map((entry) => (
            <li key={entry.id}>
              <EntryCard entry={entry} />
            </li>
          ))}
        </ul>
      )}

      <div className="fab-row">
        {/* Opens the camera / photo library straight away, then the scan page. */}
        <label className="button secondary fab-button">
          Scan page
          <input
            type="file"
            accept="image/*"
            className="visually-hidden"
            onChange={(e) => {
              const photo = e.target.files?.[0]
              e.target.value = ''
              if (photo) navigate(`/books/${book.id}/scan`, { state: { photo } })
            }}
          />
        </label>
        <Link to={`/books/${book.id}/entries/new`} className="button primary fab-button">
          + Add
        </Link>
      </div>
    </main>
  )
}

function EntryCard({ entry }: { entry: Entry }) {
  const meta = [
    entry.page && `p. ${entry.page}`,
    entry.chapter,
    formatDate(entry.createdAt),
  ].filter(Boolean)

  return (
    <Link to={`/books/${entry.bookId}/entries/${entry.id}`} className={`entry entry-${entry.type}`}>
      {entry.type === 'note' && <span className="entry-label">My note</span>}
      {entry.type === 'quote' ? (
        <blockquote className="entry-text">{entry.text}</blockquote>
      ) : (
        <p className="entry-text">{entry.text}</p>
      )}
      <span className="entry-meta">{meta.join(' · ')}</span>
    </Link>
  )
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function NotFound() {
  return (
    <main className="page">
      <nav className="top-nav">
        <Link to="/">← My books</Link>
      </nav>
      <p>This book doesn't exist (anymore).</p>
    </main>
  )
}
