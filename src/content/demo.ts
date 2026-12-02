import type { PartialDate } from "@/lib/partial-date";

type DemoPage = {
  title: string;
  description: string;
  date: PartialDate | null;
  stickerLabel: string | null;
};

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
        {
          title: "Coming home",
          description: "The first car ride and the first nap.",
          date: { precision: "day", year: 2025, month: 11, day: 8 },
          stickerLabel: null,
        },
        {
          title: "First beach day",
          description: "Biscuit discovers that waves are wet.",
          date: { precision: "season", year: 2026, season: "summer" },
          stickerLabel: "Waves are wet!",
        },
        {
          title: "Birthday",
          description: "A dog-safe cake and new friends at the park.",
          date: { precision: "day", year: 2026, month: 9, day: 20 },
          stickerLabel: null,
        },
      ] satisfies DemoPage[],
    },
    {
      title: "A weekend by the sea",
      description: "Three days of salty air, ice cream and too many photos of waves.",
      pages: [
        {
          title: "Arrival",
          description: "The view from the window on the first evening.",
          date: { precision: "month", year: 2026, month: 2 },
          stickerLabel: null,
        },
        {
          title: "The lighthouse",
          description: "Two hundred steps to the top.",
          date: null,
          stickerLabel: "200 steps up",
        },
      ] satisfies DemoPage[],
    },
  ],
} as const;
