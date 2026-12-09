// All text recognition (OCR) lives in this file, so we can swap the engine
// later without touching the rest of the app.
//
// Engine: Tesseract.js – free, open source, runs entirely on the device.
// The photo never leaves the phone. The recognition program is shipped with
// the app (see vite.config.ts). The language data (a few MB) is downloaded
// from a free CDN on the first scan and then kept on the device, so after
// that, scanning also works offline.

import { createWorker, type Page, type Worker } from 'tesseract.js'
import type { BookLanguage } from './db'

export type OcrProgress = { stage: 'loading' | 'reading'; percent: number }

/** Part of the photo to read, in percent of its width/height (0–100). */
export type CropArea = { x: number; y: number; width: number; height: number }

export interface ReadOptions {
  crop?: CropArea
  /** Reading with only the book's language avoids mix-ups like "ß" → "B". */
  language?: BookLanguage
  onProgress?: (p: OcrProgress) => void
}

// Which language data to read with (Tesseract's names). Chosen by testing
// 924 words on curved, shaded test pages:
// - German books: German only is best (99.2% vs 97.3% with both).
// - English books: English only was *worse* (92.9%) than both together
//   (96.6%), so English books are read with both.
const TESSERACT_LANGS: Record<BookLanguage | 'both', string> = {
  en: 'eng+deu',
  de: 'deu',
  both: 'eng+deu',
}

let workerPromise: Promise<Worker> | null = null
let workerLangs = ''
let reportProgress: ((p: OcrProgress) => void) | null = null

// One worker (background helper) is created once and reused for every photo.
// If a book in another language is scanned, it switches its language data.
async function getWorker(langs: string): Promise<Worker> {
  if (!workerPromise) {
    workerLangs = langs
    const ownFiles = new URL(`${import.meta.env.BASE_URL}${__TESSERACT_DIR__}/`, location.href).href
    workerPromise = createWorker(langs, undefined, {
      workerPath: `${ownFiles}worker.min.js`,
      corePath: ownFiles,
      workerBlobURL: false,
      logger: (m) => {
        if (!reportProgress) return
        const stage = m.status === 'recognizing text' ? 'reading' : 'loading'
        reportProgress({ stage, percent: Math.round((m.progress ?? 0) * 100) })
      },
    }).catch((err) => {
      workerPromise = null // allow a retry, e.g. after being offline
      throw err
    })
  }
  const worker = await workerPromise
  if (workerLangs !== langs) {
    await worker.reinitialize(langs)
    workerLangs = langs
  }
  return worker
}

/** One recognised word and where it is on the framed part of the photo. */
export interface OcrWord {
  text: string
  /** Position in percent of the framed area (0–100), for drawing tap targets. */
  box: { x: number; y: number; width: number; height: number }
}

/** What a scan returns: the words (in reading order) and the page layout. */
export interface ReadResult {
  words: OcrWord[]
  /** Paragraphs → lines → word numbers (indexes into `words`). */
  layout: number[][][]
}

/** Recognises the text in a photo of a book page (or only in the cropped area). */
export async function readPage(image: Blob, options: ReadOptions = {}): Promise<ReadResult> {
  reportProgress = options.onProgress ?? null
  try {
    const worker = await getWorker(TESSERACT_LANGS[options.language ?? 'both'])
    const prepared = await prepareImage(image, options.crop)
    // `blocks: true` gives us each word with a confidence score and position.
    const { data } = await worker.recognize(prepared.blob, {}, { blocks: true })
    return withoutJunk(data, prepared.width, prepared.height)
  } finally {
    reportProgress = null
  }
}

/**
 * The text of a scan as flowing text – all words, or only the words from
 * number `from` to number `to` (when you picked the first and last word).
 */
export function textOf(result: ReadResult, from = 0, to = result.words.length - 1): string {
  const inRange = (i: number) => i >= from && i <= to
  const text = result.layout
    .map((paragraph) =>
      paragraph
        .map((line) => line.filter(inRange).map((i) => result.words[i].text).join(' '))
        .filter(Boolean)
        .join('\n'),
    )
    .filter(Boolean)
    .join('\n\n')
  return tidy(text)
}

// Gets the photo ready for reading:
// 1. Cut out the cropped area.
// 2. Resize: iPhone photos are ~12 megapixels, so scaling down to 2000px on
//    the long side makes reading several times faster without losing
//    accuracy. Small crops are enlarged a little (up to 2x) for small print.
// 3. Clean up: turn it into pure black text on white paper (see below).
async function prepareImage(
  image: Blob,
  crop?: CropArea,
): Promise<{ blob: Blob; width: number; height: number }> {
  const MAX = 2000
  const bitmap = await createImageBitmap(image) // also applies photo rotation
  const area = crop ?? { x: 0, y: 0, width: 100, height: 100 }
  const sx = (area.x / 100) * bitmap.width
  const sy = (area.y / 100) * bitmap.height
  const sw = Math.max(1, (area.width / 100) * bitmap.width)
  const sh = Math.max(1, (area.height / 100) * bitmap.height)
  const scale = Math.min(2, MAX / Math.max(sw, sh))

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(sw * scale)
  canvas.height = Math.round(sh * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  cleanUp(pixels)
  ctx.putImageData(pixels, 0, 0)

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read photo'))), 'image/png'),
  )
  return { blob, width: canvas.width, height: canvas.height }
}

// Photos of books are unevenly lit – especially the shadow near the spine,
// where the page curves. A single brightness cut-off for the whole photo
// turns that shadow into grey mush. Instead, each pixel is compared with the
// average brightness of its neighbourhood: clearly darker than its
// surroundings = text (black), otherwise paper (white). ("Adaptive threshold")
// In tests with a curved, shaded page this raised correct words from ~73% to ~98%.
function cleanUp(image: ImageData) {
  const { width: w, height: h, data } = image

  // Brightness of each pixel (0 = black, 255 = white).
  const gray = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
  }

  // "Summed-area table": lets us get the average of any rectangle instantly.
  const sums = new Float64Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x]
      sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + row
    }
  }

  const r = Math.max(8, Math.round(Math.max(w, h) / 40)) // neighbourhood radius
  for (let y = 0; y < h; y++) {
    const y1 = Math.max(0, y - r)
    const y2 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x1 = Math.max(0, x - r)
      const x2 = Math.min(w, x + r + 1)
      const total =
        sums[y2 * (w + 1) + x2] - sums[y1 * (w + 1) + x2] - sums[y2 * (w + 1) + x1] + sums[y1 * (w + 1) + x1]
      const mean = total / ((x2 - x1) * (y2 - y1))
      const value = gray[y * w + x] < mean * 0.9 ? 0 : 255
      const k = (y * w + x) * 4
      data[k] = data[k + 1] = data[k + 2] = value
      data[k + 3] = 255
    }
  }
}

// Grainy paper and page edges next to the text are sometimes "read" as stray
// symbols ("©", "|", "8", "oo :") at the line ends. Tesseract rates how sure it
// is about every word, so we drop such fragments – but never a real word.
// In tests with grainy photos this removed nearly all junk (words correct:
// 98.3% → 100%) without losing anything on curved spine pages.
const COMMON_SHORT_WORDS = new Set(
  'a I o an as at be by do go he if in is it me my no of on or so to up us we am ok zu da du er es ja ob um wo im'.split(' '),
)

function isRealWord(text: string, confidence: number): boolean {
  const letters = (text.match(/\p{L}/gu) ?? []).length
  const core = text.replace(/[^\p{L}\p{N}]/gu, '')
  if (letters >= 3) return true // a real word: always keep, even if unsure
  if (/^\p{N}+$/u.test(core)) return confidence > 80 // numbers, e.g. a year: only if sure
  if (letters === 0) return /^[-–—"“”'‘’(),.;:!?]+$/.test(text) && confidence > 80 // lone punctuation
  if (core.length === 1) return (COMMON_SHORT_WORDS.has(core) && confidence > 60) || confidence > 85 // "a", "I"
  return COMMON_SHORT_WORDS.has(core.toLowerCase()) || confidence > 85 // short words
}

// Keeps Tesseract's paragraphs, lines and words, minus the junk, and turns
// each word's position into percent of the image (so it fits any screen size).
function withoutJunk(page: Page, width: number, height: number): ReadResult {
  const words: OcrWord[] = []
  const layout = (page.blocks ?? [])
    .flatMap((block) => block.paragraphs)
    .map((paragraph) =>
      paragraph.lines
        .map((line) =>
          line.words
            .filter((word) => isRealWord(word.text, word.confidence))
            .map(({ text, bbox }) => {
              words.push({
                text,
                box: {
                  x: (bbox.x0 / width) * 100,
                  y: (bbox.y0 / height) * 100,
                  width: ((bbox.x1 - bbox.x0) / width) * 100,
                  height: ((bbox.y1 - bbox.y0) / height) * 100,
                },
              })
              return words.length - 1
            }),
        )
        .filter((line) => line.length > 0),
    )
    .filter((paragraph) => paragraph.length > 0)
  return { words, layout }
}

// Book lines are broken by the page width, not by meaning. This joins lines
// into flowing text and repairs words split with a hyphen at the line end.
// The engine sometimes reports empty lines in the middle of a sentence, so an
// empty line only counts as a paragraph break after a line that ends a sentence.
function tidy(text: string): string {
  const join = (a: string, b: string) =>
    /\p{L}-$/u.test(a) && /^\p{Ll}/u.test(b) ? a.slice(0, -1) + b : `${a} ${b}`

  const chunks = text
    .split(/\n\s*\n/)
    .map((chunk) =>
      chunk
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .reduce((acc, line) => (acc ? join(acc, line) : line), ''),
    )
    .filter(Boolean)

  const paragraphs: string[] = []
  for (const chunk of chunks) {
    const last = paragraphs[paragraphs.length - 1]
    if (last && !/[.!?:;"”“»«…)]$/.test(last)) paragraphs[paragraphs.length - 1] = join(last, chunk)
    else paragraphs.push(chunk)
  }
  return paragraphs.join('\n\n')
}
