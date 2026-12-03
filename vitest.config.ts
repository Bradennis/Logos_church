import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['vitest.setup.ts'],
    // The first ESLint call pays flat-config + resolver cold-start costs.
    testTimeout: 30_000,
  },
})
