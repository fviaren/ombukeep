import { describe, expect, it } from "vitest";
import {
  parseAlbumForm,
  parseAlbumPasswordForm,
  parsePageForm,
  readPageFormValues,
} from "./form-schemas";

describe("parseAlbumForm", () => {
  it("trims text and turns an empty description into none", () => {
    expect(parseAlbumForm({ title: "  Our trip  ", description: "   " })).toEqual({
      success: true,
      data: { title: "Our trip", description: null },
    });
  });

  it("explains a missing title", () => {
    expect(parseAlbumForm({ title: " ", description: "" })).toEqual({
      success: false,
      fieldErrors: { title: "Give the album a title." },
    });
  });

  it("refuses a title over 120 characters", () => {
    const result = parseAlbumForm({ title: "a".repeat(121), description: "" });
    expect(result.success).toBe(false);
  });
});

describe("parsePageForm", () => {
  it("reads text and a partial date together", () => {
    expect(
      parsePageForm({
        title: "First snow",
        description: "Cold paws.",
        datePrecision: "season",
        dateSeason: "winter",
        dateYear: "2026",
      }),
    ).toEqual({
      success: true,
      data: {
        title: "First snow",
        description: "Cold paws.",
        date: { precision: "season", year: 2026, season: "winter" },
        stickerLabel: null,
        seenBy: { visibility: "everyone" },
      },
    });
  });

  it("reads who sees the page, from checkboxes joined into one value", () => {
    const formData = new FormData();
    formData.set("title", "Sunday lunch");
    formData.set("description", "");
    formData.set("seenBy", "audiences");
    formData.append("audienceIds", "family-id");
    formData.append("audienceIds", "friends-id");
    const result = parsePageForm(readPageFormValues(formData));
    expect(result.success && result.data.seenBy).toEqual({
      visibility: "audiences",
      audienceIds: ["family-id", "friends-id"],
    });
  });

  it("ignores chosen audiences when the page is for everyone", () => {
    const result = parsePageForm({
      title: "At the beach",
      description: "",
      seenBy: "everyone",
      audienceIds: "a,b",
    });
    expect(result.success && result.data.seenBy).toEqual({ visibility: "everyone" });
  });

  it("asks for an audience when the page is only for some", () => {
    expect(parsePageForm({ title: "Sunday lunch", seenBy: "audiences" })).toMatchObject({
      success: false,
      fieldErrors: { seenBy: expect.stringMatching(/at least one audience/) },
    });
    expect(parsePageForm({ title: "Sunday lunch", seenBy: "nobody" }).success).toBe(false);
  });

  it("keeps a trimmed sticker label and refuses one too long to print", () => {
    const base = { title: "The ceremony", description: "" };
    const short = parsePageForm({ ...base, stickerLabel: "  Vows " });
    expect(short.success && short.data.stickerLabel).toBe("Vows");

    const long = parsePageForm({ ...base, stickerLabel: "x".repeat(41) });
    expect(long).toMatchObject({
      success: false,
      fieldErrors: { stickerLabel: expect.stringMatching(/40 characters/) },
    });
  });

  it("reports title and date problems at the same time", () => {
    const result = parsePageForm({
      title: "",
      description: "",
      datePrecision: "year",
      dateYear: "",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(Object.keys(result.fieldErrors).sort()).toEqual(["date", "title"]);
    }
  });
});

describe("parseAlbumPasswordForm", () => {
  it("accepts a few easy words, without the spaces around them", () => {
    expect(parseAlbumPasswordForm({ password: " biscuit loves the beach " })).toEqual({
      success: true,
      data: { password: "biscuit loves the beach" },
    });
  });

  it("asks for at least 8 characters", () => {
    expect(parseAlbumPasswordForm({ password: "   short  " })).toEqual({
      success: false,
      fieldErrors: { password: "Use at least 8 characters." },
    });
    expect(parseAlbumPasswordForm({})).toMatchObject({ success: false });
  });

  it("refuses a password over 128 characters", () => {
    expect(parseAlbumPasswordForm({ password: "a".repeat(129) })).toMatchObject({
      success: false,
      fieldErrors: { password: "Keep the password to 128 characters." },
    });
  });
});
