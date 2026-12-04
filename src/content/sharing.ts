// Help text for sharing an album (ADR 0001). The people an album is shared
// with are "visitors": owners make albums for all kinds of people.
export const sharingCopy = {
  withoutPassword:
    "Only the album's members can open it. Set a password to let the people you share it with see its pages when they scan a QR code.",
  withPassword:
    "Anyone with the password can open this album by scanning one of its QR codes. Share it the way you'd share a house key.",
  passwordHint:
    "At least 8 characters. A few easy words work well, because people type it on a phone: for example, “biscuit loves the beach”. Letters are case-sensitive.",
  changeNote: "Changing the password signs out every device that used the old one.",
  signOut:
    "Every device that opened the album will need the password again. Use this if the album was opened somewhere it shouldn't have been.",
  remove: "Only the album's members will be able to open it, and every visitor is signed out.",
  stickers: {
    withoutPassword:
      "Nobody else can open these codes yet. Set a password so the people you share the album with can see its pages.",
    withPassword: "Anyone who scans these codes needs the album's password to see the pages.",
  },
  // Editors can print stickers and preview, but only owners set the
  // password (ADR 0010), so they're told what it means for the codes
  editor: {
    withoutPassword:
      "Visitors can't open this album yet: one of its owners needs to set a password first. You can already print QR stickers and preview what visitors will see.",
    withPassword:
      "Anyone with the album's password can open it by scanning a QR code. Only owners can change the password.",
    stickersWithoutPassword:
      "Nobody else can open these codes until one of the album's owners sets a password.",
  },
  done: {
    "password-set": "Password saved.",
    "password-removed": "Password removed. Only the album's members can open it now.",
    "signed-out": "All visitors are signed out. They need the password to open the album again.",
  },
} as const;

export type SharingOutcome = keyof typeof sharingCopy.done;
