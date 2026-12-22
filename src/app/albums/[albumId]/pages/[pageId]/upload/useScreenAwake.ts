import { useEffect } from "react";

// Keeps the screen on while it's needed, where the browser allows it: a phone
// that falls asleep stops converting (ADR 0006)
export const useScreenAwake = (isNeeded: boolean) => {
  useEffect(() => {
    if (!isNeeded || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let isOver = false;

    const keepAwake = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (isOver) await next.release();
        else lock = next;
      } catch {
        // Refused, for example to save battery. The conversion still runs.
      }
    };

    void keepAwake();
    // The browser lets go of it whenever the page is hidden
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      isOver = true;
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release();
    };
  }, [isNeeded]);
};
