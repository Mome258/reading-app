import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command, isPreview }) => ({
  plugins: [react()],
  // On GitHub Pages the app lives at https://mome258.github.io/reading-app/,
  // so the published version needs that folder name in front of every file.
  base: command === 'build' || isPreview ? '/reading-app/' : '/',
  server: {
    // Makes the dev server reachable from the iPhone on the same Wi-Fi.
    host: true,
  },
}))
