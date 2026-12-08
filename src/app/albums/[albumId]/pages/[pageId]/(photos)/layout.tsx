import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Container } from "@/components/Container/Container";
import { QrCode } from "@/components/QrCode/QrCode";
import { site } from "@/content/site";
import { formatPartialDate, toDateTimeAttribute } from "@/lib/partial-date";
import { storageQuotaBytes } from "@/lib/photo";
import { shortLinkPath } from "@/lib/short-code";
import { stickerLabelFor } from "@/lib/sticker-label";
import { findAlbum } from "@/server/albums/queries";
import { requireMembership } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findPage } from "@/server/pages/queries";
import { listPhotos, storageUsedBy } from "@/server/photos/queries";
import { ensureShortLink } from "@/server/short-links/queries";
import { getSiteOrigin } from "@/server/site-origin";
import { photoFileKey } from "@/server/storage/photo-files";
import { photoStorage } from "@/server/storage/storage";
import { PhotoUploader } from "../upload/PhotoUploader";
import styles from "./layout.module.css";
import { LeaveWarnings } from "./LeaveWarnings";
import { PhotoGrid } from "./PhotoGrid";

// The page screen for members (ADR 0015). It's a layout so that choosing a
// photo opens its editor beside the grid without reloading the grid, and
// uploads keep running while members move between photos.

type PageLayoutProps = Readonly<{
  children: ReactNode;
  params: Promise<{ albumId: string; pageId: string }>;
}>;

const loadPage = async (params: PageLayoutProps["params"]) => {
  const { albumId, pageId } = await params;
  const membership = await requireMembership(albumId);
  const album = await findAlbum(db, membership);
  const page = await findPage(db, membership, pageId);
  if (!album || !page) notFound();
  return { membership, album, page };
};

export const generateMetadata = async ({ params }: PageLayoutProps): Promise<Metadata> => {
  const { page } = await loadPage(params);
  // A plain title would stop the site's "· Scrapbook" ending from reaching
  // the photo screens inside this layout
  return {
    title: { absolute: `${page.title} · ${site.name}`, template: `%s · ${site.name}` },
  };
};

const megabytes = (bytes: number) => Math.round(bytes / (1024 * 1024));

const PageLayout = async ({ children, params }: PageLayoutProps) => {
  const { membership, album, page } = await loadPage(params);
  const code = await ensureShortLink(db, membership, page.id);
  if (!code) notFound();
  const shortLink = `${await getSiteOrigin()}${shortLinkPath(code)}`;
  const pageHref = `/albums/${album.id}/pages/${page.id}`;

  const photos = (await listPhotos(db, membership, page.id)) ?? [];
  const usedBytes = await storageUsedBy(db, membership.userId);
  const coverId = photos.some((photo) => photo.id === page.coverPhotoId)
    ? page.coverPhotoId
    : (photos[0]?.id ?? null);
  const withoutDescription = photos.filter((photo) => photo.altText === null).length;
  // Signed only after requireMembership above (ADR 0013)
  const tiles = await Promise.all(
    photos.map(async (photo, index) => ({
      id: photo.id,
      number: index + 1,
      src: await photoStorage.signDownload(photoFileKey(photo.storageKey, "thumb")),
      isCover: photo.id === coverId,
      hasDescription: photo.altText !== null,
    })),
  );

  return (
    <Container>
      <LeaveWarnings>
        <div className={styles.page}>
          <div className={styles.overview}>
            <Breadcrumbs
              trail={[
                { label: "Your albums", href: "/albums" },
                { label: album.title, href: `/albums/${album.id}` },
              ]}
              current={page.title}
            />

            <header className={styles.header}>
              <h1>{page.title}</h1>
              {page.date && (
                <p className={styles.date}>
                  <time dateTime={toDateTimeAttribute(page.date)}>
                    {formatPartialDate(page.date)}
                  </time>
                </p>
              )}
              <div className={styles.actions}>
                <ButtonLink variant="secondary" size="small" href={`${pageHref}/edit`}>
                  Edit page
                </ButtonLink>
                <ButtonLink variant="secondary" size="small" href={`${pageHref}/delete`}>
                  Delete page
                </ButtonLink>
                <ButtonLink
                  variant="secondary"
                  size="small"
                  href={`${shortLinkPath(code)}?preview=1`}
                >
                  Preview as a visitor
                </ButtonLink>
              </div>
            </header>

            {page.description && <p className={styles.description}>{page.description}</p>}
          </div>

          <section className={styles.photos} aria-labelledby="photos-heading">
            <div className={styles.overview}>
              <h2 id="photos-heading">Photos</h2>
              <p className={styles.summary}>
                {photos.length === 1 ? "1 photo" : `${photos.length} photos`}
                {withoutDescription > 0 &&
                  ` · ${withoutDescription} ${withoutDescription === 1 ? "has" : "have"} no description`}
                <br />
                Your storage: {megabytes(usedBytes)} MB of{" "}
                {Math.round(storageQuotaBytes / 1024 ** 3)} GB
              </p>
              <PhotoUploader albumId={album.id} pageId={page.id} photoCount={photos.length} />
            </div>

            <div className={styles.workspace}>
              <div className={styles.overview}>
                {tiles.length > 0 ? (
                  <PhotoGrid tiles={tiles} pageHref={pageHref} pageTitle={page.title} />
                ) : (
                  <p className={styles.hint}>No photos on this page yet.</p>
                )}
              </div>
              {children}
            </div>
          </section>

          <section
            className={`${styles.sticker} ${styles.overview}`}
            aria-labelledby="sticker-heading"
          >
            <h2 id="sticker-heading">QR sticker</h2>
            <div className={styles.qr}>
              <QrCode value={shortLink} label={`QR code linking to ${shortLink}`} />
            </div>
            <dl className={styles.details}>
              <div>
                <dt>Printed label</dt>
                <dd>{stickerLabelFor(page)}</dd>
              </div>
              <div>
                <dt>Short link</dt>
                <dd className={styles.link}>{shortLink}</dd>
              </div>
            </dl>
            <p className={styles.hint}>
              The link never changes, even if you rename or move the page. Only people with the
              album&apos;s password can open it.
            </p>
            <ButtonLink
              variant="secondary"
              size="small"
              href={`/albums/${album.id}/stickers?pick=1&page=${page.id}`}
            >
              Print this sticker
            </ButtonLink>
          </section>
        </div>
      </LeaveWarnings>
    </Container>
  );
};

export default PageLayout;
