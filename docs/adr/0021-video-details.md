# 0021. Video details

- **Status**: Accepted
- **Date**: 2026-12-11

## Context

ADR 0006 decided how videos are converted, stored and played: in the
browser with Mediabunny, as 720p MP4 without metadata, with a poster image,
uploads in parts, the browser's own player, and limits of 10 minutes and
500 MB per original. Planning M9 left questions it doesn't answer:

- **Mixing.** A page shows photos in an order the owner chooses, with cover
  photos for the album's contents (ADR 0013, ADR 0015). Videos have to fit
  into that order and those covers. A page with only videos must not look
  empty.
- **Telling them apart.** Owners, editors and visitors need to see at a
  glance which thumbnails are videos.
- **Long videos.** Recordings of 30 to 45 minutes would be welcome, such as a
  whole speech. At about 20 MB per minute, one would take most of an
  account's 1 GB, a large share of the site's free 10 GB, and as long to
  convert on a phone as to watch.
- **The player.** Video.js 10, stable since October 2026, is a small,
  styleable player that would also play audio later. The browser's own
  player needs no dependency.
- **Going live.** The site is public now. Every pull request must leave
  production working on its own, including while Vercel switches from the
  old version to the new one, after the database has already changed.

## Decision

1. **Photos and videos are one list of media items.** The `photos` table
   becomes `media_items`, with a `kind` (photo or video). Videos add their
   duration, their poster and the recorded date. Checks in the database
   make each kind's fields required for that kind only. One list gives one
   order per page, one cover choice, one viewer, one storage total and one
   cleanup.
2. **Limits:** 10 minutes per video and 500 MB per original (ADR 0006).
   A page holds up to 200 media items, photos and videos together. Photos
   and videos count against the same storage of the person who added them.
   There is no separate album limit: the storage limit already bounds it.
3. **A video's poster can be a cover,** on the album's sheets and in the
   album's contents, the same as a photo.
4. **Videos are marked everywhere.** Every video thumbnail, for owners,
   editors and visitors, shows a play symbol and the duration. Its
   accessible name says it's a video and how long it is, for example
   "Video, 1 minute 23 seconds: Fluffy chasing a ribbon".
5. **The browser's own player, inside our frame.** The design goes in the
   frame around the video, chosen from mockups in its own ADR. Nothing plays
   by itself, and moving to another item pauses the video. A video player
   library is reconsidered when audio arrives, where one styled player for
   both would be worth a dependency.
6. **Text for each video,** the same as for photos: a description, used as
   its accessible name like a photo's alt text, a caption, and the recorded
   date, read before the metadata is removed. Uploading subtitles stays for
   later (ADR 0006).
7. **Checked on the server without new dependencies.** A small reader of
   the file's first bytes confirms it is an MP4, its duration and size are
   within limits, and it carries no location, like the JPEG check for
   photos. The server completes an upload in parts by asking R2 for the
   parts itself, so the bucket's CORS policy doesn't change. The daily
   cleanup also cancels uploads in parts that were never finished, since
   their parts take storage.
8. **Links are renewed during playback.** A video paused past its link's
   lifetime gets a fresh link and continues from the same moment.
9. **The demo gets one short clip of Fluffy,** about 15 seconds, prepared
   like the demo photos (ADR 0014): no people seen or heard, nothing
   personal readable. The demo can't add videos, as it can't add photos
   (ADR 0020).
10. **M9 ships in seven pull requests, each safe on the live site:**
    1. This ADR and the roadmap.
    2. Photos become media items. Nothing changes for anyone.
    3. The groundwork: the MP4 check, uploads in parts, cleanup, local
       storage serving video in pieces, and the content security policy.
    4. Showing videos: design, player, viewer, covers, badges and empty
       states. Nobody can add videos yet.
    5. Adding videos: conversion, the upload screen and the editor. This
       turns the feature on, after tests on real phones.
    6. The demo clip, the home page and the README.
    7. Removing what kept the previous version working, such as the old
       table name.

    Database changes keep the running version working: a rename leaves the
    old name in place (a view) until a later pull request removes it. Every
    pull request names a check on its preview, and a quick one on the live
    site after merging.

## Alternatives considered

- **A separate table for videos.** A smaller first change, but mixing photos
  and videos in one order on a page would need a second ordering scheme,
  and every screen would merge two lists.
- **Long videos now,** at a lower quality to save space. Even at half the
  size, a 45-minute video takes about 400 MB and as long to convert on a
  phone. Worth revisiting later, with its own limits.
- **Video.js 10 now.** Consistent, styleable controls and ready for audio,
  but a new dependency that's two months old, and a custom design needs its
  own accessibility checks. The browser's player has decades of
  accessibility work behind it.
- **Covers from photos only.** Simpler, but pages and albums with only
  videos would look empty.
- **Exposing each part's receipt (ETag) through CORS,** so the browser
  completes uploads in parts. One request fewer on the server, but a change
  to the bucket's settings that is easy to forget.
- **One pull request per half of M9.** Fewer reviews, but larger changes to
  check, and a broken step is harder to find on a live site.

## Consequences

- Renaming photos to media items touches much of the photo code at once, so
  it comes first, before anything is built on it.
- Videos are at most 10 minutes long. The upload screen says so, and the
  README explains the storage reasoning.
- The player's buttons look different in each browser; only the frame is
  ours.
- Converting video can't run in the test browsers, so PR 5 needs tests on
  real phones (iPhone Safari, Android Chrome and an older device) before it
  is merged.
- The production checklist for these pull requests includes the content
  security policy (`media-src`) and the cleanup of unfinished uploads.
- Mediabunny's licence is checked before it is added (ADR 0006).
