// Made-up books and quotes for testing. None of this is real.
// Only used while developing (the button is hidden in the published app).
// Fixed IDs mean loading it twice doesn't create duplicates.

import type { Backup, Book, Entry } from '../db'

const day = (daysAgo: number, hour = 20) => {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  d.setHours(hour, 15, 0, 0)
  return d.toISOString()
}

const books: Book[] = [
  {
    id: 'sample-book-1',
    title: 'The Glass Orchard',
    author: 'Mara Lindqvist',
    status: 'reading',
    createdAt: day(12),
    updatedAt: day(1),
  },
  {
    id: 'sample-book-2',
    title: 'Signals from the Deep Shelf',
    author: 'Tobias Renner',
    status: 'reading',
    createdAt: day(5),
    updatedAt: day(0),
  },
  {
    id: 'sample-book-3',
    title: 'A Short History of Tomorrow',
    author: 'Elena Okafor',
    status: 'finished',
    createdAt: day(40),
    updatedAt: day(20),
  },
]

type E = Omit<Entry, 'createdAt' | 'updatedAt'> & { daysAgo: number }

const raw: E[] = [
  // The Glass Orchard
  { id: 'sample-entry-1', bookId: 'sample-book-1', type: 'quote', daysAgo: 11, page: '14', chapter: 'Chapter 1',
    text: 'The orchard had been planted by people who knew they would never eat its fruit.' },
  { id: 'sample-entry-2', bookId: 'sample-book-1', type: 'quote', daysAgo: 7, page: '88',
    text: 'She kept every letter, not because she would read them again, but because throwing them away felt like a verdict.' },
  { id: 'sample-entry-3', bookId: 'sample-book-1', type: 'note', daysAgo: 7,
    text: 'Theme so far: long-term thinking vs. instant results. Compare with the strategy course.' },
  { id: 'sample-entry-4', bookId: 'sample-book-1', type: 'quote', daysAgo: 1, page: '203', chapter: 'Chapter 12',
    text: 'Glass remembers every crack, even the ones you cannot see.' },

  // Signals from the Deep Shelf
  { id: 'sample-entry-5', bookId: 'sample-book-2', type: 'quote', daysAgo: 4, page: '31',
    text: 'At four thousand metres, silence is not the absence of sound. It is a different kind of pressure.' },
  { id: 'sample-entry-6', bookId: 'sample-book-2', type: 'quote', daysAgo: 2, page: '117', chapter: 'Part II',
    text: 'The data was clean. That was what worried her – real data is never clean.' },
  { id: 'sample-entry-7', bookId: 'sample-book-2', type: 'note', daysAgo: 0,
    text: 'Great line about data quality. Could use it in a job interview story.' },

  // A Short History of Tomorrow
  { id: 'sample-entry-8', bookId: 'sample-book-3', type: 'quote', daysAgo: 35, page: '9', chapter: 'Introduction',
    text: 'Every forecast is a story we tell ourselves about the present.' },
  { id: 'sample-entry-9', bookId: 'sample-book-3', type: 'quote', daysAgo: 28, page: '142',
    text: 'Technologies do not change societies on their own; they change what societies find easy.' },
  { id: 'sample-entry-10', bookId: 'sample-book-3', type: 'note', daysAgo: 21,
    text: 'Key idea: adoption depends on incentives, not just on what is technically possible.' },
  { id: 'sample-entry-11', bookId: 'sample-book-3', type: 'quote', daysAgo: 20, page: '256', chapter: 'Epilogue',
    text: 'The future arrives unevenly, a little earlier in some kitchens than in others.' },
]

const entries: Entry[] = raw.map(({ daysAgo, ...e }) => ({
  ...e,
  createdAt: day(daysAgo),
  updatedAt: day(daysAgo),
}))

export const sampleBackup: Backup = {
  app: 'reading-app',
  formatVersion: 1,
  exportedAt: new Date().toISOString(),
  books,
  entries,
}
