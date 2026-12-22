# Roadmap

The plan in small milestones. Each one leaves the app working, gets its own
branch and pull request, and ends with something you can try in the browser.

## Milestones

Two milestones were added after the first plan: co-owners and editors (M6)
on 2026-12-02, and audiences (M7) on 2026-12-03, so the later ones moved up.
ADRs 0005 and 0006, written before that, call photos M6 and videos M7; they
are now M8 and M9.

### M0. Decisions (documents only)

- ADRs for free-tier services and hosting, database and database library,
  login, photo storage and processing, video, and styling.
- **Done when** each choice has a short, accepted "why".

### M1. Project skeleton

- Next.js app with strict TypeScript, formatting and linting.
- Design tokens: colours, spacing, type, light and dark mode. First palette
  "Paper and terracotta", with Quicksand for headings and Nunito for body
  text. Thin weights only at large sizes.
- Colour tokens are scoped so a whole set can be swapped for one album
  (prepares album themes, see below).
- Vitest, Playwright with axe, and checks that run on every pull request.
- First deploy to Vercel, with preview deployments for pull requests.
- First version of the README.
- **Done when** a plain page is live and every check passes.

### M2. Owner accounts

- Database and first tables: users, albums, pages.
- Sign up, sign in, sign out, email verification, password reset.
- Demo account with fictional sample content.
- **Done when** you can create an account and land on an empty "My albums"
  screen.

### M3. Albums and pages (text only)

- Albums: title, optional description, optional cover. No album types.
- Pages: one kind of page with a title, a description and an optional date.
  The kind of date (exact day, month, season, year) is decided here.
- Create, edit, reorder and delete, fully usable by keyboard.
- Leftovers from M2 testing:
  - A "Show password" button in password fields, with an accessible label,
    keyboard support, and the field hidden again after the form is sent.
  - When someone signs up with an address that already has an account, email
    that address ("Someone tried to create an account with this email. If it
    was you, sign in or reset your password."). The form keeps showing the
    same "Check your inbox" page, so it still reveals nothing. That page
    always adds, for everyone: "Already have an account with this email?
    We've sent you a link to sign in instead."
- **Done when** you can build a whole album's structure.

### M4. Short links and QR codes

- A permanent `/p/<code>` link for every page (ADR 0001). Codes are created
  the first time a page needs one, and are never reused.
- A screen for each page, with its QR code.
- QR code per page, and a printable sticker sheet per album: A4 or US Letter,
  regular (12 per sheet) or small (30 per sheet) stickers, and a choice of
  pages.
- A text label printed under each QR code, so printed stickers can be told
  apart:
  - It defaults to the page title, shortened when it's too long. The owner
    can set their own label per page, up to 40 characters.
  - Optionally, the album title as a smaller second line.
  - The label is printed only. It's never part of the QR code or the short
    link, which stay meaningless to anyone who sees them.
- Only the owner could open a page from its QR code until M5.
- **Before printing real stickers:** choose the domain and set it as
  `BETTER_AUTH_URL` in production. Printed codes keep that address forever.
- **Done when** you can print a sheet, scan a sticker with a phone and reach
  the right page.

### M5. Viewer access

- One password per album, set, changed or removed on the album's Sharing
  screen. It's hashed with argon2id, using Node's built-in implementation, so
  no new dependency was needed. At least 8 characters, and spaces around it
  are ignored, because phone keyboards add them.
- The "This album is private" screen asks for the password. It gives the
  same answer for a wrong password and for an album without one.
- A device that enters the password is remembered for a year: an access
  grant on the server, and a random token in a cookie scripts can't read.
  Grants that can't be used any more are removed whenever someone unlocks the
  album, so there's no scheduled cleanup job.
- Wrong guesses: 10 per address and album every 15 minutes, and 100 per album
  every hour.
- The owner sees how many devices have access and can sign them all out.
  Changing or removing the password does the same. A visitor can make a
  borrowed device forget the album.
- Read-only screens for visitors: each page, with previous and next links,
  and the album's contents. They stay on short-link addresses. The owner can
  preview them ("Preview as a visitor").
- The sticker screen reminds the owner to set a password before printing,
  and "Print QR stickers" sits in the album's Sharing section, after the
  password.
- The demo's "Biscuit's first year" album has the password "biscuit loves the
  beach", meant to be shown on the landing page.
- **Done when** a phone without access sees nothing, a phone with the
  password sees the page, and tests prove both.

### M6. Co-owners and editors

- An album has members, each an owner or an editor (ADR 0010). Editors change
  the album, its pages and stickers. Owners can also manage sharing and
  members, and delete the album.
- Every query for an album's data takes a membership, which only the
  membership check can create; owner-only actions need an owner's. A
  non-member gets the same 404 as for an album that doesn't exist.
- A Members screen lists everyone with their role. Owners invite by email,
  change roles, remove members and cancel invitations. Anyone can leave,
  except the last owner: an album always keeps one.
- Invitations are emailed, and the owner can also copy the link. It works for
  7 days, once, and only for someone signed in with the invited address;
  joining takes a "Join album" click, so link previews can't accept it.
  Someone without an account signs up and comes back to the invitation.
- Accounts send at most 20 invitations a day, counted in their own table so
  deleting an album doesn't reset the count. The demo can't invite.
- "Your albums" lists every album the person belongs to, with their role.
- **Done when** an editor can change pages but not delete the album or change
  its sharing, and tests prove what each role can and can't do.

### M7. Audiences

- An album can have audiences, such as "Family" and "Friends", each with its
  own password (ADR 0011). Today's album password becomes the "Everyone"
  audience, which sees only the pages that are for everyone.
- Each page is for everyone the album is shared with, or for chosen
  audiences. Owners and editors choose; only owners create audiences and set
  their passwords. A page whose audiences are all deleted stays hidden.
- A visitor sees only the pages their audiences may see, in the album's
  contents and the previous and next links. Scanning another page's code
  shows the same locked screen as any private page, so it reveals nothing.
- A device that enters several audiences' passwords sees all their pages.
- Changing or deleting an audience's password signs out its devices only.
  Limits on wrong guesses stay per address and per album.
- Members preview the album as any audience.
- It comes before photos and videos, so their access checks include
  audiences from the start.
- **Done when** a visitor with one audience's password can't see another
  audience's pages by any route, and tests prove it.

### M8. Photos

- **Design the screens first,** with demo photos and mockups to choose from
  before any code (ADR 0015): the album's contents as notebook sheets, a
  page with its text on top and its photos below, a full-screen viewer, and
  a grid for owners and editors to manage photos.
- Visitors don't see pages with no photos and no description.
- Choose photos, read the capture date, strip location data and resize in the
  browser, then upload straight to storage.
- Optional date per photo, prefilled from the photo when available.
- Owners and editors choose a cover photo for the album and for each page;
  until they do, the first photo is used.
- Thumbnails, an accessible gallery and full-screen viewer, alt text.
- The demo shows the owner's photos of Fluffy (ADR 0014) but can't add
  photos, and a daily cleanup puts it back as it was, removes abandoned
  uploads and retries failed deletes (ADR 0020).
- **Done when** photos show only to allowed viewers, and a test confirms no
  location data is stored.

### M9. Videos

- Convert in the browser, upload to storage, with progress and a fallback for
  browsers that can't convert (ADR 0006).
- Photos and videos become one list of media items, in one order per page.
  A video's poster can be a cover. Every video thumbnail shows a play symbol
  and its duration, for owners, editors and visitors (ADR 0021).
- Signed playback in the browser's own player, inside a film strip frame
  (ADR 0022). Links are renewed during playback.
- Editing a video's description, caption and date, like a photo's.
- Copy: "No photos or videos yet", the demo note, the home page and the
  README. One short demo clip of Fluffy.
- Seven pull requests, each safe on the live site (ADR 0021, decision 10).
- **Done when** a video uploaded from a phone plays for an allowed viewer,
  and only for them.

### M10. Polish and showcase

- Landing page, demo content, full README with screenshots and architecture
  notes. The landing page shows the ways people can use a scrapbook and what
  sets it apart, above all how a printed page and its QR code lead to the
  photos and videos online. Warm and personal in tone; its content is
  decided when we get there.
- Manual accessibility pass, privacy review, album export.
- Delete confirmations open in a dialog (native `<dialog>`, focus starting on
  "Keep it"). The Delete link keeps pointing to the confirmation page, which
  stays the fallback without JavaScript.
- The page screen's QR code moves into a dialog, opened by a "QR code" button
  next to "Edit page" and "Delete page".
- **Codes, passwords and the album link** (ADR 0024), in two pull requests:
  1. Clearer messages: the locked screen says the password opens the album,
     a right password that doesn't open the scanned page says so, and a
     deleted page's code leads to its album. The "General password" and
     "Groups" names. Short links remember their album.
  2. The album's own code and link, a cover sticker, and the Sharing screen
     in a new order: the album link, the general password, then groups,
     each saying how many pages it opens.
- **Warn about repeated files:** when a photo or video is already in the
  album, say which page it's on and offer to add it anyway. A warning, never
  a block, because the same photo on two pages can be on purpose. The
  browser compares a fingerprint of the original file before converting it,
  so nobody waits or uses storage for nothing. Copies that aren't identical,
  such as ones sent through a chat app, aren't recognised. Its own pull
  request once videos are finished, with a small database change.
- **Crop and rotate photos** in the photo's editor: quarter turns, and a crop
  that's free or keeps a shape, with a keyboard way to do both. The change is
  made in the browser, like the resizing at upload. We don't keep original
  files, so an ADR first decides whether to keep the uncropped photo: that
  allows undoing, but takes storage. Visitors only ever get the cropped one,
  because people may crop something out for privacy. Its own pull request.
- **A favicon and app icon** that reads as a scrapbook at 16 px, in light
  and dark browser tabs: a framed photo held by the app's photo corners,
  in its own colours. Also used for the icon when the site is added to a
  phone's home screen. From the owner's review of the first options: it
  mustn't look like a generic "image" icon, so the frame is the same width
  on every side, the corners stick out past it (as in idea 2), and the
  photo shows a pet instead of a landscape.
- **Motion pass:** small animations that make the app feel responsive, such
  as buttons that react when pressed, photos fading in as they load, and
  sheets and dialogs that ease in. The site header slides away when
  scrolling down and comes back when scrolling up. Every one is turned off
  or reduced when the person asks for reduced motion.
- Delete your account from the account page (ADR 0004). It removes your
  memberships, and the albums where you were the last owner (ADR 0010).
- **Done when** it's ready to link from the portfolio.

### M11. Invite links

- Personal links that can be revoked one at a time (ADR 0001), each for an
  audience.

## Decisions for later

- **Photo and video dates (M8, M9):** read the date from the file's metadata
  before it is stripped, prefill it, and let the owner edit it. Scanned
  photos and photos forwarded through chat apps often carry a wrong date or
  none, so the date must always be editable and optional.
- **Who can create accounts and albums:** while this is a personal project,
  limit new accounts so bots can't fill the free storage. Invitation-only
  sign-up looks promising: it keeps invitations working (M6) and stops
  strangers. The open question is ownership: owners can add owners, and one
  account can own albums and share others, so limiting who creates albums
  is harder than limiting accounts. Options include a single owner per
  album with ownership transfer, or a cap on accounts that may create
  albums. Decide with each case written out; it extends the sign-up switch
  in ADR 0002.

## Ideas after launch

- **Album themes:** the owner picks a theme for each album, which sets its
  colours for viewers. The default is the look from ADR 0012 (kraft and
  mint, espresso in dark mode); the first extra themes could be "Plum",
  "Coral" and "Lilac", which were tried on the M8 design canvas. A theme
  could also change decoration, such as a torn edge instead of the spiral on
  the album's page sheets, or a retro TV instead of the film strip around
  videos (drawn on the design canvas in M9, "Videos A"). Every theme defines
  light and dark colours and must pass the same contrast tests. In the code
  it is an `AlbumTheme`; users see the word "Theme".
- **Photo filters and adjustments:** brightness, contrast, warmth and a few
  filters, built on the same editor as crop and rotate.
- **Ordering by date:** sort photos within a page, and pages within an album,
  by their dates.
- **Timeline view:** show an album or a page along a timeline.
- **Audiences per photo or video:** limit a single photo or video to some
  audiences, for the odd photo on an otherwise shared page. Pages stay the
  main way to split an album, because marking every photo is slow and easy
  to get wrong.
- **Audio memories:** audio files as media items, and recording a voice note
  straight in the browser.
- **Composed pages:** lay out a page like a real scrapbook, where text can
  lead and photos support it: text blocks, prompts to fill in (for example
  "What you learned this month"), frames and stickers. The plain photo grid
  stays the default. The M8 design picks fonts and a layout that can grow
  into this.
- **Starter pages:** when creating an album, optionally pick a set of
  suggested page titles (for example, a wedding: "Getting ready",
  "Ceremony", "Party"). They are normal pages; no page types.
- **Spanish version:** the whole site in Spanish as well as English: screens,
  help copy (already kept apart in `src/content/`), emails and dates. The
  language follows the browser, with a switch to change it. What owners
  write stays as they wrote it.
- **Drag and drop:** reorder pages, and later photos, by dragging with a mouse
  or finger. The "Move up" and "Move down" buttons stay, as the keyboard,
  screen reader and voice control option WCAG 2.2 asks for.
