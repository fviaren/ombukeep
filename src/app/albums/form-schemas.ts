import { z } from "zod";
import { albumRoles } from "@/lib/album-role";
import type { PageSeenBy } from "@/lib/audience";
import { audienceNameMaxLength, pageVisibilities } from "@/lib/audience";
import { parseDateFields } from "@/lib/partial-date";
import { stickerLabelMaxLength } from "@/lib/sticker-label";

export const titleMaxLength = 120;
export const descriptionMaxLength = 2000;

const title = (what: string) =>
  z
    .string()
    .trim()
    .min(1, `Give the ${what} a title.`)
    .max(titleMaxLength, `Keep the title to ${titleMaxLength} characters.`);

const description = z
  .string()
  .trim()
  .max(descriptionMaxLength, `Keep the description to ${descriptionMaxLength} characters.`)
  .transform((value) => value || null);

export const albumFormSchema = z.object({ title: title("album"), description });

const stickerLabel = z
  .string()
  .trim()
  .max(stickerLabelMaxLength, `Keep the sticker label to ${stickerLabelMaxLength} characters.`)
  .default("")
  .transform((value) => value || null);

const pageTextSchema = z.object({ title: title("page"), description, stickerLabel });

// Visitors type it on a phone, so length is the only rule; the limit on
// guesses does the rest (ADR 0001)
export const albumPasswordMinLength = 8;
export const albumPasswordMaxLength = 128;

const albumPasswordFormSchema = z.object({
  password: z
    .string()
    .trim()
    .min(albumPasswordMinLength, `Use at least ${albumPasswordMinLength} characters.`)
    .max(albumPasswordMaxLength, `Keep the password to ${albumPasswordMaxLength} characters.`),
});

// A named audience, such as "Family" (ADR 0011)
const audienceName = z
  .string()
  .trim()
  .min(1, "Give the audience a name, like “Family”.")
  .max(audienceNameMaxLength, `Keep the name to ${audienceNameMaxLength} characters.`);

const audienceFormSchema = z.object({
  name: audienceName,
  password: albumPasswordFormSchema.shape.password,
});

const audienceNameFormSchema = z.object({ name: audienceName });

// Who to invite to an album, and as what (ADR 0010)
const invitationFormSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter an email address, like name@example.com.").max(254)),
  role: z.enum(albumRoles, "Choose a role."),
});

// Reads every form field as a string, so errors can send them back
export const readFormValues = (formData: FormData) =>
  Object.fromEntries(
    [...formData.entries()]
      .filter(([key]) => !key.startsWith("$"))
      .map(([key, value]) => [key, typeof value === "string" ? value : ""]),
  );

const firstErrors = (error: z.ZodError) =>
  Object.fromEntries(
    Object.entries(z.flattenError(error).fieldErrors).map(([field, messages]) => [
      field,
      (messages as string[] | undefined)?.[0],
    ]),
  );

export const parseAlbumForm = (values: Record<string, string>) => {
  const parsed = albumFormSchema.safeParse(values);
  return parsed.success
    ? ({ success: true, data: parsed.data } as const)
    : ({ success: false, fieldErrors: firstErrors(parsed.error) } as const);
};

// Who can see a page (ADR 0011). The chosen audiences arrive as one
// comma-separated value, so they survive being sent back with errors.
const seenBySchema = z
  .object({
    seenBy: z.enum(pageVisibilities).default("everyone"),
    audienceIds: z
      .string()
      .default("")
      .transform((value) => value.split(",").filter(Boolean)),
  })
  .transform(({ seenBy, audienceIds }, context): PageSeenBy => {
    if (seenBy === "everyone") return { visibility: "everyone" };
    const [first, ...rest] = audienceIds;
    if (first === undefined) {
      context.addIssue({
        code: "custom",
        path: ["seenBy"],
        message: "Choose at least one audience, or make the page for everyone.",
      });
      return z.NEVER;
    }
    return { visibility: "audiences", audienceIds: [first, ...rest] };
  });

// Checkboxes send one value each; they're joined into one for the schema
export const readPageFormValues = (formData: FormData) => ({
  ...readFormValues(formData),
  audienceIds: formData
    .getAll("audienceIds")
    .filter((value): value is string => typeof value === "string")
    .join(","),
});

export const parsePageForm = (values: Record<string, string>) => {
  const text = pageTextSchema.safeParse(values);
  const date = parseDateFields(values);
  const seenBy = seenBySchema.safeParse(values);
  const fieldErrors = {
    ...(text.success ? {} : firstErrors(text.error)),
    ...(date.success ? {} : { date: date.message }),
    ...(seenBy.success ? {} : firstErrors(seenBy.error)),
  };
  if (!text.success || !date.success || !seenBy.success) {
    return { success: false, fieldErrors } as const;
  }
  return { success: true, data: { ...text.data, date: date.date, seenBy: seenBy.data } } as const;
};

export const parseAlbumPasswordForm = (values: Record<string, string>) => {
  const parsed = albumPasswordFormSchema.safeParse(values);
  return parsed.success
    ? ({ success: true, data: parsed.data } as const)
    : ({ success: false, fieldErrors: firstErrors(parsed.error) } as const);
};

export const parseInvitationForm = (values: Record<string, string>) => {
  const parsed = invitationFormSchema.safeParse(values);
  return parsed.success
    ? ({ success: true, data: parsed.data } as const)
    : ({ success: false, fieldErrors: firstErrors(parsed.error) } as const);
};

export const parseAudienceForm = (values: Record<string, string>) => {
  const parsed = audienceFormSchema.safeParse(values);
  return parsed.success
    ? ({ success: true, data: parsed.data } as const)
    : ({ success: false, fieldErrors: firstErrors(parsed.error) } as const);
};

export const parseAudienceNameForm = (values: Record<string, string>) => {
  const parsed = audienceNameFormSchema.safeParse(values);
  return parsed.success
    ? ({ success: true, data: parsed.data } as const)
    : ({ success: false, fieldErrors: firstErrors(parsed.error) } as const);
};
