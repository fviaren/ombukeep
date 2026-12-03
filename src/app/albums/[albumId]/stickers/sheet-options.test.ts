import { describe, expect, it } from "vitest";
import { parseSheetOptions, stickerLayouts, stickersPerSheet, toSheets } from "./sheet-options";

describe("sticker sheet options", () => {
  it("default to regular stickers on A4 for every page", () => {
    expect(parseSheetOptions({})).toEqual({
      paper: "a4",
      size: "regular",
      withAlbumTitle: false,
      pages: "all",
    });
  });

  it("read the owner's choices", () => {
    expect(
      parseSheetOptions({ paper: "letter", size: "small", albumTitle: "on", pick: "1", page: "x" }),
    ).toEqual({ paper: "letter", size: "small", withAlbumTitle: true, pages: ["x"] });
  });

  it("keep an empty choice of pages empty", () => {
    expect(parseSheetOptions({ pick: "1" }).pages).toEqual([]);
  });

  it("fall back to defaults for anything unexpected", () => {
    expect(parseSheetOptions({ paper: "a3", size: ["huge", "small"], albumTitle: "yes" })).toEqual({
      paper: "a4",
      size: "regular",
      withAlbumTitle: false,
      pages: "all",
    });
  });

  it("fit both sizes on A4 and Letter with 1 cm margins", () => {
    const printable = { a4: { width: 19, height: 27.7 }, letter: { width: 19.59, height: 25.94 } };
    for (const layout of Object.values(stickerLayouts)) {
      for (const paper of Object.values(printable)) {
        expect(layout.columns * layout.widthCm).toBeLessThanOrEqual(paper.width);
        expect(layout.rows * layout.heightCm).toBeLessThanOrEqual(paper.height);
      }
    }
  });

  it("start a new sheet when one is full", () => {
    const stickers = Array.from({ length: 13 }, (_, index) => index);
    const sheets = toSheets(stickers, stickersPerSheet("regular"));
    expect(sheets.map((sheet) => sheet.length)).toEqual([12, 1]);
    expect(toSheets([], 12)).toEqual([]);
  });
});
