# 0014. Demo photos of the owner's cat

- **Status**: Accepted
- **Date**: 2026-12-06
- **Supersedes**: in ADR 0013, decision 10, that demo photos are freely
  licensed photos with a credits file

## Context

ADR 0013 planned real photos under CC0 or the Unsplash licence for the demo.
A search found good ones, but they show different dogs, so "Biscuit" would
look like a different puppy on every page. The owner has many photos of their
own cat, Fluffy, taken at home, at work, in the garden and while travelling.
They own them, so no licence or credits are needed, and one animal makes the
demo feel like a real scrapbook.

The repository and the demo are public, and AGENTS.md says never to commit
real personal photos. That rule protects people's privacy: faces, homes,
locations and personal data. A pet's photos, prepared with care, don't put
anyone at risk.

## Decision

1. **The demo uses the owner's photos of Fluffy,** in two albums: "Life with
   Fluffy" and "Fluffy's big trip". They replace Biscuit and the planned
   stock photos.
2. **Each photo is prepared before it's committed.**
   - Resized to 1600 pixels on the long side, turned upright, and saved as a
     new JPEG with no metadata: no location, dates, device or colour profile.
   - No faces. Photos with part of a face are left out, not blurred.
   - Anything readable that's personal is blurred: laptop screens, shipping
     labels, barcodes.
   - The owner's own hands and arms may appear.
   - The originals stay outside the repository.
3. **A test checks every demo photo** and fails if one has metadata.
4. **The photos are not open licence.** They belong to the owner, all rights
   reserved, for this demo only. A note in `demo/photos/` says so.
5. **AGENTS.md is reworded:** no real photos of people, and no personal data;
   demo content is fictional, freely licensed, or the owner's own photos
   prepared as above.
6. **The demo copy changes with it:** album titles, page titles and
   descriptions, and the demo passwords.

## Alternatives considered

- **Freely licensed stock photos (ADR 0013).** No privacy questions, but a
  different dog on every page, and a credits file to keep.
- **Blurring faces.** It still shows a person, and blurs can sometimes be
  undone or recognised from context. Leaving those photos out is simpler.
- **A made-up name for the cat.** A pet's name is a common security question.
  Fluffy's name is already public on the owner's website, so a made-up name
  adds nothing.

## Consequences

- The demo looks like one real scrapbook, with one animal throughout.
- Every new demo photo needs the same preparation and review; the metadata
  test catches the step that's easiest to forget.
- The repository grows by about 10 MB of photos.
- Someone forking the project can't reuse the demo photos; they bring their
  own.
