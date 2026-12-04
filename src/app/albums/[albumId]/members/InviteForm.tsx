"use client";

import { useActionState, useId, useState } from "react";
import { Button } from "@/components/Button/Button";
import { FormMessage } from "@/components/FormMessage/FormMessage";
import { TextField } from "@/components/TextField/TextField";
import { membersCopy } from "@/content/members";
import type { AlbumRole } from "@/lib/album-role";
import formStyles from "../../forms.module.css";
import type { InviteState } from "./invite-state";
import styles from "./page.module.css";

type InviteFormProps = Readonly<{
  action: (previous: InviteState, formData: FormData) => Promise<InviteState>;
}>;

// Editor first: the role most people are invited with
const roleChoices: readonly AlbumRole[] = ["editor", "owner"];

type CopyStatus = "idle" | "copied" | "failed";

const InvitationLink = ({ link }: Readonly<{ link: string }>) => {
  const id = useId();
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopyStatus("copied");
    } catch {
      // Some browsers refuse without permission; the field can still be copied
      setCopyStatus("failed");
    }
  };

  return (
    <div className={styles.link}>
      <label htmlFor={id}>Invitation link</label>
      <div className={styles.linkRow}>
        <input
          id={id}
          className={styles.linkInput}
          value={link}
          readOnly
          onFocus={(event) => event.currentTarget.select()}
        />
        <Button variant="secondary" size="small" onClick={handleCopy}>
          Copy link
        </Button>
      </div>
      <p className={styles.copyStatus} role="status">
        {copyStatus === "copied" && "Link copied."}
        {copyStatus === "failed" && "Couldn't copy. Select the link and copy it yourself."}
      </p>
    </div>
  );
};

export const InviteForm = ({ action }: InviteFormProps) => {
  const [state, formAction, isPending] = useActionState(action, { status: "idle" });
  const errors = state.status === "error" ? state.fieldErrors : {};
  const values = state.status === "error" ? state.values : {};
  const chosenRole = values.role ?? "editor";

  return (
    <div className={styles.invite}>
      {state.status === "invited" && (
        <div className={styles.invited}>
          <FormMessage tone="success">
            {`Invited ${state.email} as ${membersCopy.roles[state.role].label.toLowerCase()}. `}
            {state.emailed ? membersCopy.invite.copyLink : membersCopy.invite.emailFailed}
          </FormMessage>
          <InvitationLink link={state.link} />
          <p className={styles.note}>{membersCopy.invite.linkOnce}</p>
        </div>
      )}

      {/* After an invitation, the form starts empty for the next one */}
      <form className={formStyles.form} action={formAction} noValidate>
        {state.status === "error" && <FormMessage tone="error">{state.message}</FormMessage>}
        <TextField
          label="Email address"
          hint={membersCopy.invite.hint}
          name="email"
          type="email"
          autoComplete="off"
          required
          maxLength={254}
          defaultValue={values.email}
          error={errors.email}
        />
        <fieldset className={formStyles.fieldset}>
          <legend>Role</legend>
          {roleChoices.map((role) => (
            <label className={styles.choice} key={role}>
              <input type="radio" name="role" value={role} defaultChecked={role === chosenRole} />
              <span>
                <span className={styles.choiceLabel}>{membersCopy.roles[role].label}</span>
                <span className={styles.choiceDescription}>
                  {membersCopy.roles[role].description}
                </span>
              </span>
            </label>
          ))}
          {errors.role && <p className={formStyles.error}>{errors.role}</p>}
        </fieldset>
        <div className={formStyles.actions}>
          <Button type="submit" isBusy={isPending}>
            Send invitation
          </Button>
        </div>
      </form>
    </div>
  );
};
