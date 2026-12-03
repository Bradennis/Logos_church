// Next.js boot hook (AD-10): delegates to the Node-only validator so the Edge
// bundle never sees Node APIs (standard NEXT_RUNTIME split).
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./instrumentation-node')
  }
}
