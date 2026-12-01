"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { FormMessage } from "@/components/FormMessage/FormMessage";
import { TextArea } from "@/components/TextArea/TextArea";
import { TextField } from "@/components/TextField/TextField";
import { descriptionMaxLength, titleMaxLength } from "./form-schemas";
import type { FormState } from "./form-state";
import { idleFormState } from "./form-state";
import styles from "./forms.module.css";

type AlbumFormProps = Readonly<{
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  initialValues?: { title: string; description: string };
  submitLabel: string;
  cancelHref: string;
}>;

export const AlbumForm = ({ action, initialValues, submitLabel, cancelHref }: AlbumFormProps) => {
  const [state, formAction, isPending] = useActionState(action, idleFormState);
  const values = state.status === "error" ? state.values : initialValues;
  const errors = state.status === "error" ? state.fieldErrors : {};

  return (
    <form className={styles.form} action={formAction} noValidate>
      {state.status === "error" && <FormMessage tone="error">{state.message}</FormMessage>}
      <TextField
        label="Title"
        name="title"
        defaultValue={values?.title}
        error={errors.title}
        required
        maxLength={titleMaxLength}
      />
      <TextArea
        label="Description (optional)"
        hint="What's this album about? Line breaks are kept."
        name="description"
        defaultValue={values?.description ?? ""}
        error={errors.description}
        maxLength={descriptionMaxLength}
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
