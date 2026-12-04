import { z } from "zod";
import { albumRoles } from "@/lib/album-role";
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

export const parsePageForm = (values: Record<string, string>) => {
  const text = pageTextSchema.safeParse(values);
  const date = parseDateFields(values);
  const fieldErrors = {
    ...(text.success ? {} : firstErrors(text.error)),
    ...(date.success ? {} : { date: date.message }),
  };
  if (!text.success || !date.success) return { success: false, fieldErrors } as const;
  return { success: true, data: { ...text.data, date: date.date } } as const;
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
