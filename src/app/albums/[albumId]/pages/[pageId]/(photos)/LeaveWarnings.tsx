"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/Button/Button";
import styles from "./LeaveWarnings.module.css";

// Asks before leaving the page screen while photos upload or the photo editor
// has unsaved changes (ADR 0015). Links inside the app and closing or
// reloading the tab are caught; the browser's own Back button can't be, and
// discards changes as people expect.

export type LeaveWarning = {
  title: string;
  message: string;
  stay: string;
  leave: string;
  // Links that don't count as leaving, such as other photos of the same
  // page while uploads keep running
  allows?: (url: URL) => boolean;
};

type Registry = Map<string, LeaveWarning>;

const LeaveWarningsContext = createContext<Registry | null>(null);

// Turns a warning on while `warning` is set. Several can be on at once; the
// first one added is shown.
export const useLeaveWarning = (warning: LeaveWarning | null) => {
  const registry = useContext(LeaveWarningsContext);
  const id = useId();
  // The registry lives outside React state, so the provider's listeners read
  // the latest warnings without re-rendering
  useEffect(() => {
    if (!registry || !warning) return;
    registry.set(id, warning);
    return () => {
      registry.delete(id);
    };
  }, [registry, id, warning]);
};

const isPlainClick = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

export const LeaveWarnings = ({ children }: Readonly<{ children: ReactNode }>) => {
  const router = useRouter();
  const [registry] = useState<Registry>(() => new Map());
  const [pending, setPending] = useState<{ warning: LeaveWarning; href: string } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // Links are caught before Next.js follows them: in the capture phase on the
  // document, which runs before React's own listeners
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || !isPlainClick(event) || registry.size === 0) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target || link.hasAttribute("download")) {
        return;
      }
      const url = new URL(link.href);
      if (url.origin !== window.location.origin) return;
      const here = new URL(window.location.href);
      if (url.pathname === here.pathname && url.search === here.search) return;

      const warning = [...registry.values()].find((candidate) => !candidate.allows?.(url));
      if (!warning) return;
      event.preventDefault();
      event.stopPropagation();
      setPending({ warning, href: url.pathname + url.search + url.hash });
      dialogRef.current?.showModal();
    };

    // Closing or reloading the tab: browsers show their own wording
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (registry.size > 0) event.preventDefault();
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [registry]);

  const stay = () => {
    dialogRef.current?.close();
    setPending(null);
  };

  const leave = () => {
    if (!pending) return;
    const { href } = pending;
    registry.clear();
    dialogRef.current?.close();
    setPending(null);
    router.push(href);
  };

  return (
    <LeaveWarningsContext value={registry}>
      {children}
      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby={titleId}
        onClose={() => setPending(null)}
      >
        <h2 id={titleId}>{pending?.warning.title}</h2>
        <p>{pending?.warning.message}</p>
        {/* The safe choice is the main button, first and focused (ADR 0015) */}
        <div className={styles.actions}>
          <Button autoFocus onClick={stay}>
            {pending?.warning.stay}
          </Button>
          <Button variant="secondary" onClick={leave}>
            {pending?.warning.leave}
          </Button>
        </div>
      </dialog>
    </LeaveWarningsContext>
  );
};
