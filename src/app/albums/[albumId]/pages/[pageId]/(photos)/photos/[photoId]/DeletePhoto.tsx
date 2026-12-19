"use client";

import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { Button, buttonClassName } from "@/components/Button/Button";
import { ConfirmDialog } from "@/components/ConfirmDialog/ConfirmDialog";

type DeletePhotoProps = Readonly<{
  // "photo" or "video"
  noun: string;
  number: number;
  pageTitle: string;
  // The confirmation screen, for when the dialog can't open
  href: string;
  action: () => Promise<void>;
}>;

const DeleteButton = ({ noun }: Readonly<{ noun: string }>) => {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="danger" isBusy={pending}>
      Delete {noun}
    </Button>
  );
};

// Asks in a dialog over the editor, so nothing on the screen moves until the
// owner confirms (ADR 0015). Without JavaScript the link opens the
// confirmation screen instead.
export const DeletePhoto = ({ noun, number, pageTitle, href, action }: DeletePhotoProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  return (
    <>
      <a
        className={buttonClassName("dangerOutline")}
        href={href}
        onClick={(event) => {
          event.preventDefault();
          dialogRef.current?.showModal();
        }}
      >
        Delete {noun}
      </a>
      <ConfirmDialog
        ref={dialogRef}
        title={`Delete ${noun} ${number}?`}
        actions={
          <>
            <Button autoFocus onClick={() => dialogRef.current?.close()}>
              Keep it
            </Button>
            <form action={action}>
              <DeleteButton noun={noun} />
            </form>
          </>
        }
      >
        <p>It will be removed from “{pageTitle}”, with its files. This can&apos;t be undone.</p>
      </ConfirmDialog>
    </>
  );
};
