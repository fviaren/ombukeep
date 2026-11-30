import type { ReactNode } from "react";
import styles from "./layout.module.css";

type AuthLayoutProps = Readonly<{ children: ReactNode }>;

const AuthLayout = ({ children }: AuthLayoutProps) => (
  <div className={styles.wrapper}>
    <div className={styles.card}>{children}</div>
  </div>
);

export default AuthLayout;
