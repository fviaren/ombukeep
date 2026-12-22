// What people see when they open a QR code. Nothing on the locked screen may
// depend on the album or page (ADR 0001).
export const shortLinkCopy = {
  locked: {
    heading: "This album is private",
    body: "Enter the password to open the album. You'll start at the page you scanned. If you don't have it, ask the person who shared the album with you.",
    remember:
      "This device will remember the password for a year. Some QR code apps open pages in their own browser, which may ask for it again. Opening the link in your usual browser avoids that.",
    wrongPassword: "That password isn't right. Check it and try again.",
    tooManyGuesses: "Too many wrong passwords were tried. Wait a while and try again.",
    owner: "Is this your album?",
    signIn: "Sign in to see the page",
    // Signed in, but not to an account that's a member: signing in again
    // would only lead back here
    signedInAs: (name: string) =>
      `You're signed in as ${name}, and that account can't see this album without its password.`,
    otherAccount: "Is it yours on another account? Sign out, then sign in with that one.",
  },
  unavailable: {
    heading: "This page is no longer available",
    body: "It was removed from its album. This QR code won't lead anywhere else.",
  },
  albumDeleted: {
    heading: "This album is no longer available",
    body: "It was deleted, so this code doesn't lead anywhere anymore.",
  },
  // The page behind the code was deleted, but its album wasn't (ADR 0024)
  pageDeleted: {
    heading: "This page was deleted",
    locked: "If you have the album's password, enter it to see the other pages.",
    open: "You can still see the album's other pages.",
  },
  // A right password that doesn't open the scanned page. It never says what
  // the page is, or who can see it (ADR 0024).
  notShared: {
    heading: "This page isn't shared with your password",
    open: "Your password works. You can see the album's other pages.",
  },
  noOtherPages: "No other pages are shared with your password right now.",
  toAlbum: "See the album",
  anotherPassword: {
    question: "Do you have another password for this album?",
    label: "Another password",
    // Right, but it changes nothing: without this the screen would look as if
    // the button did nothing
    opensNoPage: "That password is right, but it doesn't open this page either.",
    opensNoOthers: "That password is right, but it doesn't open any other pages either.",
  },
  // A page visitors may see, but with no photos or description yet (ADR 0015)
  emptyPage: {
    heading: "Nothing on this page yet",
    body: "Its photos haven't been added yet. Come back a little later.",
    toAlbum: "See the rest of the album",
  },
  preview: {
    generalPassword: "General password",
    // The group is named, since only members preview (ADR 0011). Null is the
    // general password.
    seeingAs: (group: string | null) =>
      `You're seeing what visitors see with the ${group === null ? "general" : `“${group}”`} password.`,
    hiddenPage: (group: string | null) =>
      `Visitors with the ${group === null ? "general" : `“${group}”`} password can't see this page. Scanning its code tells them it isn't shared with their password.`,
    withoutPassword:
      "You're previewing what visitors will see. Nobody outside the album's members can open it until an owner sets a password.",
  },
  forget: {
    hint: "On a shared or borrowed device? Forget the album here, and the password will be needed again.",
  },
} as const;
