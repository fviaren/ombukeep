import type { ReactNode } from "react";
import styles from "./FormMessage.module.css";

type FormMessageProps = Readonly<{ tone: "error" | "success"; children: ReactNode }>;

// Errors interrupt screen readers; confirmations are announced politely
export const FormMessage = ({ tone, children }: FormMessageProps) => (
  <p className={`${styles.message} ${styles[tone]}`} role={tone === "error" ? "alert" : "status"}>
    {children}
  </p>
);
