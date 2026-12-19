import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Container } from "@/components/Container/Container";
import { shortLinkCopy } from "@/content/short-links";
import { formatPartialDate, toDateTimeAttribute } from "@/lib/partial-date";
import { countByKind, itemCountLabel } from "@/lib/media";
import { scaledSize } from "@/lib/photo";
import { db } from "@/server/db/client";
import { listVisitorItems } from "@/server/media/queries";
import { photoFileKey, videoFileKey } from "@/server/storage/photo-files";
import { photoStorage } from "@/server/storage/storage";
import { MediaGallery } from "./MediaGallery";
import { readPreviewParam, resolveVisit, visitHref } from "./resolve-visit";
import {
  ForgetDeviceForm,
  LockedNotice,
  PreviewNotice,
  previewLabel,
  UnavailableNotice,
} from "./VisitNotices";
import styles from "./visit.module.css";

// The same title for every code, so a browser tab or history entry doesn't
// reveal anything either
export const metadata: Metadata = {
  title: "Private page",
  robots: { index: false, follow: false },
};

type ShortLinkPageProps = Readonly<{
  params: Promise<{ code: string }>;
  searchParams: Promise<{ preview?: string | string[] }>;
}>;

// A photo's date is a whole day (YYYY-MM-DD)
const formatPhotoDate = (isoDate: string) => {
  const [year = 0, month = 1, day = 1] = isoDate.split("-").map(Number);
  return formatPartialDate({ precision: "day", year, month, day });
};

// Four small sheets. An arrow here would look like the one for the previous page.
const PagesIcon = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
    <path d="M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z" />
  </svg>
);

// Where a printed QR code leads (ADR 0001)
const ShortLinkPage = async ({ params, searchParams }: ShortLinkPageProps) => {
  const visit = await resolveVisit((await params).code, await readPreviewParam(searchParams));

  switch (visit.kind) {
    case "notFound":
      notFound();
    case "member":
      // A temporary redirect, so the code keeps following the page (ADR 0009)
      redirect(`/albums/${visit.albumId}/pages/${visit.pageId}`);
    case "unavailable":
      return (
        <Container>
          <UnavailableNotice />
        </Container>
      );
    case "locked":
      return (
        <Container>
          <LockedNotice code={visit.code} />
        </Container>
      );
    case "visitor":
      break;
  }

  const { code, preview, visitorAlbum } = visit;
  const { album, pages } = visitorAlbum;
  const index = pages.findIndex((page) => page.id === visit.pageId);
  const page = pages[index];
  const label = preview ? previewLabel(preview) : null;

  if (!page && visitorAlbum.emptyPageIds.has(visit.pageId)) {
    return (
      <Container>
        <div className={styles.visit}>
          {preview && (
            <PreviewNotice
              preview={preview}
              path={`/p/${code}`}
              editHref={`/albums/${album.id}/pages/${visit.pageId}`}
            />
          )}
          <section className={styles.hiddenPage} aria-labelledby="empty-heading">
            <h1 id="empty-heading">{shortLinkCopy.emptyPage.heading}</h1>
            <p>{shortLinkCopy.emptyPage.body}</p>
            {pages.length > 0 && (
              <p>
                <Link href={visitHref(code, preview, "album")}>
                  {shortLinkCopy.emptyPage.toAlbum}
                </Link>
              </p>
            )}
          </section>
        </div>
      </Container>
    );
  }

  // Only a preview reaches here with a page its audience can't see (ADR 0011)
  if (!page) {
    if (!preview || label === null) notFound();
    return (
      <Container>
        <div className={styles.visit}>
          <PreviewNotice
            preview={preview}
            path={`/p/${code}`}
            editHref={`/albums/${album.id}/pages/${visit.pageId}`}
          />
          <section className={styles.hiddenPage} aria-labelledby="hidden-heading">
            <h1 id="hidden-heading">Hidden page</h1>
            <p>{shortLinkCopy.preview.hiddenPage(label)}</p>
            <p>
              <Link href={visitHref(code, preview, "album")}>See the pages they can see</Link>
            </p>
          </section>
        </div>
      </Container>
    );
  }
  const previous = pages[index - 1];
  const next = pages[index + 1];
  // Signed only now, after resolveVisit checked this device may see the page
  const items = await Promise.all(
    ((await listVisitorItems(db, visit.access, page.id)) ?? []).map(async (item) => {
      const shared = {
        id: item.id,
        src: await photoStorage.signDownload(photoFileKey(item.storageKey, "medium")),
        ...scaledSize(item, "medium"),
        alt: item.altText ?? "",
        caption: item.caption,
        date: item.takenOn
          ? { label: formatPhotoDate(item.takenOn), dateTime: item.takenOn }
          : null,
      };
      return item.kind === "video"
        ? {
            ...shared,
            kind: item.kind,
            videoSrc: await photoStorage.signDownload(videoFileKey(item.storageKey)),
            durationMs: item.durationMs ?? 0,
          }
        : {
            ...shared,
            kind: item.kind,
            large: {
              src: await photoStorage.signDownload(photoFileKey(item.storageKey, "large")),
              ...scaledSize(item, "large"),
            },
          };
    }),
  );
  const counts = countByKind(items);
  const countLabel = itemCountLabel(counts);

  return (
    <Container>
      <div className={styles.visit}>
        {preview && (
          <PreviewNotice
            preview={preview}
            path={`/p/${code}`}
            editHref={`/albums/${album.id}/pages/${page.id}`}
          />
        )}
        {/* The page is a kraft sheet: where it is, its words, then its photos */}
        <article className={styles.sheet}>
          <nav className={styles.sheetNav} aria-label="Pages">
            <Link className={styles.toAlbum} href={visitHref(code, preview, "album")}>
              <PagesIcon />
              <span className={styles.albumTitle}>{album.title}</span>
            </Link>
            {pages.length > 1 && (
              <span className={styles.steps}>
                {previous && (
                  <Link
                    className={styles.previous}
                    href={visitHref(previous.code, preview, "page")}
                  >
                    <span aria-hidden="true">← </span>
                    Previous
                    <span className="visuallyHidden"> page: {previous.title}</span>
                  </Link>
                )}
                <span className={styles.position}>
                  {index + 1} of {pages.length}
                </span>
                {next && (
                  <Link className={styles.next} href={visitHref(next.code, preview, "page")}>
                    Next
                    <span className="visuallyHidden"> page: {next.title}</span>
                    <span aria-hidden="true"> →</span>
                  </Link>
                )}
              </span>
            )}
          </nav>

          <header className={styles.card}>
            {(page.date || countLabel) && (
              <p className={styles.details}>
                {page.date && (
                  <time dateTime={toDateTimeAttribute(page.date)}>
                    {formatPartialDate(page.date)}
                  </time>
                )}
                {page.date && countLabel && " · "}
                {countLabel}
              </p>
            )}
            <h1>{page.title}</h1>
            {page.description && <p className={styles.description}>{page.description}</p>}
          </header>

          {items.length > 0 ? (
            <section aria-label={counts.videos > 0 ? "Photos and videos" : "Photos"}>
              <MediaGallery items={items} pageTitle={page.title} />
            </section>
          ) : (
            <p className={styles.noPhotos}>No photos or videos on this page yet</p>
          )}
        </article>

        {!preview && <ForgetDeviceForm code={code} />}
      </div>
    </Container>
  );
};

export default ShortLinkPage;
