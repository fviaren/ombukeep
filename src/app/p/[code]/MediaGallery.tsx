"use client";

import type { CSSProperties, KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FilmStrip } from "@/components/FilmStrip/FilmStrip";
import { SignedImage } from "@/components/SignedImage/SignedImage";
import { SignedVideo } from "@/components/SignedVideo/SignedVideo";
import { VideoBadge } from "@/components/VideoBadge/VideoBadge";
import { spokenDuration } from "@/lib/video";
import styles from "./MediaGallery.module.css";

type ImageFile = { src: string; width: number; height: number };

// The image is the photo itself, or a video's poster. `large` is the version
// the viewer shows.
export type GalleryItem = ImageFile & {
  id: string;
  alt: string;
  caption: string | null;
  date: { label: string; dateTime: string } | null;
} & ({ kind: "photo"; large: ImageFile } | { kind: "video"; videoSrc: string; durationMs: number });

type MediaGalleryProps = Readonly<{ items: readonly GalleryItem[]; pageTitle: string }>;

// How far a finger has to travel for a swipe to change the photo
const swipeDistance = 50;

// The bottom of a video, where browsers draw their controls. Dragging along
// the timeline there isn't a swipe.
const playerControlsHeight = 80;

const isOnPlayerControls = ({ target, clientY }: PointerEvent) =>
  target instanceof HTMLVideoElement &&
  target.getBoundingClientRect().bottom - clientY < playerControlsHeight;

// A video's poster is already on the page, and the video itself waits until
// someone plays it
const preload = (item: GalleryItem | undefined) => {
  if (item?.kind === "photo") new Image().src = item.large.src;
};

const fileOf = (item: GalleryItem) => (item.kind === "photo" ? item.large.src : item.videoSrc);

// "Video, 1 minute 23 seconds: Fluffy chasing a ribbon" (ADR 0021)
const videoName = ({ alt, durationMs }: { alt: string; durationMs: number }) =>
  `Video, ${spokenDuration(durationMs)}${alt && `: ${alt}`}`;

// A page's photos and videos in rows that keep each one's shape, and the
// full-screen viewer they open (ADR 0015, ADR 0022). Each is a link to its
// file, so it still opens without JavaScript.
export const MediaGallery = ({ items, pageTitle }: MediaGalleryProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const swipeStartRef = useRef<number | null>(null);
  // Where the visitor left each video, in seconds, to continue from there
  const videoTimesRef = useRef(new Map<string, number>());
  const [index, setIndex] = useState<number | null>(null);
  const shown = index === null ? undefined : items[index];

  const show = (next: number) => {
    if (next < 0 || next >= items.length) return;
    setIndex(next);
    preload(items[next - 1]);
    preload(items[next + 1]);
  };

  const handleOpen = (event: MouseEvent<HTMLAnchorElement>, at: number) => {
    // A new tab or window still gets the file itself
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    openerRef.current = event.currentTarget;
    // Drawn at once, because browsers only let a video start with sound while
    // they're handling the tap that asked for it
    flushSync(() => show(at));
    dialogRef.current?.showModal();
    // Refused in some settings; the player's own button still works
    dialogRef.current
      ?.querySelector("video")
      ?.play()
      .catch(() => undefined);
  };

  // Escape closes the dialog by itself; focus goes back to what opened it
  const handleClose = () => {
    setIndex(null);
    openerRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    // On the player itself, the arrows move through the video
    if (index === null || event.target instanceof HTMLVideoElement) return;
    if (event.key === "ArrowLeft") show(index - 1);
    if (event.key === "ArrowRight") show(index + 1);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    swipeStartRef.current = isOnPlayerControls(event) ? null : event.clientX;
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (start === null || index === null) return;
    const distance = event.clientX - start;
    if (distance <= -swipeDistance) show(index + 1);
    if (distance >= swipeDistance) show(index - 1);
  };

  const position = index === null ? "" : `${index + 1} of ${items.length}`;
  const isFirst = index === 0;
  const isLast = index === items.length - 1;
  const shownKind = shown?.kind === "video" ? "Video" : "Photo";
  const kindAt = (at: number) => items[at]?.kind ?? "photo";

  return (
    <>
      <ul className={styles.rows}>
        {items.map((item, at) => {
          const image = (
            <SignedImage
              src={item.src}
              alt={item.alt}
              width={item.width}
              height={item.height}
              // The first row shows at once; the rest as they scroll into view
              loading={at < 4 ? "eager" : "lazy"}
              decoding="async"
            />
          );
          return (
            <li key={item.id} style={{ "--ratio": item.width / item.height } as CSSProperties}>
              <a
                className={item.kind === "photo" ? styles.frame : styles.film}
                href={fileOf(item)}
                onClick={(event) => handleOpen(event, at)}
              >
                <span className="visuallyHidden">
                  {item.kind === "photo" ? "Open photo" : "Play video"} {at + 1} of {items.length}
                  {item.kind === "video" && `, ${spokenDuration(item.durationMs)}`}
                  {item.alt && ": "}
                </span>
                {item.kind === "photo" ? (
                  image
                ) : (
                  <FilmStrip width={item.width} height={item.height}>
                    <span className={styles.picture}>
                      {image}
                      <span className={styles.play} aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                          <path d="M8 4.5v15l12-7.5z" />
                        </svg>
                      </span>
                      <span className={styles.duration}>
                        <VideoBadge durationMs={item.durationMs} />
                      </span>
                    </span>
                  </FilmStrip>
                )}
              </a>
            </li>
          );
        })}
      </ul>

      <dialog
        ref={dialogRef}
        className={styles.viewer}
        aria-label={shown ? `${shownKind} ${position}, ${pageTitle}` : pageTitle}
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
              {/* A new key for each, so leaving a video stops it */}
              {shown.kind === "photo" ? (
                <span
                  key={shown.id}
                  className={styles.viewerFrame}
                  style={{ "--ratio": shown.large.width / shown.large.height } as CSSProperties}
                >
                  <SignedImage
                    src={shown.large.src}
                    alt={shown.alt}
                    width={shown.large.width}
                    height={shown.large.height}
                    draggable={false}
                  />
                </span>
              ) : (
                <span
                  key={shown.id}
                  className={styles.viewerFilm}
                  style={{ "--ratio": shown.width / shown.height } as CSSProperties}
                >
                  <FilmStrip width={shown.width} height={shown.height}>
                    <SignedVideo
                      src={shown.videoSrc}
                      poster={shown.src}
                      width={shown.width}
                      height={shown.height}
                      label={videoName(shown)}
                      startTime={() => videoTimesRef.current.get(shown.id) ?? 0}
                      onTimeChange={(seconds) => videoTimesRef.current.set(shown.id, seconds)}
                    />
                  </FilmStrip>
                </span>
              )}
            </div>

            <button
              className={`${styles.control} ${styles.previous}`}
              type="button"
              aria-label={`Previous ${kindAt(index - 1)}`}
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
              aria-label={`Next ${kindAt(index + 1)}`}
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

            {/* Says what is showing after Previous, Next or a swipe */}
            <p className="visuallyHidden" aria-live="polite">
              {shownKind} {position}
              {shown.alt && `: ${shown.alt}`}
            </p>
          </>
        )}
      </dialog>
    </>
  );
};
