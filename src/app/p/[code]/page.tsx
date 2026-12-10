import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Container } from "@/components/Container/Container";
import { shortLinkCopy } from "@/content/short-links";
import { formatPartialDate, toDateTimeAttribute } from "@/lib/partial-date";
import { scaledSize } from "@/lib/photo";
import { db } from "@/server/db/client";
import { listVisitorPhotos } from "@/server/photos/queries";
import { photoFileKey } from "@/server/storage/photo-files";
import { photoStorage } from "@/server/storage/storage";
import { PhotoGallery } from "./PhotoGallery";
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
  title: "Scrapbook page",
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
  const photos = await Promise.all(
    ((await listVisitorPhotos(db, visit.access, page.id)) ?? []).map(async (photo) => ({
      id: photo.id,
      src: await photoStorage.signDownload(photoFileKey(photo.storageKey, "medium")),
      ...scaledSize(photo, "medium"),
      alt: photo.altText ?? "",
      large: {
        src: await photoStorage.signDownload(photoFileKey(photo.storageKey, "large")),
        ...scaledSize(photo, "large"),
      },
      caption: photo.caption,
      date: photo.takenOn
        ? { label: formatPhotoDate(photo.takenOn), dateTime: photo.takenOn }
        : null,
    })),
  );
  const photoLabel =
    photos.length === 0 ? null : photos.length === 1 ? "1 photo" : `${photos.length} photos`;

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
              <span aria-hidden="true">← </span>
              {album.title}
            </Link>
            <span className={styles.steps}>
              {previous ? (
                <Link href={visitHref(previous.code, preview, "page")}>
                  <span aria-hidden="true">←</span>
                  <span className={styles.stepWord}> Previous</span>
                  <span className="visuallyHidden"> page: {previous.title}</span>
                </Link>
              ) : (
                <span className={styles.noStep} aria-hidden="true">
                  ←<span className={styles.stepWord}> Previous</span>
                </span>
              )}
              <span>
                {index + 1} of {pages.length}
              </span>
              {next ? (
                <Link href={visitHref(next.code, preview, "page")}>
                  <span className={styles.stepWord}>Next </span>
                  <span className="visuallyHidden">page: {next.title} </span>
                  <span aria-hidden="true">→</span>
                </Link>
              ) : (
                <span className={styles.noStep} aria-hidden="true">
                  <span className={styles.stepWord}>Next </span>→
                </span>
              )}
            </span>
          </nav>

          <header className={styles.card}>
            {(page.date || photoLabel) && (
              <p className={styles.details}>
                {page.date && (
                  <time dateTime={toDateTimeAttribute(page.date)}>
                    {formatPartialDate(page.date)}
                  </time>
                )}
                {page.date && photoLabel && " · "}
                {photoLabel}
              </p>
            )}
            <h1>{page.title}</h1>
            {page.description && <p className={styles.description}>{page.description}</p>}
          </header>

          {photos.length > 0 ? (
            <section aria-label="Photos">
              <PhotoGallery photos={photos} pageTitle={page.title} />
            </section>
          ) : (
            <p className={styles.noPhotos}>No photos on this page yet</p>
          )}
        </article>

        {!preview && <ForgetDeviceForm code={code} />}
      </div>
    </Container>
  );
};

export default ShortLinkPage;
