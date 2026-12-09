// All data access lives in this file. The rest of the app only calls the
// functions below, so we can add sync later by changing this file only.

import Dexie, { type EntityTable } from 'dexie'

export type BookStatus = 'reading' | 'finished'

/** The language the book is written in. Used to read photos more accurately. */
export type BookLanguage = 'en' | 'de'

export interface Book {
  id: string // random unique ID (UUID), safe for syncing later
  title: string
  author: string
  status: BookStatus
  language?: BookLanguage // missing for books added before this setting existed
  createdAt: string // ISO date-time
  updatedAt: string // ISO date-time
}

export type BookInput = Pick<Book, 'title' | 'author' | 'status' | 'language'>

export type EntryType = 'quote' | 'note'

export interface Entry {
  id: string
  bookId: string
  type: EntryType // quote = text from the book, note = my own thought
  text: string
  page?: string // text, so "xii" or "45–46" also work
  chapter?: string
  createdAt: string
  updatedAt: string
}

export type EntryInput = Pick<Entry, 'type' | 'text' | 'page' | 'chapter'>

const db = new Dexie('reading-app') as Dexie & {
  books: EntityTable<Book, 'id'>
  entries: EntityTable<Entry, 'id'>
}

// Database layout versions. Only indexed fields are listed here.
// Never change an old version – add a new one instead.
db.version(1).stores({
  books: 'id, status, updatedAt',
})
db.version(2).stores({
  books: 'id, status, updatedAt',
  entries: 'id, bookId, createdAt',
})

// crypto.randomUUID() only works on https/localhost. When testing on the
// iPhone over Wi-Fi (plain http) we need this fallback.
function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

const now = () => new Date().toISOString()

/** All books: currently reading first, then finished; most recently changed first. */
export async function listBooks(): Promise<Book[]> {
  const books = await db.books.toArray()
  return books.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'reading' ? -1 : 1
    return b.updatedAt.localeCompare(a.updatedAt)
  })
}

export function getBook(id: string): Promise<Book | undefined> {
  return db.books.get(id)
}

export async function addBook(input: BookInput): Promise<string> {
  const t = now()
  const book: Book = { id: newId(), ...clean(input), createdAt: t, updatedAt: t }
  await db.books.add(book)
  return book.id
}

export async function updateBook(id: string, input: BookInput): Promise<void> {
  await db.books.update(id, { ...clean(input), updatedAt: now() })
}

/** Deletes the book together with all its quotes and notes. */
export async function deleteBook(id: string): Promise<void> {
  await db.transaction('rw', db.books, db.entries, async () => {
    await db.entries.where('bookId').equals(id).delete()
    await db.books.delete(id)
  })
}

function clean(input: BookInput): BookInput {
  return {
    title: input.title.trim(),
    author: input.author.trim(),
    status: input.status,
    language: input.language,
  }
}

// ---------- Quotes & notes ----------

/** All entries of one book, newest first. */
export async function listEntries(bookId: string): Promise<Entry[]> {
  const entries = await db.entries.where('bookId').equals(bookId).toArray()
  return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function countEntries(bookId: string): Promise<number> {
  return db.entries.where('bookId').equals(bookId).count()
}

export function getEntry(id: string): Promise<Entry | undefined> {
  return db.entries.get(id)
}

export async function addEntry(bookId: string, input: EntryInput): Promise<string> {
  const t = now()
  const entry: Entry = { id: newId(), bookId, ...cleanEntry(input), createdAt: t, updatedAt: t }
  await db.entries.add(entry)
  return entry.id
}

export async function updateEntry(id: string, input: EntryInput): Promise<void> {
  // Empty optional fields are removed instead of stored as "".
  const { page, chapter, ...rest } = cleanEntry(input)
  await db.entries.update(id, { ...rest, page, chapter, updatedAt: now() })
}

export async function deleteEntry(id: string): Promise<void> {
  await db.entries.delete(id)
}

function cleanEntry(input: EntryInput): EntryInput {
  return {
    type: input.type,
    text: input.text.trim(),
    page: input.page?.trim() || undefined,
    chapter: input.chapter?.trim() || undefined,
  }
}

// ---------- Backup (export / import) ----------

const BACKUP_FORMAT_VERSION = 1

export interface Backup {
  app: 'reading-app'
  formatVersion: number
  exportedAt: string
  books: Book[]
  entries: Entry[]
}

export async function exportBackup(): Promise<Backup> {
  const [books, entries] = await Promise.all([db.books.toArray(), db.entries.toArray()])
  return {
    app: 'reading-app',
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: now(),
    books,
    entries,
  }
}

/** Checks a file's content and returns it as a backup, or throws a readable error. */
export function parseBackup(json: string): Backup {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    throw new Error('This file is not a backup from this app.')
  }
  const b = data as Partial<Backup>
  if (b?.app !== 'reading-app' || !Array.isArray(b.books) || !Array.isArray(b.entries)) {
    throw new Error('This file is not a backup from this app.')
  }
  if (typeof b.formatVersion !== 'number' || b.formatVersion > BACKUP_FORMAT_VERSION) {
    throw new Error('This backup was made with a newer version of the app.')
  }
  const okBook = (x: Book) => typeof x?.id === 'string' && typeof x.title === 'string'
  const okEntry = (x: Entry) =>
    typeof x?.id === 'string' && typeof x.bookId === 'string' && typeof x.text === 'string'
  if (!b.books.every(okBook) || !b.entries.every(okEntry)) {
    throw new Error('This backup file seems to be damaged.')
  }
  return b as Backup
}

/**
 * Merges a backup into the app. Nothing is deleted: items that aren't in the
 * app yet are added, and if an item exists in both, the newer version wins.
 */
export async function importBackup(backup: Backup): Promise<{ books: number; entries: number }> {
  let books = 0
  let entries = 0
  await db.transaction('rw', db.books, db.entries, async () => {
    for (const book of backup.books) {
      const existing = await db.books.get(book.id)
      if (!existing || existing.updatedAt < book.updatedAt) {
        await db.books.put(book)
        books++
      }
    }
    for (const entry of backup.entries) {
      const existing = await db.entries.get(entry.id)
      if (!existing || existing.updatedAt < entry.updatedAt) {
        await db.entries.put(entry)
        entries++
      }
    }
  })
  return { books, entries }
}

// ---------- Keep data safe ----------

/**
 * Asks the browser to keep this app's data permanently. Without this, a
 * browser may delete website data to free up space when the device runs low.
 * The browser decides on its own (no pop-up); the answer is only informative.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}
