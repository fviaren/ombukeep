# Ombukeep

A private digital scrapbook for the moments worth keeping: a trip, a wedding,
a child growing up, a pet or a whole life story.

**Live at [www.ombukeep.com](https://www.ombukeep.com).** To look around,
sign in as `demo@example.com` with the password `try-the-ombukeep-demo`. The
demo can't add photos or videos, and it's put back as it was every night.

> **Status:** in development, with nine of twelve milestones done. Albums of
> pages with photos can be made together with co-owners and editors, printed
> as QR stickers and shared with passwords, with some pages kept for some
> audiences. Videos are next. See the [roadmap](docs/roadmap.md).

## The idea

You create an **album** and fill it with **pages**. Each page has a title, a
description, photos and videos. Every page also gets its own **QR code** that
you print and stick into a physical scrapbook. When the people you share the
album with scan it with their phone and enter the album's password, they see
that page's photos and videos online. Nobody else can. Some pages can be kept
for some people, such as "Family", who get a password of their own.

## Privacy by design

Privacy isn't a setting here; it shapes every decision.

- **A printed QR code is not a key.** It points to a permanent short link on our
  own domain. Seeing the page also needs one of the album's passwords, or a
  member's login ([ADR 0001](docs/adr/0001-qr-code-access-model.md)).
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

| Area      | Choice                                                                    | ADR                                                            |
| --------- | ------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Framework | Next.js (App Router), React, strict TypeScript                            | —                                                              |
| Styling   | CSS Modules, design tokens as CSS custom properties                       | [0007](docs/adr/0007-styling-and-design-tokens.md)             |
| Look      | Cream and kraft paper, espresso in dark mode; Cormorant Garamond and Jost | [0012](docs/adr/0012-look-and-feel.md)                         |
| Hosting   | Vercel                                                                    | [0002](docs/adr/0002-free-tier-services-only.md)               |
| Database  | Postgres on Neon, with Drizzle                                            | [0003](docs/adr/0003-database-and-database-library.md)         |
| Login     | Better Auth, email and password                                           | [0004](docs/adr/0004-owner-login.md)                           |
| Photos    | Processed in the browser, stored in Cloudflare R2                         | [0005](docs/adr/0005-photo-processing-storage-and-delivery.md) |
| Videos    | Converted in the browser, stored in Cloudflare R2                         | [0006](docs/adr/0006-video-conversion-storage-and-playback.md) |
| Testing   | Vitest, Playwright with axe in Chromium and WebKit, screenshot checks     | —                                                              |

## Accounts

- Email and password, with required email confirmation and password reset.
- Passwords need 12 or more characters and are checked against known data
  breaches; only a short, anonymous fragment of its hash leaves the server.
- Repeated wrong passwords are slowed down, with limits stored in the database
  so they work across serverless functions.
- Sessions last 30 days while in use. The account page lists every device and
  can sign out all the others.
- Messages never reveal whether an email address has an account. Signing up
  with a registered address shows the usual page and emails that address's
  owner instead.
- Password fields have a "Show password" button.

## Albums and pages

- Albums have a title and a description; pages add an optional date.
- Dates are as precise as you know them: an exact day, a month, a season or
  just a year. Seasons follow the southern hemisphere, so "Summer 1987" means
  December to February. The database refuses half-written dates.
- Pages are reordered with "Move up" and "Move down" buttons. The keyboard stays
  on the button and screen readers hear the new position.
- Deleting asks first, on its own page, and says exactly what will be lost.
- An album you don't belong to returns the same 404 as one that doesn't exist.
- Every change goes through a server action that checks the session and
  validates input with Zod, so forms keep working on slow connections.

## QR codes and stickers

- Every page has a permanent short link, such as `/p/k7xq2mbd`. The code is
  random, made of digits and consonants only, so it never spells a word and
  has no look-alike characters. It also works typed in capitals.
- The short link never changes, even when the page is renamed or moved. When
  a page is deleted, its code is kept, says the page is gone, and is never
  given to another page.
- The album's members are taken to the page. Everyone else first sees the same
  "This album is private" screen for every code, without any title, so a
  photographed sticker reveals nothing.
- QR codes are drawn on the server as SVG, with enough error correction to
  survive a scratched sticker.
- A sticker sheet per album prints on A4 or US Letter, with regular or small
  stickers, cut lines and a label under each code. The screen shows each sheet
  at real size, scaled down on phones. Printing leaves out everything else on
  the screen, and always prints on white.

## Sharing with visitors

- The owner sets a password for everyone the album is shared with. Visitors
  enter it once on each device, and unlocking one page unlocks the album
  ([ADR 0001](docs/adr/0001-qr-code-access-model.md)).
- Owners can add audiences, such as "Family", each with its own password,
  and keep pages for chosen audiences
  ([ADR 0011](docs/adr/0011-audiences.md)). A device that enters several
  passwords sees the pages of all of them. A page whose audiences are all
  deleted stays hidden: access fails closed, never open.
- A wrong password, an album without a password and a page this device's
  audiences can't see all get the same answer, so the screen never reveals
  anything about the album. Visitors never see audience names.
- Passwords are stored as argon2id hashes, and a guess is checked against
  every audience's password, so the answer takes the same time whichever
  matches. A device that enters one gets a random token in a cookie scripts
  can't read, and the database keeps only a hash of that token. Access lasts
  a year.
- Wrong guesses are limited per address and per album, with limits stored in
  the database. The per-album limit is much higher, so one person guessing
  can't lock everyone else out.
- The owner sees how many devices each password has opened and can sign them
  all out. Changing or removing a password signs out the devices that used
  it, and only those. A visitor can make a borrowed phone forget the album.
- Visitors move between pages and the album's contents using short links only,
  and can't reach any editing screen. Members can preview exactly what each
  audience sees.

## Photos

- Photos are turned upright, resized to three sizes and stripped of every
  bit of metadata in the browser, before they leave the device. A test
  checks that a file with location data is refused
  ([ADR 0005](docs/adr/0005-photo-processing-storage-and-delivery.md),
  [ADR 0017](docs/adr/0017-upload-details.md)).
- Files go straight from the browser to storage through links that are
  locked to one file, its type and its size, and expire after 10 minutes.
  The server then checks each file before the photo is shown to anyone.
- Every photo lives under a random path, and is only reachable through a
  signed link made after the access check. A screen left open past a link's
  lifetime fetches fresh ones
  ([ADR 0016](docs/adr/0016-signing-storage-links-and-retrying-deletes.md)).
- Visitors see a page's photos in rows that keep each photo's shape, and a
  full-screen viewer that works with a keyboard, a screen reader and swipes
  ([ADR 0015](docs/adr/0015-photo-screens.md)). Members add alt text,
  captions and dates, and choose the cover photos.
- A daily cleanup removes uploads that were never finished, retries files
  that couldn't be deleted, and puts the demo back as it was
  ([ADR 0020](docs/adr/0020-demo-photos-and-daily-reset.md)).

## Videos

- Videos are converted in the browser, in a Web Worker, to H.264 MP4 at up
  to 720p, with [Mediabunny](https://mediabunny.dev) and the browser's own
  encoders. The result is a new file, so the location and everything else
  the phone wrote stays on the device
  ([ADR 0006](docs/adr/0006-video-conversion-storage-and-playback.md)).
- They upload in parts. A dropped connection repeats one part, not the whole
  video, and expired links are renewed.
- The server reads the start of every stored video, box by box, and refuses
  any that isn't a plain MP4 within the limits or that holds metadata.
- A video can be up to 10 minutes long. A minute takes about 20 MB, so an
  account's 1 GB holds roughly 45 minutes of video
  ([ADR 0021](docs/adr/0021-video-details.md)).
- Playwright's own browsers can't encode H.264, so one set of tests converts
  real videos in an installed Chrome or Edge.

## Members and roles

- An album can have several owners and editors
  ([ADR 0010](docs/adr/0010-album-members-and-roles.md)). Editors change the
  album, its pages and stickers; owners can also manage sharing and members,
  and delete the album. An album always keeps at least one owner.
- Owners invite people by email, and can copy the link to send it another
  way. A link works for 7 days, once, and only for someone signed in with the
  invited address, so a forwarded link is useless. Joining takes a click, so
  chat apps that open links for previews can't accept an invitation.
- Before signing in, an invitation shows nothing about the album. Someone
  signed in with another address sees only a masked hint of the invited one.
- Each account can send 20 invitations a day. The public demo account can't
  send any.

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

Then open <http://localhost:3000>. Nothing else is needed: no accounts, no
settings, no internet connection
([ADR 0008](docs/adr/0008-pglite-for-development-and-tests.md)).

- **Database:** locally, the app runs on [PGlite](https://pglite.dev), a real
  Postgres inside the Node.js process. Its data lives in
  `node_modules/.cache/scrapbook-pglite`, so `npm ci` starts you fresh.
  Migrations run automatically on start.
- **Emails:** confirmation and password reset links are printed in the
  terminal where the app runs.
- **Demo account:** sign in as `demo@example.com` with the password
  `try-the-ombukeep-demo` to see two albums of photos of Fluffy, the
  owner's cat ([ADR 0014](docs/adr/0014-demo-photos-of-the-owners-cat.md)).
  "Life with Fluffy" opens for visitors with `fluffy fits in every box`, and
  its Family page with `fluffy wears a bow tie`. The demo can't add photos or videos.
- **Photos:** stored in `node_modules/.cache/scrapbook-photos`, served
  through signed links like the real storage.
- **Settings:** `.env.example` lists every setting, with what it does. Copy it
  to `.env.local` to change any of them.

To run the browser tests, install the test browsers once:

```sh
npx playwright install chromium webkit
```

Converting videos is tested in an installed Edge, or in Chrome on GitHub.

Only one app server can use the local database at a time. Stop `npm run dev`
before running `npm ci`.

## Deploying

The live site and pull-request previews run on Vercel with a Neon database.
Neon is added through Vercel's marketplace, which sets `DATABASE_URL` and gives
every preview its own copy of the database. Migrations run during the Vercel
build (`npm run vercel-build`). Deployed sites also need `BETTER_AUTH_SECRET`
and `RESEND_API_KEY`, and production needs `BETTER_AUTH_URL`; the app refuses
to start without them. `BETTER_AUTH_URL` is also the address printed in every
QR code, so it must be the final domain before anyone prints stickers.

Photos need a private Cloudflare R2 bucket: set `R2_ACCOUNT_ID`,
`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_BUCKET`. Previews use a
bucket of their own, because they get a copy of the production database: a
photo deleted in a preview must not delete the live site's file. Each
bucket's CORS policy allows `PUT` with a `content-type` header from the sites
that upload to it. The daily cleanup
in `vercel.json` runs only once `CRON_SECRET` is set to a long random value.

## Commands

| Command               | What it does                                        |
| --------------------- | --------------------------------------------------- |
| `npm run dev`         | Start the development server                        |
| `npm run build`       | Build for production                                |
| `npm start`           | Serve the production build                          |
| `npm run check`       | Type check, lint code and CSS, and check formatting |
| `npm test`            | Run unit tests                                      |
| `npm run test:e2e`    | Build, then run browser and accessibility tests     |
| `npm run format`      | Format all files with Prettier                      |
| `npm run db:generate` | Create a migration after changing the schema        |
| `npm run db:migrate`  | Apply migrations to the database in `DATABASE_URL`  |

Every pull request runs the checks, unit tests and browser tests on GitHub
Actions.

## Project structure

```
docs/
  adr/            Architecture Decision Records
  roadmap.md      Milestones and ideas for later
drizzle/          SQL migrations, generated from the schema
e2e/              Browser and accessibility tests (Playwright)
src/
  app/            Routes, layouts and their private components
  components/     Components shared across areas
  content/        Site copy and the fictional demo content
  lib/            Code shared by the browser and the server
  server/         Server-only code: database, login, emails, queries
  styles/         Reset, design tokens and base styles
  test/           Helpers for unit tests
```

Code in `src/server` imports `server-only`, so it can never end up in the
browser. Queries for an album's data need an `AlbumMembership`, which only
the membership check can produce from a verified session, and owner-only
actions need an owner's: forgetting the check, or checking for the wrong
role, is a type error, not a data leak.

## How this project is built

The project is built step by step in small milestones, each in its own pull
request. Decisions are written down before code, as short ADRs. I build it
with Claude, Anthropic's AI model, as a pair programmer; the working rules
for contributors, human or AI, are in [`AGENTS.md`](AGENTS.md).

The project started in a private repository, so commit messages such as
"Merge pull request #9" refer to pull requests that aren't public.

## Copyright

© 2026 Felicitas Viarenghi. All rights reserved. The code is public so it can
be read; it isn't licensed for reuse. The photos of Fluffy are the author's
own and may not be reused.

Videos are converted with [Mediabunny](https://github.com/Vanilagy/mediabunny)
by Vanilagy and contributors, used unmodified under the Mozilla Public License
2.0.
