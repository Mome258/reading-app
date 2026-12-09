import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Text recognition program files, shipped with the app (instead of loading
// them from a CDN) so scanning also works offline. The three engine files
// are variants for different phones; each phone uses only one of them.
// The version is part of the folder name, so after an update the phone loads
// the new files instead of reusing saved old ones.
const version = (pkg: string) =>
  JSON.parse(readFileSync(`node_modules/${pkg}/package.json`, 'utf8')).version as string
const TESSERACT_DIR = `tesseract-${version('tesseract.js')}-core-${version('tesseract.js-core')}`
const TESSERACT_FILES: Record<string, string> = {
  [`${TESSERACT_DIR}/worker.min.js`]: 'node_modules/tesseract.js/dist/worker.min.js',
  [`${TESSERACT_DIR}/tesseract-core-lstm.wasm.js`]: 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
  [`${TESSERACT_DIR}/tesseract-core-simd-lstm.wasm.js`]:
    'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  [`${TESSERACT_DIR}/tesseract-core-relaxedsimd-lstm.wasm.js`]:
    'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
}

// Serves those files while developing and copies them into the published app.
function tesseractFiles(): Plugin {
  return {
    name: 'tesseract-files',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0].replace(/^\//, '') ?? ''
        const source = TESSERACT_FILES[path]
        if (!source) return next()
        res.setHeader('Content-Type', 'text/javascript')
        res.end(readFileSync(source))
      })
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries(TESSERACT_FILES)) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(source) })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ command, isPreview }) => ({
  // Tells the app's code (src/ocr.ts) which folder the files are in.
  define: { __TESSERACT_DIR__: JSON.stringify(TESSERACT_DIR) },
  plugins: [
    react(),
    tesseractFiles(),
    // Offline support: a "service worker" (a small helper the browser keeps
    // running in the background) saves all app files on the device on the
    // first visit, so the app opens and works without internet afterwards.
    // New versions are downloaded in the background and used on the next start.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: false, // we already have public/manifest.webmanifest
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
        // The three engine variants (~4 MB each) are not saved up front:
        globIgnores: ['**/tesseract-*/*.wasm.js'],
        runtimeCaching: [
          {
            // ...instead, the one variant this phone uses is saved on the first scan.
            urlPattern: /\/tesseract-[^/]+\/[^/]+\.wasm\.js$/,
            handler: 'CacheFirst',
            options: { cacheName: 'ocr-engine', expiration: { maxEntries: 3 } },
          },
        ],
      },
    }),
  ],
  // On GitHub Pages the app lives at https://mome258.github.io/reading-app/,
  // so the published version needs that folder name in front of every file.
  base: command === 'build' || isPreview ? '/reading-app/' : '/',
  server: {
    // Makes the dev server reachable from the iPhone on the same Wi-Fi.
    host: true,
  },
}))
