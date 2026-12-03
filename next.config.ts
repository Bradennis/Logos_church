import type { NextConfig } from 'next'
// Explicit .ts extension so `node --experimental-strip-types next.config.ts`
// can evaluate this file directly (boot fail-fast test, src/core/boot-env.test.ts).
import { loadEnv } from './src/core/env.ts'

// Boot-time fail-fast (AD-10): next.config.ts is evaluated by `next build`,
// `next dev` and `next start` after .env files load, so validating here makes a
// missing/invalid var a non-zero failure of every entry point, deploys included.
// loadEnv throws naming every offending key — no silent defaults.
loadEnv()

// Cache Components from day 1 (AD-10): cacheComponents is an opt-in flag, not
// the new-app default. Next 16.4 pairs it with Partial Prefetching — new
// projects enable both (build warns otherwise).
const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
}

export default nextConfig
