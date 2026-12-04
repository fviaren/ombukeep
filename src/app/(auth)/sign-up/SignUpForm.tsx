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
import { describeAuthError, isExistingAccountError } from "../auth-errors";
import styles from "../form.module.css";

type SignUpFormProps = Readonly<{ returnTo: string }>;

export const SignUpForm = ({ returnTo }: SignUpFormProps) => {
  const router = useRouter();
  const [state, setState] = useState<FormState>({ status: "idle" });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state.status === "submitting") return;
    const form = new FormData(event.currentTarget);
    setState({ status: "submitting" });

    const { error } = await authClient.signUp.email({
      name: String(form.get("name")),
      email: String(form.get("email")),
      password: String(form.get("password")),
      // Where the link in the confirmation email leads
      callbackURL: returnTo,
    });

    // An existing address gets the same answer as a new one, so the form
    // can't be used to find out who has an account
    if (error && !isExistingAccountError(error)) {
      setState({ status: "error", message: describeAuthError(error) });
      return;
    }
    router.push("/check-email");
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      {state.status === "error" && <FormMessage tone="error">{state.message}</FormMessage>}
      <TextField label="Your name" name="name" autoComplete="name" required maxLength={80} />
      <TextField label="Email" name="email" type="email" autoComplete="email" required />
      <PasswordField
        label="Password"
        hint="At least 12 characters. A few random words work well."
        name="password"
        autoComplete="new-password"
        required
        minLength={12}
        maxLength={128}
      />
      <Button type="submit" isBusy={state.status === "submitting"}>
        Create account
      </Button>
    </form>
  );
};
