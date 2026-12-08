"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import styles from "./PhotoGrid.module.css";

type Tile = {
  id: string;
  number: number;
  src: string;
  isCover: boolean;
  hasDescription: boolean;
};

type PhotoGridProps = Readonly<{ tiles: readonly Tile[]; pageHref: string; pageTitle: string }>;

// Square thumbnails with their number and labels inside (ADR 0015). Choosing
// one opens its editor; the chosen photo is read from the address, so it
// stays chosen on reload and Back works.
export const PhotoGrid = ({ tiles, pageHref, pageTitle }: PhotoGridProps) => {
  const { photoId } = useParams<{ photoId?: string }>();

  return (
    <ol className={styles.grid} aria-label={`Photos on ${pageTitle}`}>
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
            {/* eslint-disable-next-line @next/next/no-img-element -- signed private links, not Next.js image optimisation (ADR 0005) */}
            <img src={tile.src} alt="" loading="lazy" decoding="async" />
            <span className={styles.number}>
              <span className="visuallyHidden">Photo </span>
              {tile.number}
              <span className="visuallyHidden">
                {` of ${tiles.length}`}
                {(tile.isCover || !tile.hasDescription) && ","}
              </span>
            </span>
            {(tile.isCover || !tile.hasDescription) && (
              <span className={styles.labels}>
                {tile.isCover && (
                  <span className={`${styles.label} ${styles.cover}`}>
                    <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24">
                      <path
                        fill="currentColor"
                        d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.2l7.1-.6z"
                      />
                    </svg>
                    Cover
                    {!tile.hasDescription && <span className="visuallyHidden">,</span>}
                  </span>
                )}
                {!tile.hasDescription && (
                  <span className={`${styles.label} ${styles.todo}`}>No description</span>
                )}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ol>
  );
};
