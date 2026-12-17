// Story 1.3 — Playwright harness config. The suite crawls a FRESH production
// build (AD-10 AC): webServer runs `next build && next start` itself, and
// `reuseExistingServer: false` is UNCONDITIONAL — a stray dev/stale server on
// :3000 must fail loudly, never be silently crawled (a reuse would prove
// nothing about the production build). Chromium only per the spine stack pin.
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  // The crawl is a handful of HTTP probes; generous headroom for a cold
  // first-run build is on the webServer timeout, not here.
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  projects: [
    {
      // Chromium only (spine stack pin). The AD-10 crawl itself is API-only
      // (APIRequestContext, maxRedirects: 0); the engine matters for the
      // 129-interaction fidelity run that grows per epic, completes 9.5.
      name: 'chromium',
    },
  ],
  webServer: {
    // Bare `next`, not `pnpm exec next`: pnpm puts node_modules/.bin on the
    // PATH of everything it runs (this script included), so the binary
    // resolves in the webServer shell — and the command stays shell-portable
    // without assuming pnpm is on the child PATH (corepack doesn't shim it).
    command: 'next build && next start',
    url: 'http://localhost:3000',
    reuseExistingServer: false,
    // Build + boot on a cold runner; ≥180s per the spec.
    timeout: 300_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
})
