import type { ReactNode } from "react";
import styles from "./Container.module.css";

type ContainerProps = Readonly<{ children: ReactNode }>;

export const Container = ({ children }: ContainerProps) => (
  <div className={styles.container}>{children}</div>
);
