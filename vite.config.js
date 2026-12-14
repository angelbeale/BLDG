import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Relative paths: works at angelbeale.github.io/BLDG/ and inside the portfolio's iframes.
  base: './',
})
