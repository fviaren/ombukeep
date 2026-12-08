# 0018. File names in upload messages

- **Status**: Accepted
- **Date**: 2026-12-08
- **Supersedes**: in ADR 0013, decision 4, that a file's name is never shown

## Context

ADR 0013 says a photo's file name is never stored or shown. Names like
`IMG_2034.jpg` mean nothing, and names like `Grandma's 90th.jpg` can hold
names, places or dates that shouldn't reach the server or other people.

Without names, the upload screen can only say "1 file was left out" or
"Photo 3: not added". When several photos are picked, the person can't tell
which one to fix. When they pick the same wrong file twice, the message
doesn't change at all, so they can't tell anything happened.

The person uploading already knows their own file names: their browser shows
them in the file picker.

## Decision

1. **The upload screen shows file names to the person who picked them.**
   - Messages name the files: "notes.txt was left out: only JPEG, PNG and
     WebP photos can be added", and each photo in the queue shows its name
     with its status and any problem.
   - Names stay in that browser tab. They're never sent to the server,
     stored, logged or shown to anyone else, and they're gone when the
     person leaves the screen.
   - Photos are still saved without a name, and alt text never comes from
     the file name (ADR 0013).
2. **Every message is announced again, even if its text repeats.** A new
   pick or drop replaces the message, and it's announced to screen readers
   and briefly highlighted, so a repeat is noticed too. The highlight
   respects reduced motion.
3. **Messages can be dismissed.** A message stays until the next pick or
   drop replaces it, or until the person closes it with its "Dismiss"
   button. It never disappears on its own, so there's time to read it
   (WCAG 2.2.1).

## Alternatives considered

- **Keep numbering files ("Photo 3").** Private, but it doesn't say which
  photo failed, so the person has to guess and try again.
- **Show names and send them to the server too, for example to help with
  support.** Nothing needs them there, and it's exactly what ADR 0013 set
  out to avoid.
- **Messages that fade out after a few seconds.** Tidier, but people who
  read slowly or look away miss them.

## Consequences

- Clearer messages, with no change to what the server stores.
- The upload screen keeps file names in memory only while it's open.
- A test checks that the requests the browser sends never contain the file
  name.
