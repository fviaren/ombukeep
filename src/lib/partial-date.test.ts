import { describe, expect, it } from "vitest";
import type { PartialDate } from "./partial-date";
import {
  comparePartialDates,
  formatPartialDate,
  fromDateColumns,
  parseDateFields,
  partialDateSchema,
  toDateColumns,
} from "./partial-date";

const examples: readonly [PartialDate, string][] = [
  [{ precision: "day", year: 2026, month: 3, day: 14 }, "14 March 2026"],
  [{ precision: "month", year: 2026, month: 8 }, "August 2026"],
  [{ precision: "season", year: 1987, season: "summer" }, "Summer 1987"],
  [{ precision: "year", year: 1987 }, "1987"],
];

describe("formatPartialDate", () => {
  it.each(examples)("shows %o as %s", (date, expected) => {
    expect(formatPartialDate(date)).toBe(expected);
  });
});

describe("partialDateSchema", () => {
  it("accepts 29 February in a leap year only", () => {
    expect(
      partialDateSchema.safeParse({ precision: "day", year: 2028, month: 2, day: 29 }).success,
    ).toBe(true);
    expect(
      partialDateSchema.safeParse({ precision: "day", year: 2027, month: 2, day: 29 }).success,
    ).toBe(false);
  });

  it("refuses years outside the supported range", () => {
    expect(partialDateSchema.safeParse({ precision: "year", year: 1500 }).success).toBe(false);
  });

  it("refuses unknown seasons", () => {
    expect(
      partialDateSchema.safeParse({ precision: "season", year: 2000, season: "monsoon" }).success,
    ).toBe(false);
  });
});

describe("comparePartialDates", () => {
  it("puts southern summer in January, before autumn", () => {
    const summer: PartialDate = { precision: "season", year: 1987, season: "summer" };
    const march: PartialDate = { precision: "month", year: 1987, month: 3 };
    const winter: PartialDate = { precision: "season", year: 1987, season: "winter" };
    const sorted = [winter, march, summer].sort(comparePartialDates);
    expect(sorted).toEqual([summer, march, winter]);
  });

  it("puts a year-only date before dates within that year", () => {
    const year: PartialDate = { precision: "year", year: 2026 };
    const day: PartialDate = { precision: "day", year: 2026, month: 1, day: 1 };
    expect(comparePartialDates(year, day)).toBeLessThan(0);
  });
});

describe("database columns", () => {
  it.each(examples)("round-trips %o", (date) => {
    expect(fromDateColumns(toDateColumns(date))).toEqual(date);
  });

  it("stores no date as empty columns", () => {
    expect(fromDateColumns(toDateColumns(null))).toBeNull();
  });
});

describe("parseDateFields", () => {
  it("reads no date", () => {
    expect(parseDateFields({ datePrecision: "" })).toEqual({ success: true, date: null });
  });

  it("reads an exact day from a date input", () => {
    expect(parseDateFields({ datePrecision: "day", dateDay: "2026-03-14" })).toEqual({
      success: true,
      date: { precision: "day", year: 2026, month: 3, day: 14 },
    });
  });

  it("reads a season", () => {
    expect(
      parseDateFields({ datePrecision: "season", dateSeason: "winter", dateYear: "1987" }),
    ).toEqual({ success: true, date: { precision: "season", year: 1987, season: "winter" } });
  });

  it("explains a missing year", () => {
    const result = parseDateFields({ datePrecision: "month", dateMonth: "3", dateYear: "" });
    expect(result.success).toBe(false);
  });

  it("ignores fields that don't belong to the chosen precision", () => {
    expect(
      parseDateFields({ datePrecision: "year", dateYear: "1999", dateDay: "2026-01-01" }),
    ).toEqual({ success: true, date: { precision: "year", year: 1999 } });
  });
});
