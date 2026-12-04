"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/Button/Button";
import { authClient } from "@/lib/auth-client";

type SignOutButtonProps = Readonly<{ returnTo?: string }>;

export const SignOutButton = ({ returnTo = "/" }: SignOutButtonProps) => {
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);

  const handleClick = async () => {
    if (isBusy) return;
    setIsBusy(true);
    await authClient.signOut();
    router.push(returnTo);
    router.refresh();
  };

  return (
    <Button variant="secondary" isBusy={isBusy} onClick={handleClick}>
      Sign out
    </Button>
  );
};
