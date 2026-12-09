"use client";

import { useRouter } from "next/navigation";
import type { ComponentPropsWithoutRef } from "react";

// At most one refresh a minute, so a file that's really gone can't start a loop
const refreshGapMs = 60 * 1000;
let lastRefreshAt = 0;

type SignedImageProps = Readonly<ComponentPropsWithoutRef<"img"> & { src: string; alt: string }>;

// A photo behind a signed link. Links last one to two hours (ADR 0005); when
// one has expired on a screen left open, the screen fetches fresh ones
// (ADR 0015).
export const SignedImage = ({ alt, onError, ...props }: SignedImageProps) => {
  const router = useRouter();

  return (
    // eslint-disable-next-line @next/next/no-img-element -- signed private links, not Next.js image optimisation (ADR 0005)
    <img
      {...props}
      alt={alt}
      onError={(event) => {
        onError?.(event);
        if (Date.now() - lastRefreshAt < refreshGapMs) return;
        lastRefreshAt = Date.now();
        router.refresh();
      }}
    />
  );
};
