# 0001. How people who scan a QR code get access

- **Status**: Accepted
- **Date**: 2026-11-26

## Context

An album documents anything worth remembering in pictures, videos and words:
a baby's first year, a wedding, a trip, a pet, a celebration, a life story or
a commemoration. Each page of an album (for example "First steps" or "The
ceremony") gets its own QR code. The codes are printed and stuck into a
physical scrapbook so family and friends can scan them and see that page's
photos and videos.

Forces:

- **Privacy.** Albums hold personal photos and videos, often of children or
  private occasions. They must not be public, indexed or guessable. A visitor
  who photographs a page of the physical book should not be able to see
  anything online.
- **Printed codes never change.** A QR code on paper has to keep working for
  years, even if pages are renamed or moved, or access is revoked for someone.
- **Convenience.** Viewers are family and friends who are comfortable with
  online accounts. One shared password per album is acceptable to them.
- **Effort.** This is a portfolio project built by one person, so we start
  simple and leave room to grow.

The key tension: whatever is printed is permanent, but who should have access
changes over time. So the printed code must not be the key.

## Decision

Use a **hybrid model**: the QR code identifies a page, and access is granted
separately, per album.

1. **Stable short link per page.** Each page's QR code encodes
   `https://<our-domain>/p/<code>`. The code is random (8 characters from an
   alphabet without look-alike characters, so it can't be enumerated), is
   stored in its own table, is bound to one page for life, and is never
   reused. `/p/<code>` answers with a temporary redirect (302, not 301, so
   browsers don't cache it) to the page's current URL. If the page is
   deleted, the link shows a neutral "This page is no longer available"
   message.
2. **The short link is not a secret.** Knowing the code only tells you that a
   page exists. Without access, the viewer sees a generic "This album is
   private" screen with a password field. It shows no album name, page title
   or thumbnail.
3. **One password per album.** The owner sets it. It is stored only as a slow
   hash (argon2id). Guesses are rate-limited per IP address and per album.
   Unlocking any page unlocks the whole album, so a viewer enters it once, not
   once per page.
4. **Access grants, stored on the server.** A correct password creates an
   access grant row (album, kind, created, expires, revoked). The browser gets
   an opaque random token in a `Secure`, `HttpOnly`, `SameSite=Lax` cookie. The
   database stores only a hash of that token. A grant lasts about one year.
   Changing the album password revokes all password grants for that album.
5. **Owners log in.** People who create and edit albums have real accounts.
   An owner always has access to their own albums, with no password needed.
6. **Planned extension: personal invite links.** The owner can create a
   one-person link, such as "Grandma's phone" or "Best man". Opening it creates an access
   grant of kind `invite`, which can be revoked on its own. The grant model
   above exists so this can be added without changing the design.
7. **Defense in depth for media.** Photos and videos are only ever served
   through short-lived signed URLs, issued after the access check. Storage
   buckets are never public. Private pages send `noindex` and a strict
   `Referrer-Policy`.

## Alternatives considered

- **Every viewer must log in.** This is the most private option, and it allows
  per-person auditing and removal. It is also the most work (invitations,
  roles, email, account recovery) and the most friction on every new device.
  It is kept as a possible future addition on top of access grants.
- **Secret token inside the QR code.** This has the least friction: scan and
  see. But the physical book becomes the only lock. Anyone who photographs a
  sticker or is forwarded the link has access forever, and revoking it means
  reprinting the sticker. This conflicts with having stable printed codes.
- **Album password only, with no grant records.** This is simpler, but the
  only way to cut off one person is to change the password for everyone. It
  also leaves no room for invite links.

## Consequences

- Printed QR codes keep working whatever happens to the page or to access.
- A photographed scrapbook page leaks nothing beyond "a private page exists".
- A shared password can spread by word of mouth. Changing it is the remedy,
  and it logs out every device that used the password.
- An album password has little randomness, so rate limiting is required, not
  optional.
- Cookies belong to one browser. A QR scanner app that opens pages in its own
  in-app browser may ask for the password again. The unlock screen should
  explain this in plain words.
- We need tables for short links and access grants, plus a cleanup job for
  expired grants.
- The demo account's albums use the same model. The demo password can be shown
  on the public landing page so visitors can try the full flow.
