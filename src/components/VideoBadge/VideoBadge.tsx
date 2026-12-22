import { formatDuration } from "@/lib/video";
import styles from "./VideoBadge.module.css";

// Marks a thumbnail as a video: a play symbol and its length (ADR 0022). It's
// for the eyes only; the thumbnail's name says the same in words.
export const VideoBadge = ({ durationMs }: Readonly<{ durationMs: number }>) => (
  <span className={styles.badge} aria-hidden="true">
    <svg viewBox="0 0 24 24">
      <path fill="currentColor" d="M7 4.5v15l13-7.5z" />
    </svg>
    <span className={styles.text}>{formatDuration(durationMs)}</span>
  </span>
);
