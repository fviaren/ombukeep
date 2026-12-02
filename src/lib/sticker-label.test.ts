import { describe, expect, it } from "vitest";
import { stickerLabelFor, stickerLabelMaxLength } from "./sticker-label";

describe("sticker labels", () => {
  it("use the page's own label when it has one", () => {
    expect(stickerLabelFor({ title: "The ceremony at the old church", stickerLabel: "Vows" })).toBe(
      "Vows",
    );
  });

  it("use the title when it fits", () => {
    expect(stickerLabelFor({ title: "First steps", stickerLabel: null })).toBe("First steps");
  });

  it("shorten long titles at a word boundary", () => {
    const label = stickerLabelFor({
      title: "The day we drove all the way to the coast and back again",
      stickerLabel: null,
    });
    expect(label).toBe("The day we drove all the way to the…");
    expect(label.length).toBeLessThanOrEqual(stickerLabelMaxLength);
  });

  it("cut a long word when there's no space to break at", () => {
    const label = stickerLabelFor({ title: "a".repeat(60), stickerLabel: null });
    expect(label).toBe(`${"a".repeat(stickerLabelMaxLength - 1)}…`);
  });
});
