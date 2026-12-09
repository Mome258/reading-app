import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { listBooks, type Book } from '../db'

export default function BooksPage() {
  const books = useLiveQuery(listBooks)
  if (!books) return null // still loading (a few milliseconds)

  const reading = books.filter((b) => b.status === 'reading')
  const finished = books.filter((b) => b.status === 'finished')

  return (
    <main className="page">
      <header className="page-header">
        <h1>My books</h1>
        <Link to="/books/new" className="button primary">
          + Add book
        </Link>
      </header>

      {books.length === 0 && (
        <div className="empty">
          <p>No books yet.</p>
          <p className="muted">Add the book you're reading right now to get started.</p>
        </div>
      )}

      {reading.length > 0 && <BookSection title="Currently reading" books={reading} />}
      {finished.length > 0 && <BookSection title="Finished" books={finished} />}

      <footer className="page-footer">
        <Link to="/backup">Backup &amp; restore</Link>
      </footer>
    </main>
  )
}

function BookSection({ title, books }: { title: string; books: Book[] }) {
  return (
    <section>
      <h2 className="section-title">{title}</h2>
      <ul className="book-list">
        {books.map((book) => (
          <li key={book.id}>
            <Link to={`/books/${book.id}`} className="book-row">
              <span className="book-title">{book.title}</span>
              {book.author && <span className="muted">{book.author}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
