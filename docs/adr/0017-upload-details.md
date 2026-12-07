# 0017. Upload details

- **Status**: Accepted
- **Date**: 2026-12-07
- **Supersedes**: in ADR 0005, the dependency `exifr` for reading the capture
  date and orientation

## Context

ADR 0005 decided that photos are processed in the browser: decoded, turned
the right way up, re-encoded in three sizes without any metadata, and their
capture date kept as editable data. It approved `exifr` to read the date and
the orientation from the file.

Since then:

- Browsers apply the orientation themselves when decoding a photo
  (`createImageBitmap` and `<img>` do it by default), so only the date is
  left for a library to read.
- `exifr` hasn't had a release since May 2022.
- ADR 0013 accepts JPEG, PNG and WebP. Phones save photos as JPEG, or as
  HEIC, which iPhones convert to JPEG when a photo is picked for upload. PNG
  and WebP files rarely carry a capture date.

ADR 0015 decided how picking and queueing photos works, but not dropping
them from a computer's folders onto the page, which is how many people add
photos on a laptop.

## Decision

1. **Our own reader for the capture date.**
   - A small function reads the JPEG's metadata block (EXIF) in the
     browser and returns only the date the photo was taken
     (`DateTimeOriginal`, else `DateTime`), as a calendar date.
   - It reads nothing else: no location, device or names. Anything it can't
     read, or a date that isn't valid, gives no date, never an error.
   - PNG and WebP photos get no date; members can add one.
   - The date only fills in the photo's editable date. The uploaded files
     are re-encoded from pixels either way, so the reader can't let any
     metadata through (ADR 0005).
2. **Photos can be dropped onto the upload area.**
   - On the page screen, the upload area accepts photos dragged from the
     computer, as well as the "Choose photos" button. While files are
     dragged over the window, the area is highlighted and says "Drop photos
     to add them".
   - Dropped photos join the same queue as picked ones, with the same
     checks. Files that aren't JPEG, PNG or WebP are left out with a
     message saying how many.
   - The button stays the main way in: it works with a keyboard, a screen
     reader and on phones, where dragging files isn't possible.

## Alternatives considered

- **`exifr`, as ADR 0005 planned.** It reads every metadata format, but
  it's a large, unmaintained package used here for one date.
- **No capture date at all.** Simpler, but members would type the date of
  every photo themselves, which is the kind of chore the date was meant to
  save.
- **Dropping photos anywhere on the screen.** A bigger target, but a drop
  that misses the area by accident would start uploads unexpectedly, and
  the highlighted area already makes the target clear.
- **Leaving drag and drop for a later design pass.** It's small once the
  queue exists, and it's how people expect to add photos on a laptop.

## Consequences

- No dependency for reading dates. The reader is tested with hand-built
  metadata: a date, no date, an invalid date and damaged data.
- Dates come only from JPEG photos.
- The upload area handles drag events, and its highlight respects reduced
  motion.
