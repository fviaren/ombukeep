import type { InputHTMLAttributes } from "react";
import { useId } from "react";
import styles from "./TextField.module.css";

type TextFieldProps = Readonly<
  Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className"> & {
    label: string;
    hint?: string;
    error?: string | undefined;
  }
>;

export const TextField = ({ label, hint, error, ...inputProps }: TextFieldProps) => {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      {hint && (
        <p className={styles.hint} id={hintId}>
          {hint}
        </p>
      )}
      <input
        {...inputProps}
        className={styles.input}
        id={id}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
      />
      {error && (
        <p className={styles.error} id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
};
