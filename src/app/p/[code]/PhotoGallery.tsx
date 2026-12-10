"use client";

import type { CSSProperties, KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { useRef, useState } from "react";
import styles from "./PhotoGallery.module.css";
import { SignedImage } from "@/components/SignedImage/SignedImage";

type ImageFile = { src: string; width: number; height: number };

export type GalleryPhoto = ImageFile & {
  id: string;
  alt: string;
  // The version the viewer shows
  large: ImageFile;
  caption: string | null;
  date: { label: string; dateTime: string } | null;
};

type PhotoGalleryProps = Readonly<{ photos: readonly GalleryPhoto[]; pageTitle: string }>;

// How far a finger has to travel for a swipe to change the photo
const swipeDistance = 50;

const preload = (photo: GalleryPhoto | undefined) => {
  if (photo) new Image().src = photo.large.src;
};

// A page's photos in rows that keep each photo's shape, and the full-screen
// viewer they open (ADR 0015). Each photo is a link to its large version, so
// it still opens without JavaScript.
export const PhotoGallery = ({ photos, pageTitle }: PhotoGalleryProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const swipeStartRef = useRef<number | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const shown = index === null ? undefined : photos[index];

  const show = (next: number) => {
    if (next < 0 || next >= photos.length) return;
    setIndex(next);
    preload(photos[next - 1]);
    preload(photos[next + 1]);
  };

  const handleOpen = (event: MouseEvent<HTMLAnchorElement>, at: number) => {
    // A new tab or window still gets the photo itself
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    openerRef.current = event.currentTarget;
    show(at);
    dialogRef.current?.showModal();
  };

  // Escape closes the dialog by itself; focus goes back to the photo
  const handleClose = () => {
    setIndex(null);
    openerRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (index === null) return;
    if (event.key === "ArrowLeft") show(index - 1);
    if (event.key === "ArrowRight") show(index + 1);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    swipeStartRef.current = event.clientX;
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (start === null || index === null) return;
    const distance = event.clientX - start;
    if (distance <= -swipeDistance) show(index + 1);
    if (distance >= swipeDistance) show(index - 1);
  };

  const position = index === null ? "" : `${index + 1} of ${photos.length}`;
  const isFirst = index === 0;
  const isLast = index === photos.length - 1;

  return (
    <>
      <ul className={styles.rows}>
        {photos.map((photo, at) => (
          <li key={photo.id} style={{ "--ratio": photo.width / photo.height } as CSSProperties}>
            <a
              className={styles.frame}
              href={photo.large.src}
              onClick={(event) => handleOpen(event, at)}
            >
              <span className="visuallyHidden">
                Open photo {at + 1} of {photos.length}
                {photo.alt && ": "}
              </span>
              <SignedImage
                src={photo.src}
                alt={photo.alt}
                width={photo.width}
                height={photo.height}
                // The first row shows at once; the rest as they scroll into view
                loading={at < 4 ? "eager" : "lazy"}
                decoding="async"
              />
            </a>
          </li>
        ))}
        {/* Keeps the last row from stretching to the full width */}
        <li className={styles.filler} aria-hidden="true" />
      </ul>

      <dialog
        ref={dialogRef}
        className={styles.viewer}
        aria-label={shown ? `Photo ${position}, ${pageTitle}` : pageTitle}
        onClose={handleClose}
        onKeyDown={handleKeyDown}
      >
        {shown && index !== null && (
          <>
            <div className={styles.top}>
              <span className={styles.position}>
                <span className={styles.pageTitle}>{pageTitle} · </span>
                {position}
              </span>
              <form method="dialog">
                {/* A modal dialog starts on its close button */}
                <button className={styles.control} type="submit" autoFocus>
                  <svg aria-hidden="true" viewBox="0 0 24 24">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                  Close
                </button>
              </form>
            </div>

            <div
              className={styles.stage}
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
            >
              <span
                className={styles.viewerFrame}
                style={{ "--ratio": shown.large.width / shown.large.height } as CSSProperties}
              >
                <SignedImage
                  key={shown.id}
                  src={shown.large.src}
                  alt={shown.alt}
                  width={shown.large.width}
                  height={shown.large.height}
                  draggable={false}
                />
              </span>
            </div>

            <button
              className={`${styles.control} ${styles.previous}`}
              type="button"
              aria-label="Previous photo"
              aria-disabled={isFirst || undefined}
              onClick={() => show(index - 1)}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <button
              className={`${styles.control} ${styles.next}`}
              type="button"
              aria-label="Next photo"
              aria-disabled={isLast || undefined}
              onClick={() => show(index + 1)}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
            <p className={styles.hint} aria-hidden="true">
              Swipe for more
            </p>

            <div className={styles.caption}>
              {shown.caption && <p className={styles.captionText}>{shown.caption}</p>}
              {shown.date && (
                <p className={styles.date}>
                  <time dateTime={shown.date.dateTime}>{shown.date.label}</time>
                </p>
              )}
            </div>

            {/* Says which photo is showing after Previous, Next or a swipe */}
            <p className="visuallyHidden" aria-live="polite">
              Photo {position}
              {shown.alt && `: ${shown.alt}`}
            </p>
          </>
        )}
      </dialog>
    </>
  );
};
