// What people see when they open a QR code. Nothing on the locked screen may
// depend on the album or page (ADR 0001).
export const shortLinkCopy = {
  locked: {
    heading: "This album is private",
    body: "Enter the album's password to see this page. If you don't have it, ask the person who shared the album with you.",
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
  // A page visitors may see, but with no photos or description yet (ADR 0015)
  emptyPage: {
    heading: "Nothing on this page yet",
    body: "Its photos haven't been added yet. Come back a little later.",
    toAlbum: "See the rest of the album",
  },
  preview: {
    // The audience is named, since only members preview (ADR 0011)
    seeingAs: (audience: string) =>
      audience === "Everyone"
        ? "You're seeing what visitors see with the password for everyone."
        : `You're seeing what visitors see with the “${audience}” password.`,
    hiddenPage: (audience: string) =>
      `${audience === "Everyone" ? "Visitors with the password for everyone" : `The “${audience}” audience`} can't see this page. Scanning its code shows them the locked screen.`,
    withoutPassword:
      "You're previewing what visitors will see. Nobody outside the album's members can open it until an owner sets a password.",
  },
  forget: {
    hint: "On a shared or borrowed device? Forget the album here, and the password will be needed again.",
  },
} as const;
