import type { ButtonHTMLAttributes } from "react";
import styles from "./Button.module.css";

type ButtonProps = Readonly<
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> & {
    variant?: "primary" | "secondary";
    isBusy?: boolean;
  }
>;

export const Button = ({
  variant = "primary",
  isBusy = false,
  type = "button",
  ...props
}: ButtonProps) => (
  // aria-disabled instead of disabled keeps the button focusable while busy
  <button
    {...props}
    type={type}
    className={`${styles.button} ${styles[variant]}`}
    aria-disabled={isBusy || undefined}
    data-busy={isBusy || undefined}
  />
);
