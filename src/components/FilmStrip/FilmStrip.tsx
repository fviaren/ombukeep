import type { ReactNode } from "react";
import styles from "./FilmStrip.module.css";

type FilmStripProps = Readonly<{
  // The video's own size, which decides where the holes go
  width: number;
  height: number;
  className?: string;
  children: ReactNode;
}>;

// The frame around a video (ADR 0022): a strip of film with its holes along
// the top and bottom, or down both sides of a tall video
export const FilmStrip = ({ width, height, className, children }: FilmStripProps) => (
  <span
    className={[styles.strip, className].filter(Boolean).join(" ")}
    data-shape={height > width ? "tall" : "wide"}
  >
    {children}
  </span>
);
