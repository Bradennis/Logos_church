// Assigns unconditionally: a developer shell exporting these keys with
// arbitrary/invalid values would otherwise break test collection before any
// test runs (src/core/env.ts parses the process env at import). The fail-fast
// tests call loadEnv() with explicit raw objects and are unaffected.
// ASSEMBLY_ID carries the Assembly's unique code slug (spec 1.8) — the
// placeholder must match ^[A-Z0-9-]{3,20}$ or the resolver's schema
// validation (core/assembly) refuses it.
process.env.ASSEMBLY_ID = 'ASSEMBLY-TEST'
process.env.MONGODB_URI = 'mongodb://localhost:27017/logos-chm-test'
process.env.BETTER_AUTH_SECRET = 'test-secret-value-not-a-real-one-32+'
process.env.AUTH_URL = 'http://localhost:3000'
