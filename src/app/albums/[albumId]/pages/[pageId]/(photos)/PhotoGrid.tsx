"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { SignedImage } from "@/components/SignedImage/SignedImage";
import { VideoBadge } from "@/components/VideoBadge/VideoBadge";
import { spokenDuration } from "@/lib/video";
import styles from "./PhotoGrid.module.css";

type Tile = {
  id: string;
  number: number;
  src: string;
  isCover: boolean;
  hasDescription: boolean;
  // Only videos have one
  durationMs: number | null;
};

type PhotoGridProps = Readonly<{
  tiles: readonly Tile[];
  pageHref: string;
  // Names the list, such as "Photos on Box inspector"
  label: string;
}>;

// Square thumbnails with their number and labels inside (ADR 0015). Choosing
// one opens its editor; the chosen photo is read from the address, so it
// stays chosen on reload and Back works.
export const PhotoGrid = ({ tiles, pageHref, label }: PhotoGridProps) => {
  const { photoId } = useParams<{ photoId?: string }>();

  return (
    <ol className={styles.grid} aria-label={label}>
      {tiles.map((tile) => (
        <li key={tile.id}>
          {/* Named by its own text, with a few hidden words, so the name
              holds what people see (WCAG 2.5.3): "Photo 1 of 3, Cover, No
              description" */}
          <Link
            className={styles.tile}
            href={`${pageHref}/photos/${tile.id}`}
            aria-current={tile.id === photoId ? "true" : undefined}
          >
            <SignedImage src={tile.src} alt="" loading="lazy" decoding="async" />
            <span className={styles.number}>
              <span className="visuallyHidden">
                {tile.durationMs === null ? "Photo " : "Video "}
              </span>
              <span className={styles.text}>{tile.number}</span>
              <span className="visuallyHidden">
                {` of ${tiles.length}`}
                {tile.durationMs !== null && `, ${spokenDuration(tile.durationMs)}`}
                {(tile.isCover || !tile.hasDescription) && ","}
              </span>
            </span>
            {tile.durationMs !== null && (
              <span className={styles.badge}>
                <VideoBadge durationMs={tile.durationMs} />
              </span>
            )}
            {(tile.isCover || !tile.hasDescription) && (
              <span className={styles.labels}>
                {tile.isCover && (
                  <span className={`${styles.label} ${styles.cover}`}>
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <path
                        fill="currentColor"
                        d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.2l7.1-.6z"
                      />
                    </svg>
                    <span className={styles.text}>Cover</span>
                    {!tile.hasDescription && <span className="visuallyHidden">,</span>}
                  </span>
                )}
                {!tile.hasDescription && (
                  <span className={`${styles.label} ${styles.todo}`}>
                    <span className={styles.text}>No description</span>
                  </span>
                )}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ol>
  );
};
