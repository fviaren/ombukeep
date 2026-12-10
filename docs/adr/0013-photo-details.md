# 0013. Photo details

- **Status**: Accepted
- **Date**: 2026-12-06
- **Supersedes**: in ADR 0005, decision 1, that a HEIC decoder is loaded in
  browsers that can't read HEIC

## Context

ADR 0005 decided how photos are processed in the browser, stored in R2 and
delivered with short-lived signed links. It left some details for the
photos milestone (then M6, now M8): HEIC files, the experience of adding
descriptions, and how cleanup runs. Since then, albums gained members (ADR 0010) and audiences (ADR 0011), and the look was chosen (ADR 0012). Local
development and tests run on PGlite (ADR 0008), but there's no local R2.

## Decision

1. **No HEIC decoder for now.**
   - The upload button asks for JPEG, PNG or WebP. iPhones then convert
     HEIC photos to JPEG themselves when a photo is picked, and Safari on a
     Mac reads HEIC natively.
   - A HEIC file the browser can't read gets a clear message on how to save
     it as JPEG, and the rest of the batch carries on.
   - We add a decoder only if this turns out to matter in practice.
2. **Local storage stands in for R2 in development and tests.**
   - All storage goes through one server-only module: sign an upload, sign a
     download, read the first bytes of a file, delete a file.
   - In production it talks to R2 with the AWS SDK packages approved in ADR
     0005, and the bucket only accepts uploads from our own sites.
   - Without R2 settings, it uses a folder on disk (like PGlite's data). Two
     development-only routes accept uploads and serve files, each checking a
     signed, expiring link like R2's. They refuse to run in production.
   - The browser follows the same flow either way, so the tests cover the
     real code path.
3. **Who can do what.**
   - Owners and editors add, describe, reorder and delete photos, and
     choose covers (ADR 0010).
   - A visitor gets signed links only for photos on pages their audiences
     may see (ADR 0011). Each link is signed after that check, never before.
4. **Descriptions are encouraged, not required.**
   - Each photo has optional alt text and an optional caption.
   - A photo without alt text is described to screen readers as "Photo 3 of
     8 from First beach day" until someone writes one.
   - On the page screen, members see which photos have no alt text, and how
     many.
   - The file's name is never stored or shown.
5. **Dates come from the photo.** The capture date fills in each photo's
   date. Members can change or clear it. The date is kept as data only,
   never in the file (ADR 0005).
6. **Covers.**
   - A page's cover is the photo members chose, else its first photo.
   - The album's cover is a page cover members chose, else the first page's.
   - A visitor sees the album's cover only if they may see its page;
     otherwise they see the first page they may see. A cover never reveals a
     page that's hidden from them.
7. **Order.** Photos keep the order members give them on the page, changed
   with "Move earlier" and "Move later" buttons, like pages. Drag and drop
   comes later (`docs/roadmap.md`).
8. **Limits.**
   - Storage counts against the account that uploaded the photo: 1 GB
     each, as in ADR 0002.
   - At most 25 MB and 60 megapixels per original photo (ADR 0005), up to
     200 photos per page, and three uploads at a time.
9. **Cleanup runs once a day.**
   - A Vercel cron job (free on the Hobby plan) deletes uploads still
     pending after a day, with their files.
   - Its route only answers requests carrying a secret that Vercel sends.
   - Deleting a photo, page or album removes its files right away (ADR
     0005).
10. **Demo photos are freely licensed.**
    - Real photos under CC0 or the Unsplash licence, with no people's faces,
      kept in the repository with a credits file.
    - The demo seed processes and uploads them like any other photo, so they
      are as private as everyone else's.

No new dependencies beyond those approved in ADR 0005.

## Alternatives considered

- **A HEIC decoder (built on libheif, about 1.5 MB).** It would work in
  every browser, but it's a large dependency with an LGPL licence, for a
  case the iPhone already handles in most uploads.
- **MinIO or another S3-compatible server locally.** Closer to R2, but it
  needs Docker or a separate install for every contributor and every test
  run.
- **Required alt text.** It pushes people to type "photo" just to get past
  the form, which helps no one.
- **Using the file name as alt text.** It's usually meaningless
  (`IMG_2034.jpg`) and can contain names or dates.
- **Counting storage against the album's owners.** Fairer to editors' own
  quotas, but an editor could fill an owner's quota without the owner
  knowing.
- **Cleanup only when someone uploads again.** No scheduler needed, but
  files from someone who never comes back would stay forever.

## Consequences

- Development and tests need no cloud account; production needs an R2
  bucket and its keys in Vercel.
- Photos from Chrome or Firefox in HEIC format need a manual step.
- The storage module and the access checks are security-critical. Tests
  cover them: an upload that still contains metadata, a wrong file type, an
  oversized file, a visitor without access, and an expired or tampered
  link.
- A cover depends on who's looking, so it's computed for each visitor, not
  stored for the album.
