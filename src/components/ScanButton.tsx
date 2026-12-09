import { useNavigate } from 'react-router'

// "Scan page" button: opens the camera / photo library straight away,
// then hands the photo to the scan page. Used on the book page and the Add screen.
export default function ScanButton({ bookId, className = '' }: { bookId: string; className?: string }) {
  const navigate = useNavigate()
  return (
    <label className={`button scan ${className}`}>
      Scan page
      <input
        type="file"
        accept="image/*"
        className="visually-hidden"
        onChange={(e) => {
          const photo = e.target.files?.[0]
          e.target.value = ''
          if (photo) navigate(`/books/${bookId}/scan`, { state: { photo } })
        }}
      />
    </label>
  )
}
