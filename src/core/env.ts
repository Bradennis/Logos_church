import { z } from 'zod'

// Boot-time environment contract (AD-10 / epic context): fail-fast with every
// offending key named — no silent defaults. instrumentation.ts imports this at
// server start; keep this module side-effect-light beyond the parse itself.
export const envSchema = z.object({
  ASSEMBLY_ID: z.string().min(1),
  // Scheme-prefixed so a wrong-transport typo fails at boot, not at first
  // connect. A database path segment is required (…/dbname): the app derives
  // its database name from the URI, and a bare host is always a mistake.
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, {
      message: 'must start with mongodb:// or mongodb+srv://',
    })
    .refine((uri) => /^mongodb(\+srv)?:\/\/[^/?#]+\/[^/?#]+(\?[^#]*)?$/.test(uri), {
      message:
        'must include a database path segment (e.g. mongodb://localhost:27017/logos_chm or mongodb+srv://…/logos_chm?…)',
    }),
  BETTER_AUTH_SECRET: z.string().min(32),
  AUTH_URL: z.url(),
})

export type Env = z.infer<typeof envSchema>

export function loadEnv(raw: Record<string, string | undefined> = process.env): Env {
  const parsed = envSchema.safeParse(raw)
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ')
    throw new Error(`Invalid environment — refusing to start. ${details}`)
  }
  return parsed.data
}

// Parsed once per process; touching `env` (or importing this module) is the gate.
export const env: Env = loadEnv()
