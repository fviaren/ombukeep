import Link from "next/link";
import styles from "./PageSheet.module.css";

export type SheetPhoto = {
  src: string;
  width: number;
  height: number;
  alt: string;
};

type PageSheetProps = Readonly<{
  href: string;
  number: number;
  title: string;
  date: { label: string; dateTime: string } | null;
  photoCount: number;
  // The cover first, then up to two more
  photos: readonly SheetPhoto[];
  // Shown instead when the page has words but no photos
  excerpt: string | null;
}>;

const spiralRings = Array.from({ length: 9 }, (_, index) => index);

// A page in the album's contents, drawn as a kraft notebook sheet (ADR 0015).
// The spiral, the sheet behind and the smaller photos are decoration; the
// link reads as the page's number, photo count, title and date.
export const PageSheet = ({
  href,
  number,
  title,
  date,
  photoCount,
  photos,
  excerpt,
}: PageSheetProps) => {
  const [cover, ...others] = photos;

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
          {photoCount > 0 && (
            <span>
              {photoCount === 1 ? "1 photo" : `${photoCount} photos`}
              <span className="visuallyHidden">,</span>
            </span>
          )}
        </span>
        {cover && (
          <span className={styles.photos}>
            <span className={styles.coverArea}>
              <span className={styles.cover}>
                {/* eslint-disable-next-line @next/next/no-img-element -- signed private links, not Next.js image optimisation (ADR 0005) */}
                <img
                  src={cover.src}
                  alt={cover.alt}
                  width={cover.width}
                  height={cover.height}
                  loading="lazy"
                  decoding="async"
                />
              </span>
            </span>
            {others.length > 0 && (
              <span className={styles.others} aria-hidden="true">
                {others.map((photo) => (
                  <span key={photo.src} className={styles.small}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed private links, not Next.js image optimisation (ADR 0005) */}
                    <img
                      src={photo.src}
                      alt=""
                      width={photo.width}
                      height={photo.height}
                      loading="lazy"
                      decoding="async"
                    />
                  </span>
                ))}
              </span>
            )}
          </span>
        )}
        {!cover && excerpt && (
          <span className={styles.excerpt} aria-hidden="true">
            {excerpt}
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
