// Node-runtime boot gate, loaded only from instrumentation.ts.
// env.ts throws at module evaluation on any missing/invalid key (fail-fast,
// named keys, no silent defaults). Next would otherwise only log the failure
// and keep a degraded server alive — exit non-zero instead.
try {
  const { env } = await import('@/core/env')
  void env
} catch (error) {
  console.error(error)
  process.exit(1)
}

export {}
