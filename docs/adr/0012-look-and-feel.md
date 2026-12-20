# 0012. Look and feel

- **Status**: Accepted
- **Date**: 2026-12-05

## Context

ADR 0007 set up how the app is styled: design tokens in CSS custom
properties, dark mode from the system setting, self-hosted fonts. It left
the palette and fonts to M1, which chose "Paper and terracotta" with
Quicksand and Nunito as a sensible first look. The visitor screens built on
it feel plain, closer to a document than a scrapbook.

Photos come in M8, so the screens visitors see most are about to change.
Before building them, the owner compared three directions and two mixes on a
design canvas, using their own scrapbooks and a few sites as inspiration.

Forces:

- **Warm, calm and personal.** Paper colours, room to breathe, photos that
  stand out. Owners may add more decoration later; the default shouldn't.
- **Accessible in both modes.** WCAG AA contrast for every text colour,
  light and dark, checked by the tokens tests (ADR 0007).
- **Photos come in every shape.** Phones take portrait and landscape
  photos, and owners shouldn't have to arrange them to get a tidy grid.
- **Room to grow.** Composed pages (text, prompts, stickers) and album
  themes are planned after launch (`docs/roadmap.md`). The fonts and frames
  chosen now should work for them.

## Decision

1. **Palette.** A small set of paper colours with two accents:
   - Light: a cream ground, white photo frames, kraft (paper bag) for page
     backgrounds, deep navy for text and teal for links and labels.
   - Dark: an espresso ground, cream photo frames (like printed photos
     spread out on a dark wooden table), light warm text, a lighter mint for
     links and labels, and a darker kraft.
   - The tape on photo frames is mint and yellow in both modes. Yellow is
     only ever decoration. Mint carries text only in dark mode, as the
     lighter shade for links and labels, where it passes contrast on
     espresso; in light mode it's too pale for text, so teal does that job.
2. **Fonts.** Cormorant Garamond for titles, light weights only at large
   sizes. Jost for everything else, with small letterspaced capitals for
   labels such as dates. Both are self-hosted (ADR 0007) and replace
   Quicksand and Nunito.
3. **Photos sit in frames.** Each photo has a white frame (cream in dark
   mode) and a soft shadow. Covers in the album's contents have a strip of
   tape on top; photos on a page have photo corners. Frames are straight,
   not tilted. Tape and corners are decoration, hidden from screen readers.
4. **The album's contents keep each cover's shape.** Covers are laid out in
   rows. Each grows in proportion to its width-to-height ratio, so every row
   has one height whatever the mix and order of portrait and landscape
   covers, and nothing is cropped. The last row doesn't stretch. Reading
   order stays left to right, row by row, the same as the page order.
   Titles and dates sit inside the frame, under the cover. Phones show one
   or two covers per row.
5. **A page is a kraft sheet.** A bar at the top links back to the album,
   and to the previous and next page with "2 of 6" between them. The title,
   date and description sit on a card beside the photos (above them on
   phones), and the photos follow in frames.
6. **The new palette and fonts apply to the whole app at once,** owners'
   screens and sign-in included, by changing the tokens. The new visitor
   layouts arrive with the photo screens in M8.

## Alternatives considered

- **Keep "Paper and terracotta".** No work, but it's the look the owner
  found too plain for the screens visitors see most.
- **Cream and coral, or linen and lilac.** Both were mocked up. Parts of
  them are in the decision (the header, the page layout); as a whole, the
  owner preferred mint and yellow.
- **An even grid with one featured page.** Covers cropped to squares, with
  the album's cover page twice as wide. Tidy, but it hides part of every
  photo and needs a rule for which page is featured.
- **Masonry columns.** Every shape fits, but the browser fills columns top
  to bottom, so the visual order no longer matches the page order for
  keyboard and screen reader users.
- **Tilted frames.** Charming, like a real scrapbook, but busier. They suit
  album themes or composed pages better than the default.
- **Night blue or plum for dark mode.** Night blue with dark frames made
  photos stand out less. Plum is kept as a theme idea.

## Consequences

- Every screen changes look in one step; the tokens tests check contrast
  for the new colours in both modes.
- Photos must store their width and height, so the grid is laid out before
  images load (ADR 0005 already stores them).
- The layout in rows is plain CSS, with no layout library and no new
  dependencies.
- Album themes later change the palette tokens only; plum, coral and lilac
  are candidates.
- The README's screenshots, when they're added in M10, show the new look.
