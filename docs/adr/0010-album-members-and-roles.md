# 0010. Album members and roles

- **Status**: Accepted
- **Date**: 2026-12-03
- **Supersedes**: in ADR 0003, decision 5, that every album traces to one
  owner's account; in ADR 0004, decision 10, that deleting an account removes
  all of its albums

## Context

Albums are often made by more than one person: two parents, a couple
planning a wedding, siblings putting together a life story. Today each album
has exactly one owner (`albums.owner_id`), and every query takes an
`OwnerId`, a type that only a verified session can produce, so forgetting
the owner check is a type error (ADR 0003).

People who help with an album don't all need the same powers. Someone who
adds pages shouldn't necessarily be able to delete the album, change who
can see it or invite others.

Two practical limits shape the design:

- Until the real domain is set up, Resend only delivers email to the
  account owner's own address (ADR 0002), so invitation emails can't be
  relied on yet.
- The demo account's login is public (ADR 0004), so anything it can send by
  email can be abused.

## Decision

1. **Album members with a role.** A new `album_members` table holds one row
   per album and account, with a role: `owner` or `editor`. It is the only
   source of truth for who may change an album. `albums.owner_id` becomes
   `created_by`, kept for information and set to null if that account is
   deleted. The migration makes every album's creator its owner.
2. **What each role can do:**

   | Action                                             | Editor | Owner |
   | -------------------------------------------------- | :----: | :---: |
   | See the album, preview it as a visitor             |  Yes   |  Yes  |
   | Change the album's title and description           |  Yes   |  Yes  |
   | Add, edit, reorder and delete pages (later: media) |  Yes   |  Yes  |
   | Print QR stickers                                  |  Yes   |  Yes  |
   | Manage sharing (passwords, later audiences)        |   No   |  Yes  |
   | Invite and remove members, change roles            |   No   |  Yes  |
   | Delete the album                                   |   No   |  Yes  |

3. **Proof of membership in the types.** `OwnerId` is replaced by `UserId`,
   still only produced from a verified session. A query for an album's data
   takes an `AlbumMembership`, a branded value naming the album and the
   role, which only the membership check can produce. Actions that need an
   owner ask for one with the owner role. Forgetting the check, or checking
   for the wrong role, stays a type error. A non-member gets the same 404 as
   an album that doesn't exist.
4. **Invitations by email, accepted by that email only.** An owner invites an
   email address with a role. The invitation stores a hash of a random token,
   the role, who invited, and when it expires (7 days). The link works once,
   and only for someone signed in with the invited address (email is
   verified at sign-up, ADR 0004). Opening the link shows a "Join album"
   button; joining happens on that click, never on opening, so link previews
   in email and chat apps can't accept it. A forwarded link is useless to
   anyone else.
5. **Email and a link to copy.** The invitation is emailed, and the owner
   also sees the link with a "Copy link" button, so they can send it
   themselves while email delivery is limited. Because of decision 4, a
   copied link is as safe as an emailed one.
6. **Limits on invitations.** The demo account can't invite anyone. Other
   accounts can send up to 20 invitations a day, stored in the database like
   the other limits.
7. **An album always has an owner.** The last owner can't leave the album or
   be made an editor; they first make someone else an owner, or delete the
   album. Any other member can leave at any time.
8. **Deleting an account** removes the person's memberships, and deletes the
   albums where they were the last owner, with everything in them. Albums
   with other owners stay.

Access for visitors (ADR 0001) doesn't change: members never need the album
password, and visitors never become members.

No new dependencies.

## Alternatives considered

- **Keep one owner and add `album_editors`.** Smaller, but two parents
  couldn't both manage sharing or delete the album, and "who owns it"
  would depend on who happened to create it.
- **More roles** (for example, a "contributor" who can only add pages). It
  can be added later as another value; two roles cover what's planned and
  keep the screens simple.
- **Anyone with the invitation link can join.** Simpler, and no need for
  the same email address, but a forwarded or leaked link would let a
  stranger edit the album.
- **Accept on opening the link.** One click fewer, but email and chat apps
  open links to build previews, which would accept invitations nobody
  clicked.
- **Email only.** Cleaner, but it wouldn't work for anyone else until the
  domain is set up.

## Consequences

- Every query and action that touches album data changes once, from
  `OwnerId` to `AlbumMembership`. Photos and videos (M8, M9) are written
  against roles from the start.
- "Your albums" lists every album the person belongs to, with their role.
- There's a new Members screen, a new invitation page and a new email.
- People with two email addresses must accept with the one that was
  invited, so the invitation screen has to explain which address it's for.
- The demo can show the Members screen, but not send invitations.
