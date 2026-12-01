import Link from "next/link";
import type { ComponentProps } from "react";
import type { ButtonVariant } from "./Button";
import { buttonClassName } from "./Button";

type ButtonLinkProps = Readonly<
  Omit<ComponentProps<typeof Link>, "className"> & {
    variant?: ButtonVariant;
    size?: "regular" | "small";
  }
>;

// A link that looks like a button: it goes somewhere instead of doing something
export const ButtonLink = ({
  variant = "primary",
  size = "regular",
  ...props
}: ButtonLinkProps) => <Link {...props} className={buttonClassName(variant, size)} />;
