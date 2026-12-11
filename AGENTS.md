# Agent rules

The product is **Ombukeep** (ombukeep.com; this repository started under the
working title "scrapbook"). A private digital
scrapbook for anything worth remembering in pictures, videos and words: a
baby's first year, a wedding, a trip, a pet, a celebration, a life story, a
commemoration. Albums contain pages. Each page has a title, a description,
photos and videos, and its own printable QR code that family and friends can
scan to see the page online.

These rules apply to any AI agent working in this repository. More rules will
be added over time.

## How we work

- Work one small step at a time: propose a short plan first and wait for
  confirmation. Discuss significant decisions before writing code, with
  options and trade-offs, instead of picking silently.
- Record decisions as short ADRs in `docs/adr/` (see `docs/adr/README.md`).
  New ADRs start as **Proposed**. The owner reviews each one, and it is only
  committed once it is **Accepted**. When a change contradicts an accepted
  ADR, write a new ADR that supersedes it rather than editing the old one.
- The plan and the ideas for later live in `docs/roadmap.md`. Keep it current.
- Don't add dependencies without asking.
- Only paid service allowed: the domain. Everything else must run on free
  tiers (see ADR 0002).

## Branches and pull requests

- One branch and one pull request per milestone. Only the very first commit
  went directly to `main`.
- Never merge a pull request yourself; the owner merges.

## Commits

- Commit one coherent piece of work at a time; commits don't have to be tiny.
- After each piece, tell the owner what changed, what to test in the browser
  and how (steps and the expected result).

## Commit messages

- A short subject in the imperative mood, starting with a capitalized verb,
  with no period at the end and about 50 characters or fewer (for example,
  "Add header component").
- No conventional-commit prefixes (`chore:`, `feat:`, `fix:` and so on).
- Add a commit body only when it's needed: leave a blank line after the
  subject, wrap lines at about 72 characters, and explain what changed and
  why, not how.

## Privacy (non-negotiable)

- Everything is private by default. No photo, video, page or album may be
  publicly reachable or guessable. See ADR 0001 for the access model.
- Never commit secrets, photos of real people or real personal data. Demo
  content is fictional, freely licensed, or the owner's own photos of their
  cat, prepared as ADR 0014 describes (no faces, no metadata, nothing
  personal readable).
- Code that touches the database or secrets is marked server-only, so it can
  never end up in the browser bundle.

## Testing

- Write tests as we build, not at a later stage.
- New behaviour comes with tests; every access check (who can see what) must
  have one.
- Key user journeys get end-to-end tests, and every page gets an automated
  accessibility check.
- Don't write tests for simple presentational components.

## Stack and conventions

- Stack: Next.js (App Router), React, TypeScript strict, CSS Modules with CSS
  custom properties for design tokens. The rest of the stack is recorded in
  `docs/adr/`.
- Do not use Tailwind or CSS-in-JS.
- Server Components by default; add `"use client"` only when needed.
- Small, typed components, each with its own CSS Module; no `any`.
- Declare components and functions with `const` arrow functions, not
  `function` declarations.
- Named exports only, except files that Next.js or tooling load through their
  default export (`page`, `layout`, `not-found`, config files, …).
- Name things for what they are, not where they're used (for example
  `MediaItem`, not `GalleryPhoto`).
- Model data so invalid values can't be written: unions, optional fields and
  non-empty tuples instead of free-form strings checked at runtime. Parse
  untrusted input with Zod at the boundaries (forms, URLs, API calls,
  database rows) into those types.
- Prefer event handlers over `useEffect`; use effects only to sync with
  something outside React (for example a browser API) when no user event is
  involved.
- Colocate hooks and helpers with their only consumer; move them to
  `src/hooks/` (or `src/lib/`) once a second area uses them.
- Keep marketing and help copy (landing page, demo explanation) in
  `src/content/`. User content lives in the database. Components own only UI
  labels (headings, link and button text).
- Comments explain why, not what.

## UI and accessibility

- Semantic HTML, keyboard accessible, responsive, supports dark mode.
- Visible focus, sufficient contrast, and alt text for images.
- Respect `prefers-reduced-motion`.
- Keep the README current. This is a portfolio showcase, so it should read well
  to someone who has never seen the project.
