"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { FormMessage } from "@/components/FormMessage/FormMessage";
import { PasswordField } from "@/components/PasswordField/PasswordField";
import type { UnlockState } from "./actions";
import styles from "./visit.module.css";

type UnlockFormProps = Readonly<{
  action: (previous: UnlockState, formData: FormData) => Promise<UnlockState>;
  label: string;
  submitLabel: string;
  // Secondary where the album itself can be opened first
  variant?: "primary" | "secondary";
}>;

export const UnlockForm = ({
  action,
  label,
  submitLabel,
  variant = "primary",
}: UnlockFormProps) => {
  const [state, formAction, isPending] = useActionState(action, { status: "idle" });

  return (
    <form className={styles.unlock} action={formAction}>
      {state.status === "error" && <FormMessage tone="error">{state.message}</FormMessage>}
      {/* Not "current-password": a password manager would offer the
          member's own sign-in password here */}
      <PasswordField label={label} name="password" autoComplete="off" required />
      <div className={styles.wideButton}>
        <Button type="submit" variant={variant} isBusy={isPending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
};
