import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 1500,
  },
  server: {
    port: 5173,
    host: true
  },
  test: {
    globals: true,
    environment: 'happy-dom',
    setupFiles: ['./vitest.setup.ts'],
  }
})
