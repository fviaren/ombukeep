"use client";

import type { InputHTMLAttributes } from "react";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./PasswordField.module.css";

type PasswordFieldProps = Readonly<
  Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className" | "type"> & {
    label: string;
    hint?: string;
  }
>;

export const PasswordField = ({ label, hint, ...inputProps }: PasswordFieldProps) => {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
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
      <div className={styles.control}>
        <input
          {...inputProps}
          ref={inputRef}
          className={styles.input}
          id={id}
          type={isVisible ? "text" : "password"}
          aria-describedby={hintId}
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
      <span className="visuallyHidden" role="status">
        {isVisible ? "Your password is visible" : ""}
      </span>
    </div>
  );
};
