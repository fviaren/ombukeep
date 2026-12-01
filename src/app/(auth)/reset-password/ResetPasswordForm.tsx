"use client";

import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { useState } from "react";
import { Button } from "@/components/Button/Button";
import { FormMessage } from "@/components/FormMessage/FormMessage";
import { TextField } from "@/components/TextField/TextField";
import { authClient } from "@/lib/auth-client";
import type { FormState } from "../auth-errors";
import { describeAuthError } from "../auth-errors";
import styles from "../form.module.css";

type ResetPasswordFormProps = Readonly<{ token: string }>;

export const ResetPasswordForm = ({ token }: ResetPasswordFormProps) => {
  const router = useRouter();
  const [state, setState] = useState<FormState>({ status: "idle" });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state.status === "submitting") return;
    const form = new FormData(event.currentTarget);
    setState({ status: "submitting" });

    const { error } = await authClient.resetPassword({
      newPassword: String(form.get("password")),
      token,
    });

    if (error) {
      setState({ status: "error", message: describeAuthError(error) });
      return;
    }
    router.push("/sign-in?reset=done");
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      {state.status === "error" && <FormMessage tone="error">{state.message}</FormMessage>}
      <TextField
        label="New password"
        hint="At least 12 characters. You'll be signed out on all your devices."
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={12}
        maxLength={128}
      />
      <Button type="submit" isBusy={state.status === "submitting"}>
        Save new password
      </Button>
    </form>
  );
};
