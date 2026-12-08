import { describe, expect, it } from "vitest";
import { parsePhotoDetails } from "./details-form";

describe("photo details form", () => {
  it("trims the fields and saves empty ones as none", () => {
    expect(
      parsePhotoDetails({ altText: "  Fluffy in a box  ", caption: "   ", takenOn: "" }),
    ).toEqual({
      success: true,
      data: { altText: "Fluffy in a box", caption: null, takenOn: null },
    });
  });

  it("keeps a full date", () => {
    expect(parsePhotoDetails({ altText: "", caption: "", takenOn: "2022-05-13" })).toMatchObject({
      success: true,
      data: { takenOn: "2022-05-13" },
    });
  });

  it("explains what's wrong with each field", () => {
    expect(
      parsePhotoDetails({
        altText: "x".repeat(501),
        caption: "y".repeat(301),
        takenOn: "13 May 2022",
      }),
    ).toEqual({
      success: false,
      fieldErrors: {
        altText: "The description can be up to 500 characters.",
        caption: "The caption can be up to 300 characters.",
        takenOn: "Enter a full date, or leave it empty.",
      },
    });
  });

  it("refuses dates that don't exist", () => {
    expect(parsePhotoDetails({ altText: "", caption: "", takenOn: "2022-02-30" }).success).toBe(
      false,
    );
  });
});
