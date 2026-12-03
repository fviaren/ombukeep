import { z } from "zod";

export const papers = ["a4", "letter"] as const;
export type Paper = (typeof papers)[number];

export const paperSizes = {
  a4: { widthCm: 21, heightCm: 29.7 },
  letter: { widthCm: 21.59, heightCm: 27.94 },
} as const satisfies Record<Paper, { widthCm: number; heightCm: number }>;

// What every printer can reach
export const paperMarginCm = 1;

export const stickerSizes = ["regular", "small"] as const;
export type StickerSize = (typeof stickerSizes)[number];

// Both sizes fit 1 cm margins on A4 and on US Letter, so the paper only
// changes the page size, not the layout
export const stickerLayouts = {
  regular: { columns: 3, rows: 4, widthCm: 6, heightCm: 6.25, qrCm: 4 },
  small: { columns: 5, rows: 6, widthCm: 3.6, heightCm: 4.2, qrCm: 2.6 },
} as const satisfies Record<
  StickerSize,
  { columns: number; rows: number; widthCm: number; heightCm: number; qrCm: number }
>;

export const stickersPerSheet = (size: StickerSize) =>
  stickerLayouts[size].columns * stickerLayouts[size].rows;

export type SheetOptions = {
  paper: Paper;
  size: StickerSize;
  withAlbumTitle: boolean;
  // "all" until the owner picks pages; then exactly the ones picked
  pages: "all" | readonly string[];
};

const asList = (value: string | string[] | undefined) =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

const firstOf = (value: string | string[] | undefined) => asList(value)[0];

// Options arrive in the URL, so anything unexpected falls back to the default
// instead of failing
const sheetOptionsSchema = z.object({
  paper: z.preprocess(firstOf, z.enum(papers).catch("a4")),
  size: z.preprocess(firstOf, z.enum(stickerSizes).catch("regular")),
  albumTitle: z.preprocess(firstOf, z.literal("on").optional().catch(undefined)),
  pick: z.preprocess(firstOf, z.literal("1").optional().catch(undefined)),
  page: z.preprocess(asList, z.array(z.string())),
});

export type SearchParams = Record<string, string | string[] | undefined>;

export const parseSheetOptions = (searchParams: SearchParams): SheetOptions => {
  const parsed = sheetOptionsSchema.parse(searchParams);
  return {
    paper: parsed.paper,
    size: parsed.size,
    withAlbumTitle: parsed.albumTitle === "on",
    pages: parsed.pick ? parsed.page : "all",
  };
};

// Splits stickers into printed sheets, so each sheet starts on a new page
export const toSheets = <T>(stickers: readonly T[], perSheet: number) =>
  Array.from({ length: Math.ceil(stickers.length / perSheet) }, (_, index) =>
    stickers.slice(index * perSheet, (index + 1) * perSheet),
  );
