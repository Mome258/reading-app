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

const db = new Dexie('reading-app') as Dexie & {
  books: EntityTable<Book, 'id'>
}

// Version 1 of the database layout. Only indexed fields are listed here.
db.version(1).stores({
  books: 'id, status, updatedAt',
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

export async function deleteBook(id: string): Promise<void> {
  await db.books.delete(id)
}

function clean(input: BookInput): BookInput {
  return { title: input.title.trim(), author: input.author.trim(), status: input.status }
}
