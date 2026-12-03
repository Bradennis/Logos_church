// Provides defaults so importing src/core/env.ts under test doesn't trip the
// boot gate; the fail-fast tests below call loadEnv() with explicit raw objects.
process.env.ASSEMBLY_ID ??= 'assembly-test'
process.env.MONGODB_URI ??= 'mongodb://localhost:27017/logos-chm-test'
process.env.BETTER_AUTH_SECRET ??= 'test-secret-value-not-a-real-one-32+'
process.env.AUTH_URL ??= 'http://localhost:3000'
