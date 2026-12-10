import type { ReactNode } from "react";
import styles from "./ScreenHeader.module.css";

type ScreenHeaderProps = Readonly<{
  // A short line in small capitals above the title, such as "Page · 2022"
  label?: ReactNode;
  title: string;
  actions?: ReactNode;
  // A description under the title, the whole width
  children?: ReactNode;
}>;

// The top of an owner's screen (ADR 0019): the title on the left, its
// actions on the right, wrapping below it on narrow screens
export const ScreenHeader = ({ label, title, actions, children }: ScreenHeaderProps) => (
  <header className={styles.header}>
    <div className={styles.top}>
      <div className={styles.titles}>
        {label && <p className={styles.label}>{label}</p>}
        <h1>{title}</h1>
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
    {children}
  </header>
);
