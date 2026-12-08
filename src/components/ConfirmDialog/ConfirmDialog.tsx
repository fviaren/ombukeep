"use client";

import type { ReactNode, Ref } from "react";
import { useId } from "react";
import styles from "./ConfirmDialog.module.css";

type ConfirmDialogProps = Readonly<{
  ref: Ref<HTMLDialogElement>;
  title: ReactNode;
  children: ReactNode;
  // The safe choice first, then the one that goes ahead (ADR 0015)
  actions: ReactNode;
  onClose?: () => void;
}>;

// Opened with the ref's showModal(); Escape closes it like the safe choice
export const ConfirmDialog = ({ ref, title, children, actions, onClose }: ConfirmDialogProps) => {
  const titleId = useId();
  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId} onClose={onClose}>
      <h2 id={titleId}>{title}</h2>
      {children}
      <div className={styles.actions}>{actions}</div>
    </dialog>
  );
};
