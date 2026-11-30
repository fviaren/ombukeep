# 0003. Database and database library

- **Status**: Accepted
- **Date**: 2026-11-29

## Context

The app stores accounts, albums, pages, media items (the files themselves
live in R2, see ADR 0002), short links and access grants (ADR 0001). This data
is small, connected, and must never be mixed up between accounts. One wrong
query could show one family's album to another.

Forces:

- **Relational data.** An account owns albums, an album has pages in a set
  order, a page has media items, a page has a short link, an album has access
  grants. Relationships and constraints matter more than raw speed.
- **Serverless hosting.** On Vercel, every request may run in a fresh
  function. Classic database connections are slow to open and limited in
  number, so the database must be reachable in a serverless-friendly way.
- **Types end to end.** Strict TypeScript should cover queries too, so a
  renamed column breaks the build instead of a page.
- **Safe changes.** The schema will change at every milestone. Changes must
  be versioned, reviewable in pull requests and repeatable.
- **Free tier only** (ADR 0002), and nothing heavy to install on a Windows
  laptop.

## Decision

1. **Postgres on Neon (free plan).** One Neon project with separate
   databases (branches) for production, development and pull-request
   previews, as far as the free plan allows.
2. **Drizzle ORM** for the schema and queries. The schema is written in
   TypeScript, and query results are typed from it.
3. **Migrations with drizzle-kit**, generated as plain SQL files and
   committed with the code, so every schema change is visible in its pull
   request. They are applied as a deployment step, never by hand in
   production.
4. **Serverless driver.** Queries go through Neon's serverless driver, which
   talks to the database over HTTP or WebSockets instead of long-lived
   connections.
5. **IDs and ownership rules:**
   - Primary keys are random UUIDs, never counting numbers, so IDs reveal
     nothing about how many albums or pages exist.
   - Every table that holds user content can be traced to its owner's
     account. Queries for owner data always filter by the signed-in account,
     through one shared helper rather than ad hoc conditions.
   - The database enforces what it can: foreign keys, `NOT NULL`, unique
     short-link codes, and checks on allowed values.
6. **Tests without Docker.** Database tests run against PGlite, a real
   Postgres engine that runs inside the test process, with the same
   migrations applied. A few end-to-end tests run against a Neon development
   branch.
7. **Timestamps in UTC.** Dates that people enter, such as a page's "Summer
   1987", are a separate type, to be designed in M3.

New dependencies this ADR asks for: `drizzle-orm`, `drizzle-kit`,
`@neondatabase/serverless`, and `@electric-sql/pglite` for tests.

## Alternatives considered

- **Prisma.** Mature, well documented, with a friendly schema language and
  tooling. It adds a separate schema file and a generated client, and has
  historically been heavier in serverless functions. Drizzle stays closer to
  SQL, which keeps the queries easy to read in a portfolio. Both would work.
- **Kysely or plain SQL.** Fine-grained control and light, but we'd build
  schema management and migrations ourselves.
- **SQLite (for example Turso).** Simple and has a generous free tier, but
  Postgres has stronger types and constraints, Neon's preview branches, and
  is the more widely recognised choice.
- **Supabase.** Ruled out in ADR 0002: it bundles features we don't use, and
  it pauses idle free projects.
- **Local Postgres in Docker for development and tests.** The most common
  setup, but Docker on Windows is heavy to install and run. PGlite and Neon
  branches cover the same needs.

## Consequences

- Queries and results are typed from one schema, so many mistakes become
  build errors.
- Schema changes are plain SQL in pull requests, easy to review and to
  explain in the README.
- Developing needs an internet connection to reach Neon. Tests don't.
- PGlite is very close to Neon's Postgres but not identical. Anything that
  depends on the hosting itself, such as connection behaviour, is covered by
  the end-to-end tests instead.
- The free plan's storage and compute limits are small. That is fine because
  photos and videos are not stored in the database.
- Owner checks rely on a shared query helper and on tests, not on database
  row-level security. Row-level security could be added later as a second
  layer of protection, in a new ADR.
