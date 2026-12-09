# 0019. Buttons and alignment

- **Status**: Accepted
- **Date**: 2026-12-08

## Context

The owner screens drifted from the design canvas. The buttons were still the
pill-shaped, outlined ones from the first look: ADR 0012 changed colours and
fonts through tokens, but never their shape. Next to the photo tags, with
their small square corners, they looked like they came from another app. The
upload list and the page header were also built differently from the
mockups. The canvas had no dark-mode buttons, so the owner reviewed both
modes on a new board before this decision.

## Decision

1. **Buttons have 6px corners**, close to the tags' 4px, in five kinds:
   - **Main**: filled with the accent (Save, Add photos, Keep it).
   - **Secondary**: an accent outline and accent text, no fill (Edit page,
     Previous, Next).
   - **Tonal**: a light tint of the accent, no border, for buttons that save
     at once (Make cover, Move).
   - **Danger, quiet**: a red outline, for a delete that isn't the screen's
     main action. It opens a confirmation.
   - **Danger**: filled red, to confirm a delete.
2. **Hover is clear in both modes.** Filled buttons get darker, outlined
   ones fill with the tint, and tinted ones get a stronger tint. Keyboard
   focus is a 2px ring in the button's own colour. Dark mode swaps teal for
   mint, as links already do. A test checks every text pairing meets 4.5:1.
3. **Owner screens are left-aligned, with the header spread out.** A small
   capitals label (such as "Page · 2022") sits above the title on the left,
   with the screen's actions on the right. They wrap below on narrow
   screens. Under it, the photos' summary is on the left and storage, with a
   meter, on the right. Visitor screens keep their centred headers (ADR
   0012): they're read like a book's title page, while owner screens are for
   working through.
4. **Deleting a page or an album is on its Edit screen**, under the form,
   with a quiet danger button that opens the confirmation screen. It's a
   rare step, and the header then has only two or three buttons, which fit
   on one row on a phone, as in the design.
5. **Drop areas centre their content.** They're a target to aim at, not
   text to read. Forms stay left-aligned (ADR 0015, decision 9).
6. **The photos being added share one box**, with a summary line ("Adding 8
   photos · 2 done · 3 at a time") and a row with a bar for each photo.

## Alternatives considered

- **Keep the pill buttons.** Friendly, but they clash with the square tags
  and the straight frames of ADR 0012.
- **Everything centred, owner screens too.** More uniform, but centred
  forms and multi-line text are harder to read: each line starts in a
  different place.
- **Secondary buttons filled with the tint, no border.** Calm, but then
  buttons that save at once look the same as ones that only open a screen.

## Consequences

- One shared header component for owner screens, used on the album and page
  screens first and on the rest as they're touched.
- The button tokens and kinds live in the Button component, so screens don't
  style buttons themselves.
