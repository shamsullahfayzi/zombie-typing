import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(),tailwindcss() ],
  // the leaderboard server, started with `npm run api`
  server: { proxy: { '/api': 'http://localhost:8787' } },
})
