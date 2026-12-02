"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { FormMessage } from "@/components/FormMessage/FormMessage";
import { TextArea } from "@/components/TextArea/TextArea";
import { TextField } from "@/components/TextField/TextField";
import type { DateFieldValues } from "@/lib/partial-date";
import { stickerLabelMaxLength } from "@/lib/sticker-label";
import { DateFields } from "./DateFields";
import { descriptionMaxLength, titleMaxLength } from "./form-schemas";
import type { FormState } from "./form-state";
import { idleFormState } from "./form-state";
import styles from "./forms.module.css";

export type PageFormValues = {
  title: string;
  description: string;
  stickerLabel: string;
} & DateFieldValues;

type PageFormProps = Readonly<{
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  initialValues: PageFormValues;
  submitLabel: string;
  cancelHref: string;
}>;

export const PageForm = ({ action, initialValues, submitLabel, cancelHref }: PageFormProps) => {
  const [state, formAction, isPending] = useActionState(action, idleFormState);
  const values = state.status === "error" ? { ...initialValues, ...state.values } : initialValues;
  const errors = state.status === "error" ? state.fieldErrors : {};

  return (
    <form className={styles.form} action={formAction} noValidate>
      {state.status === "error" && <FormMessage tone="error">{state.message}</FormMessage>}
      <TextField
        label="Title"
        name="title"
        defaultValue={values.title}
        error={errors.title}
        required
        maxLength={titleMaxLength}
      />
      <TextField
        label="Sticker label (optional)"
        hint={`Printed under the page's QR code, up to ${stickerLabelMaxLength} characters. Leave it empty to use the title, shortened if needed.`}
        name="stickerLabel"
        defaultValue={values.stickerLabel}
        error={errors.stickerLabel}
        maxLength={stickerLabelMaxLength}
      />
      <TextArea
        label="Description (optional)"
        hint="The story behind this moment. Line breaks are kept."
        name="description"
        defaultValue={values.description}
        error={errors.description}
        maxLength={descriptionMaxLength}
      />
      {/* Re-mounts with the submitted values when the server sends errors */}
      <DateFields
        key={state.status === "error" ? JSON.stringify(state.values) : "initial"}
        defaultValues={{
          datePrecision: values.datePrecision as DateFieldValues["datePrecision"],
          dateDay: values.dateDay,
          dateMonth: values.dateMonth,
          dateSeason: values.dateSeason,
          dateYear: values.dateYear,
        }}
        error={errors.date}
      />
      <div className={styles.actions}>
        <Button type="submit" isBusy={isPending}>
          {submitLabel}
        </Button>
        <ButtonLink variant="secondary" href={cancelHref}>
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
};
