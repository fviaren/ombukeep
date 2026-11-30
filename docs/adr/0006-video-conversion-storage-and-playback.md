# 0006. Video conversion, storage and playback

- **Status**: Accepted
- **Date**: 2026-11-29

## Context

Owners add short videos to pages, mostly recorded on phones. Phone videos
are large (often 100 MB or more per minute in 4K), may use a format that not
every browser plays (iPhones record HEVC by default), and carry hidden data,
including the GPS location and the recording date.

Forces:

- **Free only** (ADR 0002). Cloudflare Stream has no free tier, and Mux's
  free plan stores only 10 videos and shows a badge. Vercel functions can't
  convert video within their limits.
- **Location must never be stored,** the same as for photos (ADR 0005).
- **Must play everywhere:** on grandparents' phones, old laptops and every
  major browser.
- **Storage is the tightest limit** (10 GB shared, 1 GB per account to start,
  ADR 0002), so videos must be much smaller than the phone's original.
- **Same privacy rules for viewing** as photos: access check first, then
  short-lived links (ADR 0001, ADR 0005).

## Decision

1. **Convert videos in the browser, before upload,** with Mediabunny, which
   uses the browser's built-in video encoders (WebCodecs). It runs in a Web
   Worker, so the page stays responsive.
   - **Output:** MP4 with H.264 video, which plays everywhere, at up to 720p
     (1280 px on the long edge), around 2.5 Mbit/s, and at most 30 frames
     per second. That's roughly 20 MB per minute. Audio uses the most widely
     playable codec the browser can encode. The exact codec settings are
     checked across browsers in M7.
   - **No metadata survives.** Conversion writes a brand-new file, and nothing
     from the original's metadata is copied, including location. The
     recording date is read first and kept as editable data (see
     `docs/roadmap.md`).
   - **The file's index goes at the start** ("fast start"). Playback can then
     begin before the whole file has loaded, and the server can check the
     file by reading only its beginning.
   - **A poster image** (a frame from the video) is made and stored as a
     JPEG, the same way as photos (ADR 0005), for the gallery and the player.
   - **The screen stays awake** during conversion, where the browser allows
     it, so the phone doesn't fall asleep halfway.
2. **Fallbacks when the browser can't convert:**
   - If the video is already H.264, it is rewritten into a new file without
     re-encoding. This is fast, works in almost every browser, and still
     removes the metadata. It is only allowed while the result stays within
     the size limit.
   - Otherwise, the owner gets a clear message: try another browser or
     device, or set the phone camera to "Most Compatible".
   - The original is never uploaded as-is.
3. **Upload and verification,** the same flow as photos (ADR 0005):
   - **Before upload:** the server checks the session, page ownership,
     quota, size and duration. It creates a *pending* media item and returns
     short-lived signed upload links.
   - **Large files are uploaded in parts** (multipart upload), so a dropped
     mobile connection only retries one part, not the whole video.
   - **After upload:** the server reads the start of the file to confirm it
     is an MP4 within limits and contains no location or other metadata.
     Only then is it marked *ready*.
   - **Clean-up:** the same daily job removes pending items that were never
     finished.
4. **Playback** uses the browser's own `<video>` player, with built-in
   controls that work with the keyboard and screen readers. It shows the
   poster image and loads only the video's basic information until someone
   presses play. R2 serves the file in pieces, so skipping ahead works.
   - Video links are signed after the access check, like photos. They are
     valid for a few hours, because the player keeps fetching parts while
     playing. If a link expires, the player gets a fresh one and continues
     where it was.
   - The player has room for captions (WebVTT). Uploading captions is a
     later feature.
5. **Limits** (starting values, tuned later): 500 MB per original
   (ADR 0002), 10 minutes per video, and the converted file must stay within
   the size its duration allows.

New dependency this ADR asks for: `mediabunny`, in the browser, after a
licence check.

## Alternatives considered

- **Cloudflare Stream or Mux.** Excellent conversion, adaptive streaming and
  players, but not free at the scale of a scrapbook (ADR 0002).
- **ffmpeg compiled for the browser (ffmpeg.wasm).** It handles every format,
  but it's a download of tens of megabytes and slow. To use several CPU
  cores it needs special security headers that complicate the whole site.
- **Converting on the server** (ffmpeg on Vercel). Conversion takes longer
  than functions are allowed to run, and the original with its location
  would be uploaded first.
- **Uploading originals as they are.** Simplest, but HEVC doesn't play in
  every browser, the files are huge, and the location stays inside.
- **Our own adaptive streaming,** making several quality levels in the
  browser. This would multiply conversion time on the phone and storage use,
  which isn't worth it for short family clips.

## Consequences

- Videos cost nothing beyond R2 storage, and location never leaves the
  owner's device.
- At about 20 MB per minute, the 1 GB starting quota holds roughly 45
  minutes of video, plus photos. The README and the upload screen will say
  so in plain words.
- There's one quality level. On a very slow connection, a video may pause to
  load where a streaming service would have lowered the quality.
- Converting uses the owner's phone and takes time, roughly the video's
  length or less on modern phones and longer on old ones. The upload screen
  needs clear progress, and must allow cancelling and retrying.
  Closing the page stops the conversion.
- Browser support for video encoding varies, especially on older Safari.
  The fallbacks and messages need testing on real phones in M7.
- 720p is a deliberate trade-off for storage. Offering 1080p could be a
  later option.
- The verification step and the access checks are security-critical and need
  tests, the same as for photos.
