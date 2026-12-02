// What people see when they scan a sticker without access to the album.
// Nothing here may depend on the album or page (ADR 0001).
export const shortLinkCopy = {
  private: {
    heading: "This album is private",
    body: "The page behind this QR code belongs to a private album. Only the person who made it can open it for now.",
    owner: "Made this album?",
    signIn: "Sign in to see the page",
  },
  unavailable: {
    heading: "This page is no longer available",
    body: "Its owner removed it from the album. This QR code won't lead anywhere else.",
  },
} as const;
