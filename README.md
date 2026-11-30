# Scrapbook

_Working title._ A private digital scrapbook for the moments worth keeping: a
baby's first year, a wedding, a trip, a pet, a celebration or a whole life
story.

> **Status:** early development. The project skeleton is in place (milestone
> M1); albums, pages and uploads are next. See the [roadmap](docs/roadmap.md).

## The idea

You create an **album** and fill it with **pages**. Each page has a title, a
description, photos and videos. Every page also gets its own **QR code** that
you print and stick into a physical scrapbook. When family and friends scan it
with their phone, they see that page's photos and videos online, and nobody
else can.

## Privacy by design

Privacy isn't a setting here; it shapes every decision.

- **A printed QR code is not a key.** It points to a permanent short link on our
  own domain. Seeing the page also needs the album password, or the owner's
  login ([ADR 0001](docs/adr/0001-qr-code-access-model.md)).
- **Location data never leaves the phone.** Photos and videos are processed in
  the browser before upload, so GPS and other hidden data are removed before
  anything is stored ([ADR 0005](docs/adr/0005-photo-processing-storage-and-delivery.md),
  [ADR 0006](docs/adr/0006-video-conversion-storage-and-playback.md)).
- **Nothing is public.** Files live in a private bucket and are only shown
  through short-lived signed links, after an access check.
- **No third parties at viewing time.** Fonts are self-hosted, and accounts live
  in our own database ([ADR 0004](docs/adr/0004-owner-login.md)).

## Tech stack

Every choice below is explained in an Architecture Decision Record in
[`docs/adr`](docs/adr/README.md). The whole project runs on free tiers; the
domain is the only cost ([ADR 0002](docs/adr/0002-free-tier-services-only.md)).

| Area      | Choice                                              | ADR                                                            |
| --------- | --------------------------------------------------- | -------------------------------------------------------------- |
| Framework | Next.js (App Router), React, strict TypeScript      | —                                                              |
| Styling   | CSS Modules, design tokens as CSS custom properties | [0007](docs/adr/0007-styling-and-design-tokens.md)             |
| Hosting   | Vercel                                              | [0002](docs/adr/0002-free-tier-services-only.md)               |
| Database  | Postgres on Neon, with Drizzle                      | [0003](docs/adr/0003-database-and-database-library.md)         |
| Login     | Better Auth, email and password                     | [0004](docs/adr/0004-owner-login.md)                           |
| Photos    | Processed in the browser, stored in Cloudflare R2   | [0005](docs/adr/0005-photo-processing-storage-and-delivery.md) |
| Videos    | Converted in the browser, stored in Cloudflare R2   | [0006](docs/adr/0006-video-conversion-storage-and-playback.md) |
| Testing   | Vitest, Playwright with axe, in Chromium and WebKit | —                                                              |

## Accessibility

- Semantic HTML, full keyboard support, visible focus and a skip link.
- Every colour pairing in every theme meets WCAG AA contrast in light and dark
  mode, enforced by a unit test that reads the design tokens.
- Every page is checked with axe in light and dark mode, in Chromium and WebKit.
- Text sizes follow browser settings, and motion turns off for people who prefer
  reduced motion.

## Running it locally

You need [Node.js 24](https://nodejs.org/) (see `.nvmrc`).

```sh
npm ci
npm run dev
```

Then open <http://localhost:3000>.

To run the browser tests, install the test browsers once:

```sh
npx playwright install chromium webkit
```

No environment variables are needed yet. `.env.example` lists them as they
arrive.

## Commands

| Command            | What it does                                        |
| ------------------ | --------------------------------------------------- |
| `npm run dev`      | Start the development server                        |
| `npm run build`    | Build for production                                |
| `npm start`        | Serve the production build                          |
| `npm run check`    | Type check, lint code and CSS, and check formatting |
| `npm test`         | Run unit tests                                      |
| `npm run test:e2e` | Build, then run browser and accessibility tests     |
| `npm run format`   | Format all files with Prettier                      |

Every pull request runs the checks, unit tests and browser tests on GitHub
Actions.

## Project structure

```
docs/
  adr/            Architecture Decision Records
  roadmap.md      Milestones and ideas for later
e2e/              Browser and accessibility tests (Playwright)
src/
  app/            Routes, layouts and their private components
  components/     Components shared across areas
  content/        Site copy (landing and help text)
  styles/         Reset, design tokens and base styles
```

## How this project is built

The project is built step by step in small milestones, each in its own pull
request. Decisions are written down before code, as short ADRs. The working
rules for contributors, human or AI, are in [`AGENTS.md`](AGENTS.md).
