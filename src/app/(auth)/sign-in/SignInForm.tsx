"use client";

import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { useState } from "react";
import { Button } from "@/components/Button/Button";
import { FormMessage } from "@/components/FormMessage/FormMessage";
import { PasswordField } from "@/components/PasswordField/PasswordField";
import { TextField } from "@/components/TextField/TextField";
import { authClient } from "@/lib/auth-client";
import type { FormState } from "../auth-errors";
import { describeAuthError } from "../auth-errors";
import styles from "../form.module.css";

type SignInFormProps = Readonly<{ notice?: string | undefined; returnTo: string }>;

export const SignInForm = ({ notice, returnTo }: SignInFormProps) => {
  const router = useRouter();
  const [state, setState] = useState<FormState>({ status: "idle" });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state.status === "submitting") return;
    const form = new FormData(event.currentTarget);
    setState({ status: "submitting" });

    const { error } = await authClient.signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });

    if (error) {
      setState({ status: "error", message: describeAuthError(error) });
      return;
    }
    router.push(returnTo);
    router.refresh();
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      {state.status === "error" && <FormMessage tone="error">{state.message}</FormMessage>}
      {state.status === "idle" && notice && <FormMessage tone="success">{notice}</FormMessage>}
      <TextField label="Email" name="email" type="email" autoComplete="email" required />
      <PasswordField label="Password" name="password" autoComplete="current-password" required />
      <Button type="submit" isBusy={state.status === "submitting"}>
        Sign in
      </Button>
    </form>
  );
};
