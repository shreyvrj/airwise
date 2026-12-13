import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  // The exported demo serves local JSON, even when the development API is stopped.
  preview: { proxy: {} },
  server: {
    proxy: { '/api': 'http://127.0.0.1:8134' },
  },
})
