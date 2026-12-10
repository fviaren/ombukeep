# 0015. Photo screens

- **Status**: Accepted
- **Date**: 2026-12-07
- **Supersedes**: in ADR 0012, decision 4 (covers keep their shape in rows)
  and the part of decision 5 that puts the page's text card beside the photos

## Context

ADR 0012 chose the look, and ADR 0013 the rules for photos. Before building
the photo screens, the owner reviewed three rounds of mockups on the design
canvas, this time with real demo photos of Fluffy (ADR 0014) instead of
coloured blocks. That showed problems the blocks had hidden:

- Covers that grow to their own shape made the album's contents look like a
  photo gallery. It wasn't clear that each one is a page.
- With the text card beside the photos, a short description left a tall empty
  column, and the photos were squeezed to one side.
- An owner's screen with every photo's fields open doesn't scale to 200
  photos on a page.

## Decision

1. **The album's contents are notebook sheets.**
   - Every page is a portrait kraft sheet of the same size, with a spiral
     binding on the left and one sheet peeking out behind it. Spiral and sheet
     are decoration, hidden from screen readers.
   - Each sheet shows "Page 3" and the photo count at the top, and the title
     (two lines at most) and date at the bottom.
   - The cover sits on the sheet in a white frame with tape, keeping its own
     shape; it shrinks to fit the space between the top and bottom text and
     never covers it.
   - Wide screens show up to three photos: the cover, then the page's earliest
     other photos, smaller. Phones show the cover only.
   - Three sheets per row on wide screens, two on phones.
2. **Visitors don't see empty pages.** A page with no photos and no
   description is left out of the album's contents, the page count, and the
   previous and next links. Members see it as a sheet saying "No photos yet".
3. **A page has its text on top.**
   - The title, date and description sit on a card at the top of the kraft
     sheet, at most about 65 characters wide, so longer text makes the card
     taller, not wider.
   - The photos follow at full width in rows that keep each photo's shape
     (as ADR 0012 decision 4 did for covers).
   - Photo corners are part of each photo's frame, so they always sit on its
     corners: navy in light mode, teal in dark mode.
4. **The full-screen viewer** is dark in both modes, so photos stand out. It
   shows the photo whole in a cream frame, its caption and date, "3 of 5",
   large previous and next buttons and a Close button. Phones can also swipe.
   It's a modal dialog: Escape closes it, and focus returns to the photo that
   opened it.
5. **Owners and editors manage photos in a grid.**
   - Square thumbnails, two per row on phones. The photo's number and its
     labels ("★ Cover", "No description") sit inside the thumbnail, on solid
     backgrounds with a cream border.
   - Choosing a photo opens its editor beside the grid on wide screens, or on
     its own screen on phones, with Previous and Next to go through the page.
   - The editor's form (description, caption, date) has one Save button.
     Previous and Next save too.
   - Below the form, an "On this page" section, saved as soon as it's used:
     "Make this the page cover", with a line under it saying which photo it
     replaces; the photo's position with "Move to 3" and "Move to 5"; and
     Delete, which asks for confirmation.
6. **Uploads.**
   - Owners pick as many photos as they like. They upload three at a time
     (ADR 0013), and the rest wait in a visible queue.
   - The 200-photo limit is only mentioned when fewer than 20 places are
     left. If more photos are picked than fit, the first ones are added and a
     message says how many weren't.
7. **Leaving the screen asks first** when photos are still uploading
   (finished ones are already saved) or the editor has unsaved changes. The
   safe choice, "Stay here" or "Keep editing", is the main button.
8. **Loading.** A page's photo list loads at once (200 at most). Images load
   lazily as they scroll into view, with their stored width and height so
   nothing jumps. Pages and grids use smaller versions; the viewer loads the
   large one. Signed links that expire while a page is open are fetched again.
9. **Button placement.** A form's main button sits on the left, under its
   fields, and fills the width on phones. Actions for the whole screen ("Edit
   page", "Preview as a visitor") stay at the top right.

## Alternatives considered

- **Covers that keep their shape in rows (ADR 0012).** Every photo stays whole,
  but the pages read as a photo gallery, and the mixed sizes made it harder to
  see where one page ends.
- **A torn edge instead of a spiral.** Also liked; it's kept for album themes
  (`docs/roadmap.md`).
- **Three photos per sheet on phones too.** Too small to see anything at two
  sheets per row.
- **The text card beside the photos.** It leaves an empty column under short
  text and squeezes the photos.
- **Every photo's fields open in a list.** Easy to scan for a few photos, too
  heavy for 200.
- **One Save for all photos.** One lost connection could lose a lot of work.
- **A checkbox for the cover.** It reads like a setting on every photo; a
  button that says what it replaces is clearer.
- **Main buttons on the right.** Common in dialogs, but people read a form
  down its left edge and finish there.

## Consequences

- ADR 0012's palette, fonts and frames stay; only the album's contents and
  the page layout change.
- The sheets need the page's first three photos with their sizes, and the
  album's contents must leave out empty pages for visitors, in the same query
  that checks audiences (ADR 0011). Both get tests.
- The grid and editor need a little client-side code (the selected photo, the
  unsaved-changes and leaving warnings); everything else stays server
  rendered.
- Screenshot tests in both modes check the sheets, the photo corners and the
  viewer.
