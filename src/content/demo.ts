// The public demo account (ADR 0004). Everything here is fictional, and the
// sign-in details are meant to be shown on the landing page.
export const demo = {
  name: "Demo",
  email: "demo@example.com",
  password: "try-the-scrapbook-demo",
  albums: [
    {
      title: "Biscuit's first year",
      description: "A puppy, a lot of chewed shoes, and one very patient cat.",
      pages: [
        { title: "Coming home", description: "The first car ride and the first nap." },
        { title: "First snow", description: "Biscuit discovers that snow is cold." },
        { title: "Birthday", description: "A dog-safe cake and new friends at the park." },
      ],
    },
    {
      title: "A weekend by the sea",
      description: "Three days of salty air, ice cream and too many photos of waves.",
      pages: [
        { title: "Arrival", description: "The view from the window on the first evening." },
        { title: "The lighthouse", description: "Two hundred steps to the top." },
      ],
    },
  ],
} as const;
