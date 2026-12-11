"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/Button/Button";
import { authClient } from "@/lib/auth-client";
import { signOutDestination } from "./sign-out-destination";

type SignOutButtonProps = Readonly<{ returnTo?: string; size?: "regular" | "small" }>;

export const SignOutButton = ({ returnTo, size = "regular" }: SignOutButtonProps) => {
  const router = useRouter();
  const pathname = usePathname();
  const [isBusy, setIsBusy] = useState(false);

  const handleClick = async () => {
    if (isBusy) return;
    setIsBusy(true);
    await authClient.signOut();
    router.push(returnTo ?? signOutDestination(pathname));
    router.refresh();
  };

  return (
    <Button variant="secondary" size={size} isBusy={isBusy} onClick={handleClick}>
      Sign out
    </Button>
  );
};
