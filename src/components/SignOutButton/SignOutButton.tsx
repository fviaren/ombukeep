"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/Button/Button";
import { authClient } from "@/lib/auth-client";

export const SignOutButton = () => {
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);

  const handleClick = async () => {
    if (isBusy) return;
    setIsBusy(true);
    await authClient.signOut();
    router.push("/");
    router.refresh();
  };

  return (
    <Button variant="secondary" isBusy={isBusy} onClick={handleClick}>
      Sign out
    </Button>
  );
};
