# 0022. Video frames

- **Status**: Accepted
- **Date**: 2026-12-15

## Context

ADR 0021 plays videos in the browser's own player, inside a frame of our own
design, and left the design to mockups. It also marks every video thumbnail
with a play symbol and its duration. Photos already have their look: white
frames with photo corners on a page, and with tape on the album's sheets
(ADR 0012, ADR 0015).

The frame has to work for two very different shapes: landscape videos, and
the tall ones most phones record. It has to leave as much room as possible
for the picture on a phone, and work in light and dark mode.

Three designs were drawn on the design canvas with photos of Fluffy standing
in for videos: a retro TV, a film strip and a VHS tape.

## Decision

1. **A video sits in a strip of film.** The sprocket holes run along the top
   and bottom of a landscape video, and down both sides of a tall one, so
   the frame follows the video's shape and nothing is cropped. The holes show
   the paper behind.
2. **The strip's colour follows the mode:** navy in light mode, near-black in
   dark mode, and a lighter brown in the full-screen viewer, where a dark
   strip would disappear. The colours are tokens, like the photo frame's.
3. **On a page,** videos share the photos' rows. A round play button sits in
   the middle and the duration in the bottom right corner. Choosing a video
   opens the viewer and starts it, because the visitor asked for it. Reaching
   a video with Previous, Next or a swipe doesn't start it.
4. **In the viewer,** the browser's own controls sit inside the strip. The
   caption and date stay below, as for photos.
5. **On the album's sheets,** a video cover is a film strip with the same
   tape as photo covers.
6. **The badge** (a play symbol and the duration, in the style of the photo
   labels) sits in the top right corner of owners' and editors' thumbnails
   and of video covers. That corner is free: the number is top left, and
   "Cover" and "No description" are at the bottom.
7. **The strip and its holes are decoration,** hidden from screen readers.
   The play button carries the name ADR 0021 describes.

## Alternatives considered

- **A retro TV.** The most charming of the three, but the cabinet leaves the
  smallest picture, mainly on phones, its knobs look like controls and
  aren't, and a tall TV looks odd. It's kept as an option for album themes
  (`docs/roadmap.md`).
- **A VHS tape with a label.** The label shows the caption on the page, but
  it makes tall videos very long, is nearly empty without a caption, and
  photos don't show theirs there.
- **The photos' white frame with only a badge.** The simplest, but videos and
  photos would look almost the same on a page.

## Consequences

- One frame covers every shape, so nothing special is needed for square or
  very wide videos.
- The holes must stay evenly spaced at any size, so they are drawn as a
  repeating pattern, not as an image.
- The controls look different in each browser; the mockups only sketch them.
- Screenshot tests cover the film strip on a page and on a sheet, in both
  modes. The viewer's are left out of the comparison where the browser draws
  its controls.
