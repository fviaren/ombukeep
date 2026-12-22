"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { FormMessage } from "@/components/FormMessage/FormMessage";
import { PasswordField } from "@/components/PasswordField/PasswordField";
import { TextField } from "@/components/TextField/TextField";
import { sharingCopy } from "@/content/sharing";
import { audienceNameMaxLength } from "@/lib/audience";
import { albumPasswordMaxLength } from "../../form-schemas";
import type { FormState } from "../../form-state";
import { idleFormState } from "../../form-state";
import styles from "../../forms.module.css";

type Action = (previous: FormState, formData: FormData) => Promise<FormState>;

const useSharingForm = (action: Action) => {
  const [state, formAction, isPending] = useActionState(action, idleFormState);
  return {
    formAction,
    isPending,
    message: state.status === "error" ? state.message : null,
    errors: state.status === "error" ? state.fieldErrors : {},
    values: state.status === "error" ? state.values : {},
  };
};

const NameField = ({
  error,
  defaultValue,
}: Readonly<{ error: string | undefined; defaultValue: string | undefined }>) => (
  <TextField
    label="Name"
    hint="For example, “Friends”, “Family” or “Colleagues”. Only members see it, never visitors."
    name="name"
    autoComplete="off"
    required
    maxLength={audienceNameMaxLength}
    defaultValue={defaultValue}
    error={error}
  />
);

const NewPasswordField = ({
  label,
  error,
}: Readonly<{ label: string; error: string | undefined }>) => (
  <PasswordField
    label={label}
    hint={sharingCopy.passwordHint}
    name="password"
    autoComplete="new-password"
    error={error}
    required
    maxLength={albumPasswordMaxLength}
  />
);

type PasswordFormProps = Readonly<{ action: Action; label: string; submitLabel: string }>;

// Sets or changes one password: the album's, or an audience's
export const PasswordForm = ({ action, label, submitLabel }: PasswordFormProps) => {
  const { formAction, isPending, message, errors } = useSharingForm(action);
  return (
    <form className={styles.form} action={formAction} noValidate>
      {message && <FormMessage tone="error">{message}</FormMessage>}
      <NewPasswordField label={label} error={errors.password} />
      <div className={styles.actions}>
        <Button type="submit" isBusy={isPending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
};

type RenameFormProps = Readonly<{ action: Action; name: string }>;

export const RenameAudienceForm = ({ action, name }: RenameFormProps) => {
  const { formAction, isPending, message, errors, values } = useSharingForm(action);
  return (
    <form className={styles.form} action={formAction} noValidate>
      {message && <FormMessage tone="error">{message}</FormMessage>}
      <NameField error={errors.name} defaultValue={values.name ?? name} />
      <div className={styles.actions}>
        <Button type="submit" variant="secondary" isBusy={isPending}>
          Rename
        </Button>
      </div>
    </form>
  );
};

export const NewAudienceForm = ({ action }: Readonly<{ action: Action }>) => {
  const { formAction, isPending, message, errors, values } = useSharingForm(action);
  return (
    <form className={styles.form} action={formAction} noValidate>
      {message && <FormMessage tone="error">{message}</FormMessage>}
      <NameField error={errors.name} defaultValue={values.name} />
      <NewPasswordField label="Password" error={errors.password} />
      <div className={styles.actions}>
        <Button type="submit" isBusy={isPending}>
          Add group
        </Button>
      </div>
    </form>
  );
};
