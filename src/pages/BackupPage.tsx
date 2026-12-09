import { useState, type ChangeEvent } from 'react'
import { Link } from 'react-router'
import { exportBackup, importBackup, parseBackup } from '../db'

// "1 book", "2 books"
function count(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`
}
const books = (n: number) => count(n, 'book', 'books')
const entries = (n: number) => count(n, 'quote/note', 'quotes & notes')

export default function BackupPage() {
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  async function handleExport() {
    const backup = await exportBackup()
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `reading-app-backup-${backup.exportedAt.slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    setMessage({
      kind: 'ok',
      text: `Backup created with ${books(backup.books.length)} and ${entries(backup.entries.length)}.`,
    })
  }

  async function handleImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so the same file can be chosen again
    if (!file) return
    try {
      const backup = parseBackup(await file.text())
      const ok = window.confirm(
        `Import ${books(backup.books.length)} and ${entries(backup.entries.length)} ` +
          `from ${file.name}?\n\nNothing will be deleted. Missing items are added; ` +
          `if an item exists twice, the newer version is kept.`,
      )
      if (!ok) return
      const added = await importBackup(backup)
      setMessage({
        kind: 'ok',
        text:
          added.books + added.entries === 0
            ? 'Import done – everything was already up to date.'
            : `Import done: ${books(added.books)} and ${entries(added.entries)} added or updated.`,
      })
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Import failed.' })
    }
  }

  // Test helper: only exists while developing, never in the published app.
  async function handleLoadSample() {
    const { sampleBackup } = await import('../dev/sampleData')
    const added = await importBackup(sampleBackup)
    setMessage({
      kind: 'ok',
      text: `Sample data loaded: ${books(added.books)} and ${entries(added.entries)}.`,
    })
  }

  return (
    <main className="page">
      <nav className="top-nav">
        <Link to="/">← My books</Link>
      </nav>

      <h1>Backup</h1>
      <p className="muted">
        Your books and notes are stored only in this browser on this device. Export a backup now
        and then and keep it in Files or iCloud Drive.
      </p>

      {message && <p className={`notice notice-${message.kind}`}>{message.text}</p>}

      <section className="backup-block">
        <h2 className="section-title">Export</h2>
        <p>Download all books, quotes and notes as one file.</p>
        <button type="button" className="button primary wide" onClick={handleExport}>
          Export backup
        </button>
      </section>

      <section className="backup-block">
        <h2 className="section-title">Import</h2>
        <p>
          Restore from a backup file, e.g. on a new phone. Nothing is deleted – missing items are
          added back.
        </p>
        <label className="button wide secondary">
          Choose backup file…
          <input type="file" onChange={handleImport} className="visually-hidden" />
        </label>
      </section>

      {import.meta.env.DEV && (
        <section className="backup-block">
          <h2 className="section-title">Testing only</h2>
          <p className="muted">
            Loads 3 made-up books with quotes and notes. This button is not in the published app.
          </p>
          <button type="button" className="button wide secondary" onClick={handleLoadSample}>
            Load sample data
          </button>
        </section>
      )}
    </main>
  )
}
