import type { TextareaHTMLAttributes } from "react";
import { useId } from "react";
import fieldStyles from "../TextField/TextField.module.css";
import styles from "./TextArea.module.css";

type TextAreaProps = Readonly<
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id" | "className"> & {
    label: string;
    hint?: string;
    error?: string | undefined;
  }
>;

export const TextArea = ({ label, hint, error, ...textareaProps }: TextAreaProps) => {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={fieldStyles.field}>
      <label className={fieldStyles.label} htmlFor={id}>
        {label}
      </label>
      {hint && (
        <p className={fieldStyles.hint} id={hintId}>
          {hint}
        </p>
      )}
      <textarea
        {...textareaProps}
        className={`${fieldStyles.input} ${styles.textarea}`}
        id={id}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
      />
      {error && (
        <p className={fieldStyles.error} id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
};
