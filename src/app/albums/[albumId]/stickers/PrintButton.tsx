"use client";

import { Button } from "@/components/Button/Button";

export const PrintButton = () => (
  <Button type="button" onClick={() => window.print()}>
    Print stickers
  </Button>
);
