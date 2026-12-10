# 0020. Demo photos, uploads and a daily reset

- **Status**: Accepted
- **Date**: 2026-12-09
- **Supersedes**: in ADR 0014, decision 2, the size of the demo photos

## Context

ADR 0014 chose the owner's photos of Fluffy for the demo. Putting them in the
demo raised three questions.

- **Size.** ADR 0014 says the photos are resized to 1600 pixels on the long
  side. They were saved at 1040 pixels, which keeps the repository small and
  is enough for a demo on any screen.
- **Uploads.** The demo's email and password are public, so anyone can sign
  in to it. Without a limit, strangers could upload any images to our free
  storage, and they would stay there. The demo already can't send
  invitations, for the same reason (ADR 0010).
- **Wear.** People trying the demo can rename, reorder and delete its pages
  and photos. Nothing puts them back, so the demo slowly falls apart for the
  next person.

A daily cleanup was already planned (ADR 0013, ADR 0016) to remove abandoned
uploads and retry failed deletes.

## Decision

1. **The demo photos are 1040 pixels on the long side**, prepared otherwise
   as ADR 0014 says. Each file is stored once for every size (thumbnail,
   medium, large), since they are smaller than the large size already; the
   server never resizes a photo.
2. **The demo can't add photos.** The server refuses uploads from the demo
   account, and the photo screen shows a note with a link to sign up where
   the drop area would be.
3. **The daily cleanup puts the demo back.** Once a day it deletes the demo's
   albums, with their files, and creates them again from `src/content/demo.ts`.
   Everything else in the demo keeps working: editing, reordering, deleting,
   sharing and previewing.
4. **The cleanup is one Vercel cron job,** free on the Hobby plan. It removes
   uploads still pending after a day, retries file deletes, and resets the
   demo. Each part runs even if another fails. Its route only answers
   requests carrying the project's `CRON_SECRET`, and refuses everything
   until that secret is set.
5. **Every demo photo is checked again before it's used.** The check found
   a shipping label and a barcode on `packing-3.jpg`, so both were blurred
   before it joined the demo.

## Alternatives considered

- **Uploads allowed, wiped every night.** Closer to the real thing, but
  strangers' images would sit in our storage, behind our domain, for up to a
  day.
- **No reset.** Simpler, but one visitor deleting pages spoils the demo for
  everyone after them.
- **Making the demo read-only.** Safe, but then the demo can't show how
  editing works, which is most of what an owner does.
- **Resizing the demo photos on the server.** Would give real thumbnails, but
  needs an image library, a new dependency, for a few files that are already
  small.

## Consequences

- The demo always looks as designed by the next morning.
- Someone trying the demo sees how uploads work only from the note; trying
  them needs an account.
- Thumbnails in the demo are the full 1040-pixel files, a little heavier than
  real thumbnails.
- The cleanup needs `CRON_SECRET` in Vercel before it runs.
- A reset that fails halfway leaves the demo incomplete until the next day's
  run.
