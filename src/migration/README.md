# migration — register import CLI (AD-18)

First-class CLI module that shares the **same repositories and `mutate()`** as
the app, run locally against a connection string — never a lint-exempt script,
never an app route. Actor: `system:migration:{runId}`; `--dry-run` targets the
disposable staging DB. Empty in Story 1.1; the importer arrives with Epic 9.
