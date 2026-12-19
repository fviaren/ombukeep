"use client";

import type { ComponentPropsWithoutRef } from "react";
import { useFreshLinks } from "@/hooks/useFreshLinks";

type SignedImageProps = Readonly<ComponentPropsWithoutRef<"img"> & { src: string; alt: string }>;

// A photo behind a signed link. When the link has expired on a screen left
// open, the screen fetches fresh ones (ADR 0015).
export const SignedImage = ({ alt, onError, ...props }: SignedImageProps) => {
  const requestFreshLinks = useFreshLinks();

  return (
    // eslint-disable-next-line @next/next/no-img-element -- signed private links, not Next.js image optimisation (ADR 0005)
    <img
      {...props}
      alt={alt}
      onError={(event) => {
        onError?.(event);
        requestFreshLinks();
      }}
    />
  );
};
