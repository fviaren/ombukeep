"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { FormMessage } from "./FormMessage";

// A confirmation the person can put away once they've read it
export const DismissibleMessage = ({ children }: Readonly<{ children: ReactNode }>) => {
  const [isShown, setIsShown] = useState(true);
  if (!isShown) return null;
  return (
    <FormMessage tone="success" onDismiss={() => setIsShown(false)}>
      {children}
    </FormMessage>
  );
};
