"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { PasswordField } from "@/components/PasswordField/PasswordField";
import { sharingCopy } from "@/content/sharing";
import { albumPasswordMaxLength } from "../../form-schemas";
import type { FormState } from "../../form-state";
import { idleFormState } from "../../form-state";
import styles from "../../forms.module.css";

type AlbumPasswordFormProps = Readonly<{
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  hasPassword: boolean;
}>;

export const AlbumPasswordForm = ({ action, hasPassword }: AlbumPasswordFormProps) => {
  const [state, formAction, isPending] = useActionState(action, idleFormState);
  const errors = state.status === "error" ? state.fieldErrors : {};

  return (
    <form className={styles.form} action={formAction} noValidate>
      <PasswordField
        label={hasPassword ? "New password" : "Password"}
        hint={sharingCopy.passwordHint}
        name="password"
        autoComplete="new-password"
        error={errors.password}
        required
        maxLength={albumPasswordMaxLength}
      />
      <div className={styles.actions}>
        <Button type="submit" isBusy={isPending}>
          {hasPassword ? "Change password" : "Set password"}
        </Button>
      </div>
    </form>
  );
};
