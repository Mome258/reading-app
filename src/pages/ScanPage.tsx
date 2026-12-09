import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import ReactCrop, { type PercentCrop } from 'react-image-crop'
import 'react-image-crop/dist/ReactCrop.css'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { addEntry, getBook } from '../db'
import { recognizeText, type CropArea, type OcrProgress } from '../ocr'

// The steps of scanning a page, in order.
type State =
  | { step: 'pick' } // no photo yet
  | { step: 'crop' } // frame the passage on the photo
  | { step: 'reading'; progress: OcrProgress | null }
  | { step: 'edit' } // fix the recognised text, then save
  | { step: 'error'; message: string }

// Where the frame starts: a band across the middle of the page.
const START_CROP: PercentCrop = { unit: '%', x: 6, y: 30, width: 88, height: 30 }

// Photo → crop → recognised text → edit → save as quote.
// The photo is only kept in memory while this page is open; it is never saved.
export default function ScanPage() {
  const { id: bookId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const backTo = `/books/${bookId}`
  const book = useLiveQuery(() => getBook(bookId), [bookId])

  // The book page can hand over a photo that was just taken.
  const handedOver = (location.state as { photo?: File } | null)?.photo ?? null
  const [photo, setPhoto] = useState<File | null>(handedOver)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [state, setState] = useState<State>(handedOver ? { step: 'crop' } : { step: 'pick' })
  const [crop, setCrop] = useState<PercentCrop>(START_CROP)
  const [text, setText] = useState('')
  const [page, setPage] = useState('')
  const [preview, setPreview] = useState<string | null>(null) // picture of the framed part

  // Counts scans, so results of an older scan are ignored after a retake
  // or after leaving the page.
  const scanId = useRef(0)
  useEffect(
    () => () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      scanId.current++
    },
    [],
  )

  // Gives the photo a temporary address so it can be shown, and frees its
  // memory again when the photo is replaced or the page closes.
  useEffect(() => {
    if (!photo) return
    const url = URL.createObjectURL(photo)
    // eslint-disable-next-line react/set-state-in-effect -- syncing with a browser resource
    setPhotoUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  function handlePick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    scanId.current++ // forget any scan still running
    setPhoto(file)
    setCrop(START_CROP)
    setText('')
    setState({ step: 'crop' })
  }

  function read(area?: CropArea) {
    if (!photo) return
    const id = ++scanId.current
    const current = () => id === scanId.current
    setState({ step: 'reading', progress: null })
    setPreview(null)
    cropPreview(photo, area).then((url) => current() && setPreview(url))
    recognizeText(photo, {
      crop: area,
      language: book?.language,
      onProgress: (progress) => current() && setState({ step: 'reading', progress }),
    })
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

  const cropIsUsable = crop.width > 2 && crop.height > 2

  return (
    <main className="page">
      <nav className="top-nav">
        <Link to={backTo}>Cancel</Link>
      </nav>

      <h1>Scan page</h1>

      {state.step === 'pick' && (
        <>
          <p className="muted">
            Take a photo of the page, then frame the passage you want.
          </p>
          <PhotoTip />
          {pickButton('Take or choose photo')}
        </>
      )}

      {state.step === 'crop' && photoUrl && (
        <>
          <p className="muted">Drag the frame and its corners around the passage you want.</p>
          {book && !book.language && (
            <p className="notice">
              Tip: set this book's language (Edit book) – photos are then read more accurately.
            </p>
          )}
          <ReactCrop
            crop={crop}
            onChange={(_, percent) => setCrop(percent)}
            keepSelection
            minWidth={40}
            minHeight={24}
            className="crop-area"
          >
            <img src={photoUrl} alt="Photo of the book page" className="crop-photo" />
          </ReactCrop>
          <div className="button-stack">
            <button
              type="button"
              className="button primary wide"
              disabled={!cropIsUsable}
              onClick={() => read(crop)}
            >
              Read selected text
            </button>
            <button type="button" className="button secondary wide" onClick={() => read()}>
              Use whole page
            </button>
          </div>
        </>
      )}

      {state.step === 'reading' && <ReadingProgress progress={state.progress} />}

      {state.step === 'error' && (
        <>
          <p className="notice notice-error">{state.message}</p>
          <button type="button" className="button primary wide" onClick={() => setState({ step: 'crop' })}>
            Try again
          </button>
        </>
      )}

      {state.step === 'edit' && (
        <form onSubmit={handleSave} className="form">
          {preview && (
            <div className="crop-preview">
              <img src={preview} alt="The part of the page you framed" />
            </div>
          )}
          <label className="field">
            <span>Recognised text – compare with the photo above and fix any errors</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={8}
              className="quote-input"
            />
          </label>
          {!text.trim() && (
            <p className="muted">No text found. Try a larger frame, or a sharper photo with more light.</p>
          )}
          <label className="field field-narrow">
            <span>Page (optional)</span>
            <input value={page} onChange={(e) => setPage(e.target.value)} inputMode="numeric" />
          </label>
          <button type="submit" className="button primary wide" disabled={!text.trim()}>
            Save as quote
          </button>
          <button type="button" className="button secondary wide" onClick={() => setState({ step: 'crop' })}>
            Change frame
          </button>
          {pickButton('Retake photo', false)}
          <PhotoTip />
        </form>
      )}
    </main>
  )
}

// A small picture of just the framed part (in its original colours), shown
// above the text so you can compare the two while correcting.
async function cropPreview(photo: Blob, area?: CropArea): Promise<string> {
  const MAX = 1400
  const bitmap = await createImageBitmap(photo)
  const a = area ?? { x: 0, y: 0, width: 100, height: 100 }
  const sx = (a.x / 100) * bitmap.width
  const sy = (a.y / 100) * bitmap.height
  const sw = Math.max(1, (a.width / 100) * bitmap.width)
  const sh = Math.max(1, (a.height / 100) * bitmap.height)
  const scale = Math.min(1, MAX / Math.max(sw, sh))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(sw * scale)
  canvas.height = Math.round(sh * scale)
  canvas.getContext('2d')!.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}

function PhotoTip() {
  return (
    <p className="tip">
      For best results: press the page flat with your hand, hold the phone parallel to the page,
      and avoid shadows. Text close to the spine is the hardest to read.
    </p>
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
