# 0008. PGlite for local development and tests

- **Status**: Accepted
- **Date**: 2026-11-30
- **Supersedes**: the parts of ADR 0003 about development and end-to-end tests

## Context

ADR 0003 planned for development and end-to-end tests to run against a Neon
development branch. In practice that means:

- a Neon account before anyone can run the app
- internet access while developing
- a Neon API key stored as a GitHub secret

The browser tests on GitHub would also create and delete a Neon branch on
every run.

PGlite, already chosen for unit tests in ADR 0003, is a real Postgres that
runs inside the Node.js process. It can run the whole app, not only unit tests.

## Decision

1. **The database is chosen by one setting.** When `DATABASE_URL` is set, the
   app uses Neon through its serverless driver. When it isn't set, the app uses
   PGlite, stored in a local folder.
2. **PGlite for local development.** `npm run dev` works right after
   `npm ci`, offline, with no accounts or settings. Migrations are applied
   automatically when the server starts.
3. **PGlite for all automated tests.** Unit tests use an in-memory database.
   Browser tests run the production build on a fresh PGlite folder, both
   locally and on GitHub. No secrets are needed.
4. **Neon for everything deployed.** Vercel previews (each with its own Neon
   branch through the Vercel–Neon integration) and the live site use Neon.
   Migrations run with drizzle-kit as part of the Vercel build.

Everything else in ADR 0003 stands: Postgres, Drizzle, SQL migrations,
random UUIDs and owner-scoped queries.

## Alternatives considered

- **A Neon branch, as ADR 0003 planned.** Closest to production, but it needs
  an account, internet and a secret before anything runs, and it adds a
  network dependency to every test run.
- **Postgres in Docker.** Already ruled out in ADR 0003: heavy on Windows.

## Consequences

- New contributors, including portfolio visitors who clone the repository, can
  run the app with no setup.
- Tests are faster and work offline.
- Real Neon is exercised only on Vercel previews. A Neon-specific problem
  would show up there, not in the automated tests. Each pull request's
  preview has to be checked before merging.
- Neon's HTTP driver doesn't support multi-step transactions, while PGlite
  does. Code must not rely on transactions unless both drivers support them.
- PGlite allows only one process per data folder. Development and browser
  tests use separate folders.
