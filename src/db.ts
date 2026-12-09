// All data access lives in this file. The rest of the app only calls the
// functions below, so we can add sync later by changing this file only.

import Dexie, { type EntityTable } from 'dexie'

export type BookStatus = 'reading' | 'finished'

export interface Book {
  id: string // random unique ID (UUID), safe for syncing later
  title: string
  author: string
  status: BookStatus
  createdAt: string // ISO date-time
  updatedAt: string // ISO date-time
}

export type BookInput = Pick<Book, 'title' | 'author' | 'status'>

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
  return { title: input.title.trim(), author: input.author.trim(), status: input.status }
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
