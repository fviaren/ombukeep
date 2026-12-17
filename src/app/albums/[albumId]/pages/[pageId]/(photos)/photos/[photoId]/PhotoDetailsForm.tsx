"use client";

import { useActionState, useMemo, useState } from "react";
import { Button } from "@/components/Button/Button";
import { FormMessage } from "@/components/FormMessage/FormMessage";
import { TextArea } from "@/components/TextArea/TextArea";
import { TextField } from "@/components/TextField/TextField";
import { idleFormState } from "@/app/albums/form-state";
import type { MediaKind } from "@/lib/media";
import { photoAltTextMaxLength, photoCaptionMaxLength } from "@/lib/photo";
import type { LeaveWarning } from "../../LeaveWarnings";
import { useLeaveWarning } from "../../LeaveWarnings";
import type { PhotoFormState } from "./actions";
import type { PhotoDetailsValues } from "./details-form";
import { itemNames } from "./item-names";
import { useShowConfirmation } from "./PhotoConfirmation";
import styles from "./PhotoPanel.module.css";

type PhotoDetailsFormProps = Readonly<{
  action: (state: PhotoFormState, formData: FormData) => Promise<PhotoFormState>;
  kind: MediaKind;
  number: number;
  saved: PhotoDetailsValues;
  hasPrevious: boolean;
  hasNext: boolean;
}>;

const valuesOf = (form: HTMLFormElement): PhotoDetailsValues => {
  const data = new FormData(form);
  return {
    altText: String(data.get("altText") ?? ""),
    caption: String(data.get("caption") ?? ""),
    takenOn: String(data.get("takenOn") ?? ""),
  };
};

const isSame = (a: PhotoDetailsValues, b: PhotoDetailsValues) =>
  a.altText === b.altText && a.caption === b.caption && a.takenOn === b.takenOn;

// One Save for the photo's fields; Previous and Next save too, when
// something changed (ADR 0015)
export const PhotoDetailsForm = ({
  action,
  kind,
  number,
  saved,
  hasPrevious,
  hasNext,
}: PhotoDetailsFormProps) => {
  const { noun } = itemNames[kind];
  const show = useShowConfirmation();
  const [isDirty, setIsDirty] = useState(false);
  // Saving stays on this photo without reloading, so the screen doesn't jump
  const [state, formAction, isPending] = useActionState(
    async (previous: PhotoFormState, formData: FormData) => {
      const result = await action(previous, formData);
      if (result.status === "saved") {
        setIsDirty(false);
        show({ status: "done", message: "Saved." });
      }
      return result;
    },
    idleFormState,
  );
  const values = state.status === "error" ? (state.values as PhotoDetailsValues) : saved;
  const errors = state.status === "error" ? state.fieldErrors : {};

  const leaveWarning = useMemo<LeaveWarning | null>(
    () =>
      isDirty
        ? {
            title: "Leave without saving?",
            message: `Your changes to ${noun} ${number} aren't saved yet.`,
            stay: "Keep editing",
            leave: "Leave without saving",
          }
        : null,
    [isDirty, noun, number],
  );
  useLeaveWarning(leaveWarning);

  return (
    <form
      action={formAction}
      className={styles.form}
      onInput={(event) => setIsDirty(!isSame(valuesOf(event.currentTarget), saved))}
    >
      {state.status === "error" && <FormMessage tone="error">{state.message}</FormMessage>}
      <TextArea
        label="Description for screen readers"
        hint={`What's in the ${noun}, for people who can't see it.`}
        name="altText"
        rows={3}
        maxLength={photoAltTextMaxLength}
        defaultValue={values.altText}
        error={errors.altText}
      />
      <TextField
        label="Caption"
        hint={`Optional. Shown with the ${noun}.`}
        name="caption"
        maxLength={photoCaptionMaxLength}
        defaultValue={values.caption}
        error={errors.caption}
      />
      <TextField
        label="Date"
        hint={`Filled in from the ${noun} when it has one. You can change or clear it.`}
        name="takenOn"
        type="date"
        defaultValue={values.takenOn}
        error={errors.takenOn}
      />
      <div className={styles.save}>
        <Button type="submit" name="then" value="stay" isBusy={isPending}>
          Save
        </Button>
        {isDirty && (
          <p className={styles.hint} role="status">
            Unsaved changes · Previous and Next save too
          </p>
        )}
      </div>
      <nav className={styles.steps} aria-label="The rest of this page">
        {/* Buttons, not links: they save this photo before opening the next */}
        <Button
          type="submit"
          variant="secondary"
          name="then"
          value="previous"
          aria-disabled={!hasPrevious || undefined}
          onClick={(event) => {
            if (!hasPrevious) event.preventDefault();
          }}
        >
          ← Previous
        </Button>
        <Button
          type="submit"
          variant="secondary"
          name="then"
          value="next"
          aria-disabled={!hasNext || undefined}
          onClick={(event) => {
            if (!hasNext) event.preventDefault();
          }}
        >
          Next →
        </Button>
      </nav>
    </form>
  );
};
