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
  },
  unavailable: {
    heading: "This page is no longer available",
    body: "It was removed from its album. This QR code won't lead anywhere else.",
  },
  preview: {
    withPassword: "You're previewing what visitors see after entering the album's password.",
    withoutPassword:
      "You're previewing what visitors will see. Nobody outside the album's members can open it until an owner sets a password.",
  },
  forget: {
    hint: "On a shared or borrowed device? Forget the album here, and the password will be needed again.",
  },
} as const;
