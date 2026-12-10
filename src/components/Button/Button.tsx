import type { ButtonHTMLAttributes, Ref } from "react";
import styles from "./Button.module.css";

// tonal: saves at once; dangerOutline: a destructive action that isn't the
// screen's main one (ADR 0019)
export type ButtonVariant = "primary" | "secondary" | "tonal" | "danger" | "dangerOutline";

type ButtonProps = Readonly<
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> & {
    variant?: ButtonVariant;
    size?: "regular" | "small";
    isBusy?: boolean;
    ref?: Ref<HTMLButtonElement>;
  }
>;

export const buttonClassName = (variant: ButtonVariant, size: "regular" | "small" = "regular") =>
  `${styles.button} ${styles[variant]} ${size === "small" ? styles.small : ""}`;

export const Button = ({
  variant = "primary",
  size = "regular",
  isBusy = false,
  type = "button",
  ...props
}: ButtonProps) => (
  // aria-disabled instead of disabled keeps the button focusable while busy
  <button
    {...props}
    type={type}
    className={buttonClassName(variant, size)}
    aria-disabled={isBusy || props["aria-disabled"] || undefined}
    data-busy={isBusy || undefined}
  />
);
