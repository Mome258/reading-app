import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  addBook,
  countEntries,
  deleteBook,
  getBook,
  updateBook,
  type BookLanguage,
  type BookStatus,
} from '../db'

// One form for both "Add book" (no id in the address) and "Edit book".
export default function BookFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()

  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [status, setStatus] = useState<BookStatus>('reading')
  const [language, setLanguage] = useState<BookLanguage | undefined>(isEdit ? undefined : 'en')
  const [loaded, setLoaded] = useState(!isEdit)

  // When editing, fill the form with the saved book once.
  useEffect(() => {
    if (!id) return
    getBook(id).then((book) => {
      if (book) {
        setTitle(book.title)
        setAuthor(book.author)
        setStatus(book.status)
        setLanguage(book.language)
      }
      setLoaded(true)
    })
  }, [id])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const input = { title, author, status, language }
    if (id) {
      await updateBook(id, input)
      navigate(`/books/${id}`, { replace: true })
    } else {
      const newId = await addBook(input)
      navigate(`/books/${newId}`, { replace: true })
    }
  }

  async function handleDelete() {
    if (!id) return
    const count = await countEntries(id)
    const extra = count > 0 ? ` and its ${count} saved ${count === 1 ? 'entry' : 'entries'}` : ''
    if (!window.confirm(`Delete "${title}"${extra}? This can't be undone.`)) return
    await deleteBook(id)
    navigate('/', { replace: true })
  }

  if (!loaded) return null
  const backTo = id ? `/books/${id}` : '/'

  return (
    <main className="page">
      <nav className="top-nav">
        <Link to={backTo}>Cancel</Link>
      </nav>

      <h1>{isEdit ? 'Edit book' : 'Add book'}</h1>

      <form onSubmit={handleSubmit} className="form">
        <label className="field">
          <span>Title</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus={!isEdit}
            required
            autoCapitalize="words"
          />
        </label>

        <label className="field">
          <span>Author</span>
          <input
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            autoCapitalize="words"
          />
        </label>

        <fieldset className="field">
          <span>Status</span>
          <div className="segmented">
            {(['reading', 'finished'] as const).map((s) => (
              <button
                key={s}
                type="button"
                className={status === s ? 'active' : ''}
                aria-pressed={status === s}
                onClick={() => setStatus(s)}
              >
                {s === 'reading' ? 'Reading' : 'Finished'}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <span>Language of the book (for reading photos)</span>
          <div className="segmented">
            {(['en', 'de'] as const).map((l) => (
              <button
                key={l}
                type="button"
                className={language === l ? 'active' : ''}
                aria-pressed={language === l}
                onClick={() => setLanguage(l)}
              >
                {l === 'en' ? 'English' : 'German'}
              </button>
            ))}
          </div>
        </fieldset>

        <button type="submit" className="button primary wide" disabled={!title.trim()}>
          {isEdit ? 'Save' : 'Add book'}
        </button>
      </form>

      {isEdit && (
        <button type="button" className="button danger wide" onClick={handleDelete}>
          Delete book
        </button>
      )}
    </main>
  )
}
