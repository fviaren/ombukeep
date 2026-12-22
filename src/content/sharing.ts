// Help text for sharing an album (ADR 0001, ADR 0011). The people an album is
// shared with are "visitors": owners make albums for all kinds of people.
// Audiences are called "groups" on screen (ADR 0024), and visitors never see
// their names.
export const sharingCopy = {
  withoutPassword:
    "Only the album's members can open it. Set a password to let the people you share it with see its pages when they scan a QR code.",
  withPassword:
    "Anyone with one of this album's passwords can open it by scanning a QR code, and sees the pages shared with that password. Share passwords the way you'd share a house key.",
  passwordHint:
    "At least 8 characters. A few easy words work well, because people type it on a phone: for example, “sunny days by the lake”. Letters are case-sensitive.",
  everyone: {
    intro: "It opens every page except the ones kept for a group.",
    changeNote: "Changing it signs out every device that used the old one.",
    remove:
      "Devices that used it are signed out. Groups keep their own passwords; without any groups, only the album's members can open it.",
  },
  audiences: {
    intro:
      "Keep some pages for some people, such as “Friends”, “Family” or “Colleagues”. Each group has its own password, which opens its own pages and all the pages the general password opens. You choose who can see a page when you add or edit it.",
    none: "No groups yet.",
    changeNote: "Changing it signs out the devices that used the old one.",
    delete:
      "Its devices are signed out. Pages only for this group stay hidden from visitors until someone chooses who sees them.",
  },
  signOut:
    "Every device that opened the album will need a password again. Use this if the album was opened somewhere it shouldn't have been.",
  errors: {
    passwordTaken:
      "Another password of this album is the same. Choose a different one, so it's clear who's who.",
    nameTaken: "There's already a group with that name.",
    limit: "An album can have up to 10 passwords.",
    notFound: "That group no longer exists.",
  },
  stickers: {
    withoutPassword:
      "Nobody else can open these codes yet. Set a password so the people you share the album with can see its pages.",
    withPassword:
      "Each code opens the album at its page. People need one of the album's passwords, and see only the pages shared with it.",
  },
  // Editors can print stickers and preview, but only owners set passwords
  // (ADR 0010), so they're told what it means for the codes
  editor: {
    withoutPassword:
      "Visitors can't open this album yet: one of its owners needs to set a password first. You can already print QR stickers and preview what visitors will see.",
    withPassword:
      "Anyone with one of this album's passwords can open it by scanning a QR code, and sees the pages shared with that password. Only owners can change the passwords.",
    stickersWithoutPassword:
      "Nobody else can open these codes until one of the album's owners sets a password.",
  },
  done: {
    "password-set": "Password saved.",
    "password-removed": "General password removed.",
    "signed-out": "All visitors are signed out. They need a password to open the album again.",
    "audience-added": "Group added.",
    "audience-renamed": "Group renamed.",
    "audience-password-changed": "Password changed. The group's devices are signed out.",
    "audience-deleted": "Group deleted. Its devices are signed out.",
  },
} as const;

export type SharingOutcome = keyof typeof sharingCopy.done;
