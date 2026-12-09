import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Makes the dev server reachable from the iPhone on the same Wi-Fi.
    host: true,
  },
})
