# 0016. Signing storage links and retrying deletes

- **Status**: Accepted
- **Date**: 2026-12-07
- **Supersedes**: in ADR 0005, the dependencies `@aws-sdk/client-s3` and
  `@aws-sdk/s3-request-presigner` for signing R2 links

## Context

Photos live in a private R2 bucket (ADR 0002, ADR 0005). The server signs
short-lived links so browsers upload and view files directly, and it reads
and deletes files itself. R2 uses the same signature scheme as Amazon S3
(Signature Version 4). ADR 0005 picked the AWS SDK to sign, but compared
only where photos are stored and processed, not the ways to sign.

We need four things from R2: a signed upload link, a signed viewing link,
reading a file's first bytes, and deleting a photo's files. All of them go
through one server-only storage module (ADR 0013), so the library behind it
is hidden from the rest of the app.

Deleting a photo, page or album removes its files right away (ADR 0005).
The rows are deleted first, so if R2 is down at that moment, nothing in the
database points to the files any more, and they would stay in the bucket
forever, using the free storage.

## Decision

1. **Sign with `aws4fetch`.**
   - A small library with no dependencies of its own (MIT licence) that
     signs requests and links with Signature Version 4. Cloudflare's R2
     documentation shows it as one way to use R2.
   - The storage module uses it on the server only. The four requests to
     R2 are plain `fetch` calls it signs.
2. **Failed file deletes are retried.**
   - When a delete fails, the photo's storage key goes into a small
     `pending_file_deletes` table.
   - The daily cleanup from ADR 0013 retries those deletes and removes each
     entry once its files are gone.

## Alternatives considered

- **The AWS SDK (`@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`).**
  Official and maintained by AWS, but it brings dozens of packages to keep
  updated and trust, for four simple requests.
- **Writing the signing ourselves with Node's crypto.** No dependency, but
  it's security-critical code where one small mistake means links that fail
  or can be forged.
- **Only logging failed deletes.** Simpler, but every failure leaves files
  nobody can reach, using free storage until someone cleans them by hand.

## Consequences

- One small dependency instead of dozens. It's maintained by one person and
  its last release was in 2024. Signature Version 4 is a fixed, published
  scheme, so it rarely needs changes.
- We write the few R2 requests ourselves (headers, a range read, deletes)
  instead of calling SDK methods. Tests cover the signed links: expired,
  tampered, for another file, the wrong type or size.
- Switching to the AWS SDK later only touches the storage module.
- One more table. A file can outlive its row by up to a day after a failed
  delete, which is fine, since nothing links to it.
