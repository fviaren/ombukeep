"use client";

import type { InputHTMLAttributes } from "react";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./PasswordField.module.css";

type PasswordFieldProps = Readonly<
  Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className" | "type"> & {
    label: string;
    hint?: string;
    error?: string | undefined;
  }
>;

export const PasswordField = ({ label, hint, error, ...inputProps }: PasswordFieldProps) => {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const inputRef = useRef<HTMLInputElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  // Hide the password again once the form is sent, so it isn't left on
  // screen. The form element lives outside this component.
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const hide = () => setIsVisible(false);
    form.addEventListener("submit", hide);
    return () => form.removeEventListener("submit", hide);
  }, []);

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
      <div className={styles.control} data-invalid={error ? true : undefined}>
        <input
          {...inputProps}
          ref={inputRef}
          className={styles.input}
          id={id}
          type={isVisible ? "text" : "password"}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        <button
          className={styles.toggle}
          type="button"
          aria-controls={id}
          onClick={() => setIsVisible((visible) => !visible)}
        >
          {isVisible ? "Hide" : "Show"}
          <span className="visuallyHidden"> password</span>
        </button>
      </div>
      {error && (
        <p className={styles.error} id={errorId}>
          {error}
        </p>
      )}
      <span className="visuallyHidden" role="status">
        {isVisible ? "Your password is visible" : ""}
      </span>
    </div>
  );
};
