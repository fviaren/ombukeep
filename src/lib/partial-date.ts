import { z } from "zod";

// A date as precise as the owner knows it: an exact day, a month, a season
// or just a year. "Summer 1987" is as valid as "14 March 2026".

export const precisions = ["day", "month", "season", "year"] as const;
export type Precision = (typeof precisions)[number];

export const seasons = ["summer", "autumn", "winter", "spring"] as const;
export type Season = (typeof seasons)[number];

export type PartialDate =
  | { precision: "day"; year: number; month: number; day: number }
  | { precision: "month"; year: number; month: number }
  | { precision: "season"; year: number; season: Season }
  | { precision: "year"; year: number };

export const minYear = 1800;
export const maxYear = 2200;

const year = z.number().int().min(minYear).max(maxYear);
const month = z.number().int().min(1).max(12);

const daysInMonth = (yearValue: number, monthValue: number) =>
  new Date(Date.UTC(yearValue, monthValue, 0)).getUTCDate();

export const partialDateSchema = z
  .discriminatedUnion("precision", [
    z.object({ precision: z.literal("day"), year, month, day: z.number().int().min(1).max(31) }),
    z.object({ precision: z.literal("month"), year, month }),
    z.object({ precision: z.literal("season"), year, season: z.enum(seasons) }),
    z.object({ precision: z.literal("year"), year }),
  ])
  .superRefine((date, context) => {
    if (date.precision === "day" && date.day > daysInMonth(date.year, date.month)) {
      context.addIssue({ code: "custom", path: ["day"], message: "That day doesn't exist" });
    }
  });

// Seasons follow the southern hemisphere: summer is December to February.
// For sorting, each season sits at its middle month, so "Summer 1987" comes
// in January 1987.
const seasonMiddleMonth: Record<Season, number> = {
  summer: 1,
  autumn: 4,
  winter: 7,
  spring: 10,
};

const sortValue = (date: PartialDate) => {
  switch (date.precision) {
    case "day":
      return date.year * 10_000 + date.month * 100 + date.day;
    case "month":
      return date.year * 10_000 + date.month * 100;
    case "season":
      return date.year * 10_000 + seasonMiddleMonth[date.season] * 100;
    case "year":
      return date.year * 10_000;
  }
};

export const comparePartialDates = (a: PartialDate, b: PartialDate) => sortValue(a) - sortValue(b);

const dayFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const monthFormat = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export const formatPartialDate = (date: PartialDate) => {
  switch (date.precision) {
    case "day":
      return dayFormat.format(Date.UTC(date.year, date.month - 1, date.day));
    case "month":
      return monthFormat.format(Date.UTC(date.year, date.month - 1, 1));
    case "season":
      return `${date.season.charAt(0).toUpperCase()}${date.season.slice(1)} ${date.year}`;
    case "year":
      return String(date.year);
  }
};

const pad = (value: number) => String(value).padStart(2, "0");

// For <time dateTime>: as precise as the date itself. A season has no
// standard format, so it falls back to its year.
export const toDateTimeAttribute = (date: PartialDate) => {
  switch (date.precision) {
    case "day":
      return `${date.year}-${pad(date.month)}-${pad(date.day)}`;
    case "month":
      return `${date.year}-${pad(date.month)}`;
    case "season":
    case "year":
      return String(date.year);
  }
};

// The same date as database columns, and back (see the pages table)

export type PartialDateColumns = {
  datePrecision: Precision | null;
  dateYear: number | null;
  dateMonth: number | null;
  dateDay: number | null;
  dateSeason: Season | null;
};

export const toDateColumns = (date: PartialDate | null): PartialDateColumns => ({
  datePrecision: date?.precision ?? null,
  dateYear: date?.year ?? null,
  dateMonth: date && "month" in date ? date.month : null,
  dateDay: date?.precision === "day" ? date.day : null,
  dateSeason: date?.precision === "season" ? date.season : null,
});

export const fromDateColumns = (columns: PartialDateColumns): PartialDate | null => {
  if (!columns.datePrecision) return null;
  return partialDateSchema.parse({
    precision: columns.datePrecision,
    year: columns.dateYear ?? undefined,
    month: columns.dateMonth ?? undefined,
    day: columns.dateDay ?? undefined,
    season: columns.dateSeason ?? undefined,
  });
};

// Form fields for a date, as sent by the page form

const optionalNumber = z
  .string()
  .trim()
  .default("")
  .transform((value) => (value === "" ? undefined : Number(value)));

const dateFieldsSchema = z.object({
  datePrecision: z.union([z.literal(""), z.enum(precisions)]).default(""),
  dateDay: z.string().trim().default(""),
  dateMonth: optionalNumber,
  dateSeason: z.string().trim().default(""),
  dateYear: optionalNumber,
});

export type DateFieldValues = {
  datePrecision: Precision | "";
  dateDay: string;
  dateMonth: string;
  dateSeason: string;
  dateYear: string;
};

// Prefills the date fields when editing a page
export const toDateFieldValues = (date: PartialDate | null): DateFieldValues => ({
  datePrecision: date?.precision ?? "",
  dateDay: date?.precision === "day" ? toDateTimeAttribute(date) : "",
  dateMonth: date && "month" in date ? String(date.month) : "",
  dateSeason: date?.precision === "season" ? date.season : "",
  dateYear: date && date.precision !== "day" ? String(date.year) : "",
});

export type DateFieldsResult =
  { success: true; date: PartialDate | null } | { success: false; message: string };

export const parseDateFields = (fields: Record<string, unknown>): DateFieldsResult => {
  const parsedFields = dateFieldsSchema.safeParse(fields);
  if (!parsedFields.success) return { success: false, message: "Check the date." };
  const { datePrecision, dateDay, dateMonth, dateSeason, dateYear } = parsedFields.data;

  if (datePrecision === "") return { success: true, date: null };

  const candidate = (() => {
    switch (datePrecision) {
      case "day": {
        const [y, m, d] = dateDay.split("-").map(Number);
        return { precision: "day", year: y, month: m, day: d };
      }
      case "month":
        return { precision: "month", year: dateYear, month: dateMonth };
      case "season":
        return { precision: "season", year: dateYear, season: dateSeason };
      case "year":
        return { precision: "year", year: dateYear };
    }
  })();

  const parsed = partialDateSchema.safeParse(candidate);
  if (!parsed.success) {
    const message =
      datePrecision === "day"
        ? "Enter a real date, such as 14 March 2026."
        : `Enter a year between ${minYear} and ${maxYear}${datePrecision === "year" ? "" : `, and choose the ${datePrecision}`}.`;
    return { success: false, message };
  }
  return { success: true, date: parsed.data };
};
