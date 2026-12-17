import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Mirror tsconfig's "@/*" → "./src/*" so tests can import through the same
  // alias the app uses (root proxy.ts imports '@/core/auth/guard.ts'; its
  // wiring test lives in src/core/auth/). Test infra only — no app change.
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['vitest.setup.ts'],
    // The first ESLint call pays flat-config + resolver cold-start costs.
    testTimeout: 30_000,
  },
})
