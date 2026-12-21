# 0024. Codes, passwords and the album link

- **Status**: Accepted
- **Date**: 2026-12-21
- **Supersedes**: in ADR 0001, that every short link belongs to a page, and
  the message for a deleted page (decision 1); in ADR 0011, decision 5, that
  a right password for another audience is answered like a wrong one

## Context

Every page has a printed code, and the album has the passwords: one for
everyone, and one for each audience. Reviewing this before launch showed five
problems:

- Someone with the password for everyone who scans a page kept for an
  audience is told "That password isn't right". It is right, only not for
  that page, so they retype it and then ask the owner.
- The locked screen says the password is needed "to see this page", but it
  opens the whole album.
- There's nothing to send to someone who doesn't have the printed scrapbook,
  and no code for its cover. The album's contents are only reachable through
  a page's code, and stop being reachable when that page is deleted.
- The code of a deleted page is a dead end, even for someone who can see the
  rest of the album.
- "Audience" is a word for marketing, and "Password for everyone" sounds like
  it opens everything, though it's the one that opens the least.

## Decision

1. **One rule: the code decides where you land, the password decides what you
   see.** A page's code opens the album at that page, as today. The screens
   say so: the locked screen, the Sharing screen and the stickers screen.
2. **The album has its own code.** It opens the album's contents, with the
   same passwords and the same limits on guesses. It's permanent and never
   reused, like a page's code. It's printed as a sticker for the cover, and
   shown on the Sharing screen as a link to copy.
3. **The link never holds a password.** The Sharing screen suggests sending
   the password separately. The link alone shows the locked screen, without
   the album's name.
4. **A right password always opens what it can.** If it doesn't open the
   scanned page, the device still gets access to the rest of the album, and
   the screen says that this page isn't shared with that password. It offers
   the album and a field for another password. It never shows the page's
   title, or who can see it. A device that opened the album earlier sees the
   same screen when it scans such a page.
5. **A deleted page's code still leads to its album.**
   - A device with access is told the page was deleted, and gets a button to
     the album. If its passwords open no other page, it's told so, and can
     enter another password.
   - A device without access is told the page was deleted, and can enter a
     password to see the other pages.
   - If the album was deleted too, the screen says the album is no longer
     available.

   For this, a short link remembers its album as well as its page. Pages
   deleted before this change can't be traced back, so their codes keep
   today's message.

6. **Plain names on screen.** The password for everyone is called the
   **"General password"**: it opens every page except those kept for a group.
   Audiences are called **"Groups"**. The code and the older ADRs keep
   "audience". Visitors see neither the word nor a group's name.

## Alternatives considered

- **A page's code opens only that page.** It looks more private, but the same
  password opens the other pages through their own codes, so it would only
  seem like protection.
- **A password per page.** It's real protection, but a book of twenty pages
  would need twenty passwords. Groups cover the pages that need it.
- **Keeping "That password isn't right" for hidden pages.** It hides that the
  page exists. But whoever scans the code already has the sticker in front of
  them, and the message makes them doubt a password that works.
- **A link that holds the password,** so one tap opens the album. Whoever it's
  forwarded to gets in, and the link stays in chats and browser histories.
  Personal links that can be revoked (M11) solve this better.
- **Other names for audiences:** "Private pages" describes the pages, not the
  people, and "Circles" needs explaining. "Group" may suggest a list of
  members, so the screen says that each group has its own password.

## Consequences

- A visitor can learn that a page exists and isn't shared with them. Its
  title, content and group stay hidden.
- Someone without a password can learn that a code's page was deleted.
- The short links table gets an optional album and a kind of link that belongs
  to the album itself. Existing rows are filled in from their pages, and
  printed codes keep working.
- The change comes in two pull requests: first the messages, the names and the
  link that remembers its album, then the album's own code, the new Sharing
  screen and the cover sticker.
- Tests cover each case above, including that the screens for hidden and
  deleted pages never show a title or a group's name.
