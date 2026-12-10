import type { PartialDate } from "@/lib/partial-date";

// A photo from the album's folder in demo/photos (ADR 0014)
export type DemoPhoto = {
  file: string;
  alt: string;
  caption?: string;
};

export type DemoPage = {
  title: string;
  description: string;
  date: PartialDate | null;
  stickerLabel: string | null;
  // In order; the first is the page's cover. None shows how a page with only
  // words looks.
  photos: readonly DemoPhoto[];
  // Names of the album's audiences the page is limited to (ADR 0011)
  onlyFor?: readonly string[];
};

type DemoAudience = { name: string; password: string };

// The public demo account (ADR 0004), with the owner's photos of their cat
// (ADR 0014). The sign-in details and album passwords are meant to be shown
// on the landing page, so visitors can try both sides (ADR 0001). One album
// has a "Family" audience with a page only for it (ADR 0011), and one has no
// password, to show what an album only its members can open looks like.
export const demo = {
  name: "Demo",
  email: "demo@example.com",
  password: "try-the-scrapbook-demo",
  albums: [
    {
      title: "Life with Fluffy",
      description: "A grey cat, a lot of cardboard boxes, and very long naps.",
      photoFolder: "life-with-fluffy",
      visitorPassword: "fluffy fits in every box",
      audiences: [{ name: "Family", password: "fluffy wears a bow tie" }] satisfies DemoAudience[],
      pages: [
        {
          title: "Box inspector",
          description:
            "No box arrives in this house without Fluffy checking it first. Big, small, half-open or flat: he fits in all of them.",
          date: { precision: "year", year: 2024 },
          stickerLabel: "He fits",
          photos: [
            {
              file: "box-inspector-1.jpg",
              alt: "Fluffy sits in a cardboard box and looks up with round yellow eyes",
              caption: "First one in, as always.",
            },
            {
              file: "box-inspector-2.jpg",
              alt: "Fluffy curled up at the bottom of a tall box, looking up at the camera",
            },
            {
              file: "box-inspector-3.jpg",
              alt: "Fluffy lying in a box, looking back over his shoulder",
              caption: "Too small? Never.",
            },
            {
              file: "box-inspector-4.jpg",
              alt: "Fluffy asleep on his side in an open box",
            },
            {
              file: "box-inspector-5.jpg",
              alt: "Fluffy peering out from a flat, torn box on the floor",
            },
          ],
        },
        {
          title: "Nap champion",
          description: "Beds, bathtubs, sunbeams and pillows: anywhere is a good place for a nap.",
          date: null,
          stickerLabel: null,
          photos: [
            {
              file: "nap-champion-5.jpg",
              alt: "Fluffy lounging in stripes of sunlight from the blinds",
              caption: "This sunbeam is taken.",
            },
            {
              file: "nap-champion-1.jpg",
              alt: "Fluffy stretched out on a patterned duvet, one eye half open",
            },
            {
              file: "nap-champion-2.jpg",
              alt: "Fluffy curled up asleep on a bed, his paws tucked in",
            },
            {
              file: "nap-champion-3.jpg",
              alt: "Fluffy asleep on his back while a hand rests on his belly",
            },
            {
              file: "nap-champion-4.jpg",
              alt: "Fluffy curled into a ball, asleep against a black cushion",
            },
            {
              file: "nap-champion-6.jpg",
              alt: "Fluffy dozing with his head on a colourful pillow",
            },
            {
              file: "nap-champion-7.jpg",
              alt: "Fluffy curled into a perfect circle on a white floor",
            },
            {
              file: "nap-champion-8.jpg",
              alt: "Fluffy curled up in an empty bathtub, one eye open",
              caption: "No water, please.",
            },
          ],
        },
        {
          title: "Office assistant",
          description:
            "He takes his job very seriously: keeping the chair warm and the desk covered.",
          date: { precision: "season", year: 2025, season: "winter" },
          stickerLabel: null,
          photos: [
            {
              file: "office-assistant-1.jpg",
              alt: "Fluffy on a blanket on an office chair, looking unimpressed",
            },
            {
              file: "office-assistant-2.jpg",
              alt: "Fluffy sitting on a felt mat on the desk, next to a laptop",
            },
            {
              file: "office-assistant-3.jpg",
              alt: "Fluffy sitting on a black cushion on a desk chair",
            },
            {
              file: "office-assistant-4.jpg",
              alt: "Fluffy lying on the desk with his paws on the mouse pad",
            },
            {
              file: "office-assistant-5.jpg",
              alt: "Fluffy lying on his side under a laptop stand, one eye open",
            },
            {
              file: "office-assistant-6.jpg",
              alt: "Fluffy sitting up tall on the desk, paws on the wrist rest",
              caption: "This meeting could have been a nap.",
            },
          ],
        },
        {
          title: "Big yawns",
          description: "Every yawn looks like a roar. It never is.",
          date: null,
          stickerLabel: null,
          photos: [
            {
              file: "big-yawns-1.jpg",
              alt: "Fluffy mid-yawn, mouth wide open",
            },
            {
              file: "big-yawns-2.jpg",
              alt: "Close-up of Fluffy yawning on his back, one paw in the air",
            },
            {
              file: "big-yawns-3.jpg",
              alt: "Fluffy upside down on the floor, yawning with all his teeth showing",
            },
            {
              file: "big-yawns-4.jpg",
              alt: "Fluffy yawning on a red blanket next to a sock",
            },
          ],
        },
        {
          title: "Hide and seek",
          description: "He always wins, mostly because he falls asleep in his hiding place.",
          date: null,
          stickerLabel: null,
          photos: [
            {
              file: "hide-and-seek-1.jpg",
              alt: "Fluffy peeking out from a gap under wooden furniture",
            },
            {
              file: "hide-and-seek-2.jpg",
              alt: "Fluffy asleep in a laundry basket",
            },
            {
              file: "hide-and-seek-3.jpg",
              alt: "Fluffy tucked inside a backpack, only his head showing",
            },
          ],
        },
        {
          title: "Dressed up",
          description: "A bow tie for special days, and the best seat by the tree at Christmas.",
          date: { precision: "month", year: 2024, month: 12 },
          stickerLabel: "Bow tie day",
          onlyFor: ["Family"],
          photos: [
            {
              file: "dressed-up-1.jpg",
              alt: "Fluffy wearing a mustard bow tie",
            },
            {
              file: "dressed-up-2.jpg",
              alt: "Fluffy lying in front of a lit-up Christmas tree",
            },
          ],
        },
        {
          title: "Vet day",
          description: "Brave, mostly. The photos come once he has forgiven us.",
          date: { precision: "day", year: 2025, month: 3, day: 14 },
          stickerLabel: null,
          photos: [],
        },
      ] satisfies DemoPage[],
    },
    {
      title: "Fluffy's big trip",
      description: "Packing, a flight, and a whole new garden to explore.",
      photoFolder: "fluffys-big-trip",
      visitorPassword: null,
      audiences: [] satisfies DemoAudience[],
      pages: [
        {
          title: "Packing",
          description: "Every suitcase is his suitcase.",
          date: { precision: "month", year: 2025, month: 1 },
          stickerLabel: null,
          photos: [
            {
              file: "packing-1.jpg",
              alt: "Fluffy curled up asleep inside an open suitcase",
              caption: "Packed and ready.",
            },
            {
              file: "packing-2.jpg",
              alt: "Fluffy sitting on clothes in a half-packed suitcase",
            },
            {
              file: "packing-3.jpg",
              alt: "Fluffy asleep on top of a closed suitcase, next to a folded towel",
            },
            {
              file: "packing-4.jpg",
              alt: "Fluffy sitting in a suitcase, eyes half closed",
            },
          ],
        },
        {
          title: "Ready to fly",
          description: "Into the travel bag, and off we go.",
          date: { precision: "month", year: 2025, month: 1 },
          stickerLabel: "Off we go",
          photos: [
            {
              file: "ready-to-fly-1.jpg",
              alt: "Fluffy looking up from inside his travel bag",
            },
            {
              file: "ready-to-fly-2.jpg",
              alt: "A hand scratching Fluffy's chin in the open travel bag",
            },
          ],
        },
        {
          title: "Exploring",
          description: "A garden full of warm bricks, walls to climb and grass to sniff.",
          date: { precision: "season", year: 2025, season: "summer" },
          stickerLabel: null,
          photos: [
            {
              file: "exploring-1.jpg",
              alt: "Fluffy stretched out on warm bricks, looking up at something",
            },
            {
              file: "exploring-2.jpg",
              alt: "Fluffy sitting on a brick wall under green leaves",
            },
            {
              file: "exploring-3.jpg",
              alt: "Fluffy lying in long grass in the sun",
            },
            {
              file: "exploring-4.jpg",
              alt: "Fluffy in a collar with a bell, resting under the bushes",
              caption: "The garden is his now.",
            },
          ],
        },
        {
          title: "Home again",
          description: "Straight back to his favourite box, as if he had never left.",
          date: null,
          stickerLabel: null,
          photos: [],
        },
      ] satisfies DemoPage[],
    },
  ],
} as const;
