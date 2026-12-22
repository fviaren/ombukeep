// The product name, read everywhere it appears, so it lives in one place
const name = "Ombukeep";

export const site = {
  name,
  description: "A private digital scrapbook with a QR code for every page.",
  home: {
    heading: "The moments worth keeping",
    lead: "Private albums for a trip, a wedding, a child growing up, a pet or a whole life story.",
    body: "Every page gets its own QR code to stick in your printed scrapbook. The people you share the album with scan it and enter the album's password to see the photos and videos. Nobody else can.",
    status: `${name} is being built. Albums, pages, photos, QR stickers, co-owners and sharing with passwords work; videos are next.`,
  },
  notFound: {
    heading: "We can't find this page",
    body: "The link may be mistyped, or the page may have been removed.",
  },
  footer: {
    note: "© 2026 Felicitas Viarenghi · Private by default",
  },
} as const;
