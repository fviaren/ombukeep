import { site } from "./site";

// Help text for album members and invitations (ADR 0010). Members make the
// album together; visitors only look at it, and never become members.
export const membersCopy = {
  intro:
    "Members can add and change pages. Visitors who scan a QR code only see the album, and don't appear here.",
  roles: {
    owner: {
      label: "Owner",
      description:
        "Can do everything: change pages, manage sharing, invite and remove members, and delete the album.",
    },
    editor: {
      label: "Editor",
      description:
        "Can change the album and its pages, and print QR stickers. Can't manage sharing or members, or delete the album.",
    },
  },
  editorNote: "Only owners can invite people or change who's a member.",
  invite: {
    hint: "They need an account with this email address to join. The invitation works for 7 days.",
    copyLink:
      "We've emailed the invitation. If it doesn't arrive, copy the link and send it yourself: it only works for the address you invited.",
    emailFailed:
      "The email couldn't be sent. Copy the link and send it yourself: it only works for the address you invited.",
    linkOnce: "The link is shown only now. To get a new one, invite the same address again.",
    demo: "The demo can't send invitations. In your own account, this is where you invite people to help with an album.",
    alreadyMember: "That person is already a member of this album.",
    limit: "You've sent a lot of invitations today. Try again tomorrow.",
  },
  pendingNote: "Inviting the same address again replaces its earlier link.",
  lastOwner:
    "You're the album's only owner. Make someone else an owner before you leave, or delete the album.",
  leave: "You'll no longer see the album in your list. An owner can invite you again.",
  done: {
    "role-changed": "Role changed.",
    removed: "Member removed.",
    cancelled: "Invitation cancelled.",
    "last-owner": "An album always needs an owner. Make someone else an owner first.",
  },
  invitation: {
    signedOut: {
      heading: "You're invited to an album",
      body: `Sign in to see the invitation. New to ${site.name}? Create an account with the email address the invitation was sent to.`,
    },
    otherEmail: {
      heading: "This invitation is for another email address",
      body: "Sign out, then sign in or create an account with the address the invitation was sent to. Or ask for an invitation to the address you're using now.",
    },
    ended: {
      heading: "This invitation can't be used",
      body: "It has expired, was already used, or was cancelled. Ask the person who invited you to send a new one.",
    },
  },
} as const;

export type MembersOutcome = keyof typeof membersCopy.done;
