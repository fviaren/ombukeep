"use client";

import type { ReactNode } from "react";
import { createContext, use, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/Button/Button";
import { FormMessage } from "@/components/FormMessage/FormMessage";
import type { InstantResult } from "./actions";

// One message for the whole editor, under the photo, whichever button sent
// it. It stays until dismissed or replaced; a new one is announced again.

type Shown = InstantResult & { id: number };

const ShowContext = createContext<(result: InstantResult) => void>(() => undefined);

const MessageContext = createContext<{ shown: Shown | null; dismiss: () => void }>({
  shown: null,
  dismiss: () => undefined,
});

export const useShowConfirmation = () => use(ShowContext);

type ProviderProps = Readonly<{ initial: string | null; children: ReactNode }>;

export const PhotoConfirmationProvider = ({ initial, children }: ProviderProps) => {
  const [shown, setShown] = useState<Shown | null>(
    initial ? { status: "done", message: initial, id: 0 } : null,
  );
  const show = (result: InstantResult) =>
    setShown((current) => ({ ...result, id: (current?.id ?? 0) + 1 }));

  return (
    <ShowContext value={show}>
      <MessageContext value={{ shown, dismiss: () => setShown(null) }}>{children}</MessageContext>
    </ShowContext>
  );
};

export const PhotoConfirmation = () => {
  const { shown, dismiss } = use(MessageContext);
  if (!shown) return null;
  return (
    <FormMessage
      // A new key for each message, so the same words are announced again
      key={shown.id}
      tone={shown.status === "done" ? "success" : "error"}
      onDismiss={dismiss}
    >
      {shown.message}
    </FormMessage>
  );
};

const InstantButton = ({ children }: Readonly<{ children: ReactNode }>) => {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="secondary" isBusy={pending}>
      {children}
    </Button>
  );
};

type InstantFormProps = Readonly<{
  action: () => Promise<InstantResult>;
  className?: string;
  children: ReactNode;
}>;

// A button that saves at once and reports back here, without reloading
export const InstantForm = ({ action, className, children }: InstantFormProps) => {
  const show = useShowConfirmation();
  return (
    <form
      className={className}
      action={async () => {
        show(await action());
      }}
    >
      <InstantButton>{children}</InstantButton>
    </form>
  );
};
