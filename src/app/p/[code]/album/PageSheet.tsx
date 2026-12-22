import type { ReactNode } from "react";
import { Fragment } from "react";
import Link from "next/link";
import { FilmStrip } from "@/components/FilmStrip/FilmStrip";
import { SignedImage } from "@/components/SignedImage/SignedImage";
import { VideoBadge } from "@/components/VideoBadge/VideoBadge";
import { spokenDuration } from "@/lib/video";
import styles from "./PageSheet.module.css";

// A photo, or a video's poster
export type SheetItem = {
  src: string;
  width: number;
  height: number;
  alt: string;
  // Only videos have one
  durationMs: number | null;
};

type PageSheetProps = Readonly<{
  href: string;
  number: number;
  title: string;
  date: { label: string; dateTime: string } | null;
  // Null for a page with only words
  countLabel: string | null;
  // The cover first, then up to two more
  items: readonly SheetItem[];
}>;

const spiralRings = Array.from({ length: 9 }, (_, index) => index);

// A narrow sheet breaks "2 photos · 2 videos" only at the dot
const CountLabel = ({ label }: Readonly<{ label: string }>) =>
  label.split(" · ").map((part, at) => (
    <Fragment key={part}>
      {at > 0 && " · "}
      <span className={styles.count}>{part}</span>
    </Fragment>
  ));

const SheetImage = ({ item, alt }: Readonly<{ item: SheetItem; alt: string }>) => (
  <SignedImage
    src={item.src}
    alt={alt}
    width={item.width}
    height={item.height}
    loading="lazy"
    decoding="async"
  />
);

type TapedProps = Readonly<{
  item: SheetItem;
  alt: string;
  className: string | undefined;
  // Shown on a video's picture
  children?: ReactNode;
}>;

// A taped white frame for a photo, a taped film strip for a video (ADR 0022)
const Taped = ({ item, alt, className, children }: TapedProps) =>
  item.durationMs === null ? (
    <span className={`${className} ${styles.framed}`}>
      <SheetImage item={item} alt={alt} />
    </span>
  ) : (
    <span className={className}>
      <FilmStrip width={item.width} height={item.height}>
        <SheetImage item={item} alt={alt} />
        {children}
      </FilmStrip>
    </span>
  );

// A page in the album's contents, drawn as a kraft notebook sheet (ADR 0015).
// The spiral, the sheet behind and the smaller pictures are decoration; the
// link reads as the page's number, what it holds, title and date.
export const PageSheet = ({ href, number, title, date, countLabel, items }: PageSheetProps) => {
  const [cover, ...others] = items;

  return (
    <li className={styles.item} data-tape={number % 2 === 0 ? "yellow" : "mint"}>
      <span className={styles.behind} aria-hidden="true" />
      <Link className={styles.sheet} href={href}>
        <span className={styles.spiral} aria-hidden="true">
          {spiralRings.map((ring) => (
            <span key={ring} />
          ))}
        </span>
        <span className={styles.top}>
          {/* The commas only pause a screen reader between the parts */}
          <span>
            Page {number}
            <span className="visuallyHidden">,</span>
          </span>
          {countLabel && (
            <span>
              <CountLabel label={countLabel} />
              <span className="visuallyHidden">,</span>
            </span>
          )}
        </span>
        {cover && (
          <span className={styles.photos}>
            <span className={styles.coverArea}>
              {cover.durationMs !== null && (
                <span className="visuallyHidden">
                  Video, {spokenDuration(cover.durationMs)}
                  {cover.alt ? ": " : ","}
                </span>
              )}
              <Taped item={cover} alt={cover.alt} className={styles.cover}>
                {cover.durationMs !== null && (
                  <span className={styles.badge}>
                    <VideoBadge durationMs={cover.durationMs} />
                  </span>
                )}
              </Taped>
            </span>
            {others.length > 0 && (
              <span className={styles.others} aria-hidden="true">
                {others.map((item) => (
                  <Taped key={item.src} item={item} alt="" className={styles.small} />
                ))}
              </span>
            )}
          </span>
        )}
        {/* A page with only words: what a visitor most needs to know is
            that its photos and videos haven't come yet */}
        {!cover && (
          <span className={styles.noPhotos}>
            No photos or videos yet
            <span className="visuallyHidden">,</span>
          </span>
        )}
        <span className={styles.bottom}>
          <span className={styles.title}>{title}</span>
          {date && (
            <time className={styles.date} dateTime={date.dateTime}>
              {date.label}
            </time>
          )}
        </span>
      </Link>
    </li>
  );
};
