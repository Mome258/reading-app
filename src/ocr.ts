// All text recognition (OCR) lives in this file, so we can swap the engine
// later without touching the rest of the app.
//
// Engine: Tesseract.js – free, open source, runs entirely on the device.
// The photo never leaves the phone. The first time, the browser downloads the
// recognition program and the English + German language data (a few MB) from
// a free CDN; after that they're cached and it also works offline.

import { createWorker, type Worker } from 'tesseract.js'

export type OcrProgress = { stage: 'loading' | 'reading'; percent: number }

/** Part of the photo to read, in percent of its width/height (0–100). */
export type CropArea = { x: number; y: number; width: number; height: number }

let workerPromise: Promise<Worker> | null = null
let reportProgress: ((p: OcrProgress) => void) | null = null

// One worker (background helper) is created once and reused for every photo.
function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker(['eng', 'deu'], undefined, {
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
  return workerPromise
}

/** Recognises the text in a photo of a book page (or only in the cropped area). */
export async function recognizeText(
  image: Blob,
  crop?: CropArea,
  onProgress?: (p: OcrProgress) => void,
): Promise<string> {
  reportProgress = onProgress ?? null
  try {
    const worker = await getWorker()
    const prepared = await prepareImage(image, crop)
    const { data } = await worker.recognize(prepared)
    return tidy(data.text)
  } finally {
    reportProgress = null
  }
}

// Cuts out the cropped area, then resizes it: iPhone photos are ~12 megapixels,
// so scaling down to 2000px on the long side makes recognition several times
// faster without losing accuracy. Small crops are enlarged a little (up to 2x),
// which helps the engine read small print.
async function prepareImage(image: Blob, crop?: CropArea): Promise<Blob> {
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
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read photo'))), 'image/jpeg', 0.92),
  )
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
