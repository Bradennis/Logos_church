# Deferred work

- source_spec: `_bmad-output/implementation-artifacts/spec-1-1-greenfield-scaffold-with-design-tokens-and-architecture-boundaries.md`
  summary: Enforce the AD-2 rule that app/** may import only actions/queries/components from features (no service/model internals) via an eslint zone.
  evidence: Story 1.1 AC named only the core->feature and feature->feature zones; app code imports no feature modules yet. The zone's except-patterns (actions/queries/components roots and deep paths) should be designed with the first real app->feature consumer in stories 1.2/1.4 to avoid a wrong guard.
- source_spec: `_bmad-output/implementation-artifacts/spec-1-1-greenfield-scaffold-with-design-tokens-and-architecture-boundaries.md`
  summary: Add a human-facing root README (setup: corepack pnpm, copy .env.example to .env.local, pnpm dev/build/lint/test; owner deploy path).
  evidence: The repo now ships an app but onboarding lives only in the agent-facing AGENTS.md block and the spec's deferred deploy checklist; the owner needs the same steps in human prose. Exceeds story 1.1 intent; cheap to add with the first deploy work.
