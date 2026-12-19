import { useRouter } from "next/navigation";

// At most one refresh a minute, so a file that's really gone can't start a loop
const refreshGapMs = 60 * 1000;
let lastRefreshAt = 0;

// Asks the server for the screen's signed links again, after its access
// check. Links last one to two hours (ADR 0005), and a screen can stay open
// for longer (ADR 0015).
export const useFreshLinks = () => {
  const router = useRouter();
  return () => {
    if (Date.now() - lastRefreshAt < refreshGapMs) return;
    lastRefreshAt = Date.now();
    router.refresh();
  };
};
