import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  build: {
    // Chrome MV3 only runs on modern Chromium — skip legacy transpilation overhead
    target: 'esnext',
    rollupOptions: {
      input: {
        index: 'index.html',
        picker: 'picker.html',
      },
    },
  },
})
