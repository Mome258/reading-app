import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { addEntry } from '../db'
import { recognizeText, type OcrProgress } from '../ocr'

type State =
  | { step: 'pick' }
  | { step: 'reading'; progress: OcrProgress | null }
  | { step: 'edit' }
  | { step: 'error'; message: string }

// Photo → recognised text → edit → save as quote.
// The photo is only kept in memory while this page is open; it is never saved.
export default function ScanPage() {
  const { id: bookId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const backTo = `/books/${bookId}`

  // The book page can hand over a photo that was just taken.
  const handedOver = (location.state as { photo?: File } | null)?.photo ?? null
  const [photoUrl, setPhotoUrl] = useState(() => (handedOver ? URL.createObjectURL(handedOver) : null))
  const [state, setState] = useState<State>(handedOver ? { step: 'reading', progress: null } : { step: 'pick' })
  const [text, setText] = useState('')
  const [page, setPage] = useState('')

  // Counts scans, so results of an older photo are ignored after a retake
  // or after leaving the page.
  const scanId = useRef(0)

  function runOcr(photo: File) {
    const id = ++scanId.current
    const current = () => id === scanId.current
    recognizeText(photo, (progress) => current() && setState({ step: 'reading', progress }))
      .then((result) => {
        if (!current()) return
        setText(result)
        setState({ step: 'edit' })
      })
      .catch(() => {
        if (!current()) return
        setState({
          step: 'error',
          message:
            'Text recognition failed. The first scan needs an internet connection to download the recognition data – please check your connection and try again.',
        })
      })
  }

  // Start reading the handed-over photo once when the page opens.
  useEffect(() => {
    if (handedOver) runOcr(handedOver)
    return () => {
      // Intentionally bumps the counter so late results are ignored.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      scanId.current++
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Free the photo's memory when it's replaced or the page closes.
  useEffect(() => () => {
    if (photoUrl) URL.revokeObjectURL(photoUrl)
  }, [photoUrl])

  function handlePick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPhotoUrl(URL.createObjectURL(file))
    setText('')
    setState({ step: 'reading', progress: null })
    runOcr(file)
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    await addEntry(bookId, { type: 'quote', text, page })
    navigate(backTo, { replace: true })
  }

  const pickButton = (label: string, primary = true) => (
    <label className={`button wide ${primary ? 'primary' : 'secondary'}`}>
      {label}
      <input type="file" accept="image/*" onChange={handlePick} className="visually-hidden" />
    </label>
  )

  return (
    <main className="page">
      <nav className="top-nav">
        <Link to={backTo}>Cancel</Link>
      </nav>

      <h1>Scan page</h1>

      {state.step === 'pick' && (
        <>
          <p className="muted">
            Take a photo of the page – flat, sharp and well lit works best. Then you can trim the
            text to the passage you want.
          </p>
          {pickButton('Take or choose photo')}
        </>
      )}

      {photoUrl && state.step !== 'pick' && (
        <img src={photoUrl} alt="Photo of the book page" className="scan-photo" />
      )}

      {state.step === 'reading' && <ReadingProgress progress={state.progress} />}

      {state.step === 'error' && (
        <>
          <p className="notice notice-error">{state.message}</p>
          {pickButton('Try another photo')}
        </>
      )}

      {state.step === 'edit' && (
        <form onSubmit={handleSave} className="form">
          <label className="field">
            <span>Recognised text – delete what you don't need and fix any errors</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={10}
              className="quote-input"
            />
          </label>
          {!text.trim() && (
            <p className="muted">No text found. Try a sharper photo with more light.</p>
          )}
          <label className="field field-narrow">
            <span>Page (optional)</span>
            <input value={page} onChange={(e) => setPage(e.target.value)} inputMode="numeric" />
          </label>
          <button type="submit" className="button primary wide" disabled={!text.trim()}>
            Save as quote
          </button>
          {pickButton('Retake photo', false)}
        </form>
      )}
    </main>
  )
}

function ReadingProgress({ progress }: { progress: OcrProgress | null }) {
  const label =
    progress?.stage === 'reading'
      ? 'Reading the text…'
      : 'Preparing text recognition… (the first time takes a bit longer)'
  const percent = progress?.stage === 'reading' ? progress.percent : null
  return (
    <div className="progress-block" role="status">
      <p>{label}</p>
      <div className="progress">
        <div
          className={`progress-bar ${percent === null ? 'indeterminate' : ''}`}
          style={percent === null ? undefined : { width: `${percent}%` }}
        />
      </div>
    </div>
  )
}
