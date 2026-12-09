// All text recognition (OCR) lives in this file, so we can swap the engine
// later without touching the rest of the app.
//
// Engine: Tesseract.js – free, open source, runs entirely on the device.
// The photo never leaves the phone. The first time, the browser downloads the
// recognition program and the English + German language data (a few MB) from
// a free CDN; after that they're cached and it also works offline.

import { createWorker, type Worker } from 'tesseract.js'

export type OcrProgress = { stage: 'loading' | 'reading'; percent: number }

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

/** Recognises the text in a photo of a book page. */
export async function recognizeText(
  image: Blob,
  onProgress?: (p: OcrProgress) => void,
): Promise<string> {
  reportProgress = onProgress ?? null
  try {
    const worker = await getWorker()
    const prepared = await prepareImage(image)
    const { data } = await worker.recognize(prepared)
    return tidy(data.text)
  } finally {
    reportProgress = null
  }
}

// iPhone photos are ~12 megapixels. Scaling down to 2000px on the long side
// makes recognition several times faster without losing accuracy for book text.
async function prepareImage(image: Blob): Promise<Blob> {
  const MAX = 2000
  const bitmap = await createImageBitmap(image) // also applies photo rotation
  const scale = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height))
  if (scale === 1) {
    bitmap.close()
    return image
  }
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read photo'))), 'image/jpeg', 0.92),
  )
}

// Book lines are broken by the page width, not by meaning. Join lines into
// flowing paragraphs, repair words split with a hyphen at the line end, and
// keep empty lines as paragraph breaks.
function tidy(text: string): string {
  return text
    .split(/\n\s*\n/)
    .map((para) =>
      para
        .replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2')
        .replace(/\s*\n\s*/g, ' ')
        .trim(),
    )
    .filter(Boolean)
    .join('\n\n')
}
