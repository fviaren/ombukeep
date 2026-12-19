import type { MetadataTags } from "mediabunny";

// The day a video was recorded, from the original file, before conversion
// leaves everything like it behind (ADR 0021). Null when the file doesn't
// say, or says something a camera wouldn't.

// Some cameras and apps leave a date from before digital video
const firstYear = 1990;

const isoDay = (year: number, month: number, day: number) => {
  const date = new Date(Date.UTC(year, month - 1, day));
  const isReal = date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isReal && year >= firstYear && year <= 9999 ? date.toISOString().slice(0, 10) : null;
};

export const recordedOn = ({ raw, creationTime }: MetadataTags): string | null => {
  // iPhones write the local time, such as "2026-05-13T23:03:22+0900". Its
  // first part is the day where the video was recorded, wherever it's added.
  const local = raw?.["com.apple.quicktime.creationdate"];
  const match = typeof local === "string" ? /^(\d{4})-(\d{2})-(\d{2})/.exec(local) : null;
  if (match) return isoDay(Number(match[1]), Number(match[2]), Number(match[3]));
  // Others only write the moment, so it's the day on this device's clock
  return creationTime
    ? isoDay(creationTime.getFullYear(), creationTime.getMonth() + 1, creationTime.getDate())
    : null;
};
