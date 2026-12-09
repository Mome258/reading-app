import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useParams } from 'react-router'
import { getBook } from '../db'

export default function BookPage() {
  const { id = '' } = useParams()
  // useLiveQuery returns undefined while loading, so "null" means "not found".
  const book = useLiveQuery(async () => (await getBook(id)) ?? null, [id])

  if (book === undefined) return null
  if (book === null) return <NotFound />

  return (
    <main className="page">
      <nav className="top-nav">
        <Link to="/">← My books</Link>
        <Link to={`/books/${book.id}/edit`}>Edit</Link>
      </nav>

      <h1>{book.title}</h1>
      {book.author && <p className="author">{book.author}</p>}
      <span className={`status status-${book.status}`}>
        {book.status === 'reading' ? 'Currently reading' : 'Finished'}
      </span>

      <div className="empty">
        <p className="muted">Your quotes and notes for this book will appear here.</p>
      </div>
    </main>
  )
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
