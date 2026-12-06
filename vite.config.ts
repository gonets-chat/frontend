import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// The API usually runs on :8000; API_TARGET points the dev proxy elsewhere when that port is taken.
const api = process.env.API_TARGET ?? 'http://localhost:8000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/auth': api,
      // Not a bare prefix: it would also catch /chat-wallpaper.webp.
      '^/chat(/|$)': api,
      '/users': api,
      '/feed': api,
      '/posts': api,
      // The page is /admin; only what is under /admin/ is the API.
      '^/admin/': api,
      '/ws': {
        target: api.replace(/^http/, 'ws'),
        ws: true,
      },
    },
  },
})
