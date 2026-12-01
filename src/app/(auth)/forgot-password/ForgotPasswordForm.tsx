"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { Button } from "@/components/Button/Button";
import { FormMessage } from "@/components/FormMessage/FormMessage";
import { TextField } from "@/components/TextField/TextField";
import { authClient } from "@/lib/auth-client";
import type { FormState } from "../auth-errors";
import { describeAuthError } from "../auth-errors";
import styles from "../form.module.css";

export const ForgotPasswordForm = () => {
  const [state, setState] = useState<FormState>({ status: "idle" });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state.status === "submitting") return;
    const form = new FormData(event.currentTarget);
    setState({ status: "submitting" });

    const { error } = await authClient.requestPasswordReset({
      email: String(form.get("email")),
      redirectTo: "/reset-password",
    });

    if (error) {
      setState({ status: "error", message: describeAuthError(error) });
      return;
    }
    // Same answer whether or not the address has an account
    setState({
      status: "done",
      message:
        "If there's an account for that address, we've sent it a link. It works for one hour.",
    });
  };

  if (state.status === "done") return <FormMessage tone="success">{state.message}</FormMessage>;

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      {state.status === "error" && <FormMessage tone="error">{state.message}</FormMessage>}
      <TextField label="Email" name="email" type="email" autoComplete="email" required />
      <Button type="submit" isBusy={state.status === "submitting"}>
        Send reset link
      </Button>
    </form>
  );
};
