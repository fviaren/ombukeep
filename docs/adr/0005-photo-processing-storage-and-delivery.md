# 0005. Photo processing, storage and delivery

- **Status**: Accepted
- **Date**: 2026-11-29

## Context

Owners add photos to pages, mostly straight from their phones. Those files
carry hidden data (EXIF and similar): the GPS location, the device model and
the date the photo was taken. They are often large (5 to 15 MB), and iPhones
may produce HEIC files that not every browser can read.

Forces:

- **Location must never be stored.** Not even briefly: a photo that sits in
  storage "until a job cleans it" is already a leak.
- **The date is useful.** The capture date should be kept as editable data
  (see `docs/roadmap.md`), even though it is removed from the file.
- **Free only** (ADR 0002). There's no paid image service, and Vercel's
  functions are too limited for decoding big photos. Vercel's own image
  optimisation has a small free quota and isn't built for private files.
- **Private delivery.** Photos are only shown after the access check from
  ADR 0001, and a copied image address must stop working soon after.
- **Fast, accessible galleries.** Viewers need small images for grids and
  larger ones for full-screen viewing, with sizes known in advance so the
  page doesn't jump while loading.

## Decision

1. **Process photos in the browser, before upload.** In a Web Worker, so the
   page stays responsive:
   - Read the capture date and orientation from the file's metadata.
   - Decode the image, applying the orientation. HEIC files are decoded
     natively where the browser can (Safari). In other browsers, a HEIC
     decoder is loaded only when such a file is picked. Which decoder is
     decided in M6, after checking its licence and size.
   - Draw it onto a canvas and encode new JPEG files in three sizes:
     thumbnail (about 480 px on the long edge), medium (about 1280 px) and
     large (about 2560 px).

   Re-encoding from pixels means none of the original metadata can survive,
   in any of the places formats hide it. The original file never leaves the
   device and is not kept.

2. **Upload straight to R2 with signed links.** The flow:
   1. The browser asks our server to add a photo to a page.
   2. The server checks the owner's session, that they own the page, their
      storage quota and the file sizes (ADR 0002, ADR 0004). It then creates
      a media item marked _pending_, and returns one upload link per size.
      Each link is valid for about 10 minutes and is locked to one file
      location and content type.
   3. The browser uploads the files directly to R2, so the files never pass
      through Vercel.
   4. The browser tells the server the upload is done.
   5. The server verifies each file without decoding it. It reads only the
      first few kilobytes from R2 and checks that the file really is a JPEG,
      that its size and dimensions are within limits, and that it contains
      no metadata block. Only then is the item marked _ready_. A file that
      fails is deleted.
   6. A daily job deletes _pending_ items older than a day, along with their
      files.
3. **Storage layout.** One private bucket, never public and with no public
   domain. Files are stored under random keys (`media/<random id>/large.jpg`).
   Keys never contain names, titles or dates. The bucket only accepts uploads
   from our own sites.
4. **Delivery with short-lived signed links.** When a page is shown, the
   server checks access (ADR 0001) and then signs a link for each image it
   needs. Links are valid for about an hour. The expiry is rounded to the
   hour, so the same image keeps the same link for a while and the browser
   can cache it. Images use plain `<img>` with `srcset` and our three sizes,
   not Next.js image optimisation.
5. **Photo details stored in the database:** width and height of each size,
   alt text, an optional caption, and an optional, editable date prefilled
   from the capture date. Owners are prompted to add alt text. The exact
   experience is designed in M6.
6. **Limits** (starting values, tuned later): 25 MB per original file
   (ADR 0002), a maximum image size in megapixels to avoid freezing the
   browser, and a few uploads running at the same time in a batch.
7. **Deleting a photo** removes its files from R2 right away, not later.

New dependencies this ADR asks for:

- **`@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`,** on the
  server only, to sign R2 links.
- **`exifr`,** in the browser, to read the capture date.
- **A HEIC decoder,** chosen in M6 with its own approval.

## Alternatives considered

- **Upload the original, then strip and resize on the server with sharp.**
  The original, with its location, sits in storage until processing finishes.
  Big photos push Vercel's memory and time limits, and sharp's standard build
  can't read HEIC.
- **Strip metadata without re-encoding.** Lossless, but every metadata
  location in every format must be handled correctly. We need smaller sizes
  for the gallery anyway, and re-encoding solves both problems at once.
- **Paid image services (for example Cloudflare Images).** Simple and
  powerful, but they break the free-only rule.
- **Cloudflare Workers for processing.** The free plan's CPU time per request
  is far too small for decoding photos.
- **Send images through our own server route** instead of signed links. This
  gives full control, but every image view would cost function time and
  bandwidth on Vercel.
- **Keep the original as well.** Better quality and a backup, but it means
  storing a file full of private metadata, and it doubles storage. This is a
  scrapbook, not a backup service, and the README will say so.

## Consequences

- Location data never leaves the owner's device, and the server never has
  to handle full-size originals.
- Our server does very little image work, which keeps it simple and free.
- Uploading uses the owner's phone. Large batches can be slow on older
  devices, so the upload screen needs clear progress, and must allow leaving
  and retrying.
- Re-encoding costs a little quality, and the canvas converts colours to the
  standard range, so photos in wide colour can look slightly less vivid. Both
  are fine for viewing on screens.
- HEIC support depends on the browser, plus a decoder we still have to pick.
- A page left open for hours will have expired image links. The gallery must
  get fresh links when an image fails to load.
- The verification step and the access checks are security-critical and need
  tests: an upload that still contains metadata, a wrong file type, an
  oversized file, and a viewer without access.
