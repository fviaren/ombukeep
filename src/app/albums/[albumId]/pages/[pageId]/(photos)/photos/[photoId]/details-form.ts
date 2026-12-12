import { z } from "zod";
import { photoAltTextMaxLength, photoCaptionMaxLength } from "@/lib/photo";
import type { MediaItemDetails } from "@/server/media/queries";

// The photo editor's fields (ADR 0013, ADR 0015), parsed at the boundary.
// Every field is optional: an empty one is saved as "none".

const optionalText = (max: number, what: string) =>
  z
    .string()
    .trim()
    .max(max, `${what} can be up to ${max} characters.`)
    .transform((value) => (value === "" ? null : value));

const photoDetailsSchema = z.object({
  altText: optionalText(photoAltTextMaxLength, "The description"),
  caption: optionalText(photoCaptionMaxLength, "The caption"),
  takenOn: z
    .union([z.literal(""), z.iso.date({ message: "Enter a full date, or leave it empty." })])
    .transform((value) => (value === "" ? null : value)),
});

export type PhotoDetailsValues = { altText: string; caption: string; takenOn: string };

export const readPhotoDetailsValues = (formData: FormData): PhotoDetailsValues => ({
  altText: String(formData.get("altText") ?? ""),
  caption: String(formData.get("caption") ?? ""),
  takenOn: String(formData.get("takenOn") ?? ""),
});

export const parsePhotoDetails = (
  values: PhotoDetailsValues,
):
  | { success: true; data: MediaItemDetails }
  | { success: false; fieldErrors: Partial<Record<keyof PhotoDetailsValues, string>> } => {
  const parsed = photoDetailsSchema.safeParse(values);
  if (parsed.success) return { success: true, data: parsed.data };
  const fieldErrors: Partial<Record<keyof PhotoDetailsValues, string>> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as keyof PhotoDetailsValues;
    fieldErrors[field] ??= issue.message;
  }
  return { success: false, fieldErrors };
};
