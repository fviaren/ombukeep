"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/Button/Button";
import { FormMessage } from "@/components/FormMessage/FormMessage";
import { authClient } from "@/lib/auth-client";

export const SignOutEverywhereButton = () => {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");

  const handleClick = async () => {
    if (status === "busy") return;
    setStatus("busy");
    const { error } = await authClient.revokeOtherSessions();
    if (error) {
      setStatus("error");
      return;
    }
    setStatus("idle");
    router.refresh();
  };

  return (
    <>
      {status === "error" && (
        <FormMessage tone="error">Couldn&apos;t sign out other devices. Try again.</FormMessage>
      )}
      <Button variant="secondary" isBusy={status === "busy"} onClick={handleClick}>
        Sign out on all other devices
      </Button>
    </>
  );
};
