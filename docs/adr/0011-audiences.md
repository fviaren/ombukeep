# 0011. Audiences

- **Status**: Accepted
- **Date**: 2026-12-04
- **Supersedes**: in ADR 0001, decision 3, that an album has one password and
  unlocking any page unlocks the whole album

## Context

Today an album has one password, and whoever knows it sees every page (ADR
0001). Many albums mix pages for different people: a party album with photos
of other people's children, a wedding album with a page only the couple's
families should see, a life story with a few private chapters.

Owners need to keep some pages for some visitors, without a second album and
without accounts for visitors. Whatever is printed still can't change, so the
split has to happen at access time, not in the QR codes.

Photos and videos (M8, M9) come next, so their access checks should include
this from the start.

## Decision

1. **Audiences with their own password.** An album can have audiences, such
   as "Family" and "Friends". Each has a name and its own password, hashed
   like today's album password. Owners create, rename and delete audiences,
   and set their passwords, on the Sharing screen. An album has at most 10.
   Two audiences of one album can't share a password, because the password
   is what tells them apart.
2. **"Everyone" is the album password from M5.** Every album may have one
   audience called "Everyone". The migration turns each existing album
   password into it, and its devices stay signed in. Albums that don't use
   named audiences work exactly as today.
3. **Pages choose who sees them.** A page is either for everyone the album
   is shared with (the default) or for chosen audiences. Owners and editors
   choose this on the page form, from the audiences owners created.
   - A page for everyone is seen by every audience, "Everyone" included.
   - A page for chosen audiences is seen only by them. "Everyone" never sees
     it.
   - The page stores which of the two it is, separately from its list of
     audiences. If its audiences are all deleted, it stays hidden from every
     visitor until someone changes it. Access fails closed, never open.
4. **One device, several audiences.** A device that enters a second
   audience's password keeps the first: it sees every page either audience
   may see. Each audience gets its own access grant (ADR 0001, decision 4),
   and the album's cookie holds one token per audience. Entering a password
   never takes access away.
5. **Hidden pages look like any private page.** A visitor sees only the pages
   their audiences may see, in the album's contents and in the previous and
   next links. Scanning the code of another page shows the same "This album
   is private" screen as any locked page, with the password field, so it
   reveals nothing. Entering that page's audience password there opens it.
   Audience names are never shown to visitors.
6. **Passwords are checked against every audience.** A guess is checked
   against all of the album's audience passwords, so it takes the same time
   whichever matches, or none. The limits on guesses stay per address and
   per album, because a guess isn't aimed at one audience.
7. **Signing out works per audience.** Changing an audience's password, or
   deleting the audience, signs out its devices only. "Sign out all
   visitors" stays, for the whole album.
8. **Previewing as an audience.** Members choose which audience to preview
   as. In a preview, a page that audience can't see shows a note saying so,
   instead of the locked screen.

Members (ADR 0010) aren't affected: they always see every page. No new
dependencies.

## Alternatives considered

- **Only named audiences, no "Everyone".** Every password would belong to a
  named audience, and a page without audiences would be seen by all of them.
  It's one concept fewer, but existing album passwords would have to be
  renamed into an audience, and a party album couldn't give "everyone else"
  a password that sees only the general pages.
- **The latest password replaces the previous one on a device.** Simpler
  cookies, but someone who unlocks a Friends page would lose the Family pages
  they could see a moment before.
- **Only owners choose who sees a page.** Safer for sensitive pages, but
  owners would have to revisit every page an editor adds. Editors are
  trusted to build the album already.
- **Audiences per photo or video.** Finer control, but slow to use and easy
  to get wrong. It stays in "Ideas after launch".
- **A page without audiences left becomes visible to everyone.** That would
  turn deleting an audience into publishing its pages.

## Consequences

- Each access check on visitors' screens, and later on photos and videos,
  asks which pages the device's audiences may see, not only whether it may
  see the album.
- Unlocking costs one password check per audience, up to 10, which is why
  their number is capped.
- The Sharing screen grows a list of audiences, and the page form a "Who can
  see this page" choice.
- Personal invite links (M11) can belong to an audience, through the same
  grants.
