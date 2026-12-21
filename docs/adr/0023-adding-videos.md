# 0023. Adding videos

- **Status**: Accepted
- **Date**: 2026-12-19
- **Supersedes**: in ADR 0006, decision 2, that small H.264 videos are only
  copied into a new file when the browser can't convert

## Context

ADR 0006 and ADR 0021 decided that videos are converted in the browser and
uploaded in parts. Building the upload screen left smaller questions: what to
do with videos that are already small, in which order photos and videos picked
together are added, what happens to the sound where a browser can't convert
it, and what a cancelled upload leaves behind.

## Decision

1. **Small H.264 videos are copied, not converted again.** A video up to
   1280 px long that fits the size limit moves into a new file as it is. ADR
   0006 allowed this only where a browser can't convert. It's also faster and
   loses no quality, and the new file still has no metadata.
2. **Photos are added before videos** picked with them, so none waits for a
   long conversion. Videos follow one at a time, since each keeps the whole
   device busy. The order can be changed afterwards.
3. **Sound is copied when it's AAC,** as on nearly every phone, and converted
   to AAC otherwise. Where a browser can't do that, the video isn't added and
   the message says why. Nobody finds out later that a video is silent.
4. **Cancelling or failing frees the storage at once.** Parts that had already
   arrived are removed by the daily cleanup.
5. **Real conversions are tested in an installed browser,** Chrome on GitHub
   and Edge on Windows, because Playwright's own can't encode H.264.

## Alternatives considered

- **Converting everything,** for files that are all alike. Slower, and small
  videos, often compressed by a chat app already, would lose quality twice.
- **Keeping the picked order.** Every photo after a video would wait, up to
  10 minutes, with its prepared files held in memory.
- **Adding videos without sound** when it can't be converted. Friendlier at
  first, but easy to miss until the original is gone.
- **Mediabunny's AAC add-on.** It would convert sound everywhere, but it
  bundles FFmpeg under another licence and needs a looser content security
  policy.

## Consequences

- Stored videos differ a little in quality and bitrate.
- Firefox, and Chrome on Linux, can't convert sound that isn't AAC.
- iPhone HDR colours can only be judged on real phones.
