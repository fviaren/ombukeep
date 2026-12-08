import type { ReactNode } from "react";
import styles from "./FormMessage.module.css";

type FormMessageProps = Readonly<{
  tone: "error" | "success";
  children: ReactNode;
  // Only from client components; shows a × that hides the message
  onDismiss?: () => void;
}>;

// Errors interrupt screen readers; confirmations are announced politely
export const FormMessage = ({ tone, children, onDismiss }: FormMessageProps) => (
  <div className={`${styles.message} ${styles[tone]}`}>
    <p role={tone === "error" ? "alert" : "status"}>{children}</p>
    {onDismiss && (
      <button type="button" className={styles.dismiss} onClick={onDismiss} aria-label="Dismiss">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24">
          <path
            d="M6 6l12 12M18 6L6 18"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </button>
    )}
  </div>
);
