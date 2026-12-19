import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Container } from "@/components/Container/Container";
import { ScreenHeader } from "@/components/ScreenHeader/ScreenHeader";
import { QrCode } from "@/components/QrCode/QrCode";
import { site } from "@/content/site";
import { formatPartialDate, toDateTimeAttribute } from "@/lib/partial-date";
import { countByKind, itemCountLabel, storageQuotaBytes } from "@/lib/media";
import { shortLinkPath } from "@/lib/short-code";
import { stickerLabelFor } from "@/lib/sticker-label";
import { findAlbum } from "@/server/albums/queries";
import { requireMembership } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findPage } from "@/server/pages/queries";
import { listItems, storageUsedBy } from "@/server/media/queries";
import { ensureShortLink } from "@/server/short-links/queries";
import { getSiteOrigin } from "@/server/site-origin";
import { photoFileKey } from "@/server/storage/photo-files";
import { photoStorage } from "@/server/storage/storage";
import { PhotoUploader } from "../upload/PhotoUploader";
import { photosCopy } from "@/content/photos";
import { isDemoUser } from "@/server/demo/is-demo-user";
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
  // A plain title would stop the site's "· Ombukeep" ending from reaching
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

  const photos = (await listItems(db, membership, page.id)) ?? [];
  const usedBytes = await storageUsedBy(db, membership.userId);
  const isDemo = await isDemoUser(db, membership.userId);
  const coverId = photos.some((photo) => photo.id === page.coverPhotoId)
    ? page.coverPhotoId
    : (photos[0]?.id ?? null);
  const counts = countByKind(photos);
  const heading = counts.videos > 0 ? "Photos and videos" : "Photos";
  const undescribed = photos.filter((photo) => photo.altText === null);
  const usedShare = Math.min(100, Math.round((usedBytes / storageQuotaBytes) * 100));
  // Signed only after requireMembership above (ADR 0013)
  const tiles = await Promise.all(
    photos.map(async (photo, index) => ({
      id: photo.id,
      number: index + 1,
      src: await photoStorage.signDownload(photoFileKey(photo.storageKey, "thumb")),
      isCover: photo.id === coverId,
      hasDescription: photo.altText !== null,
      durationMs: photo.durationMs,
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

            <ScreenHeader
              label={
                page.date ? (
                  <>
                    Page ·{" "}
                    <time dateTime={toDateTimeAttribute(page.date)}>
                      {formatPartialDate(page.date)}
                    </time>
                  </>
                ) : (
                  "Page"
                )
              }
              title={page.title}
              actions={
                <>
                  <ButtonLink variant="secondary" size="small" href={`${pageHref}/edit`}>
                    Edit page
                  </ButtonLink>
                  <ButtonLink
                    variant="secondary"
                    size="small"
                    href={`${shortLinkPath(code)}?preview=1`}
                  >
                    Preview as a visitor
                  </ButtonLink>
                </>
              }
            >
              {page.description && <p className={styles.description}>{page.description}</p>}
            </ScreenHeader>
          </div>

          <section className={styles.photos} aria-labelledby="photos-heading">
            <div className={styles.overview}>
              <div className={styles.photosHeader}>
                <div>
                  <h2 id="photos-heading">{heading}</h2>
                  <p className={styles.summary}>
                    {itemCountLabel(counts) ?? "0 photos"}
                    {undescribed[0] && (
                      <>
                        {" · "}
                        {/* Opens the first one that needs a description */}
                        <Link href={`${pageHref}/photos/${undescribed[0].id}`}>
                          {undescribed.length === 1
                            ? "1 has no description"
                            : `${undescribed.length} have no description`}
                        </Link>
                      </>
                    )}
                  </p>
                </div>
                <div className={styles.storage}>
                  <p id="storage-label">
                    Your storage: {megabytes(usedBytes)} MB of{" "}
                    {Math.round(storageQuotaBytes / 1024 ** 3)} GB
                  </p>
                  <div
                    className={styles.meter}
                    role="meter"
                    aria-labelledby="storage-label"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={usedShare}
                  >
                    <div style={{ inlineSize: `${usedShare}%` }} />
                  </div>
                </div>
              </div>
              {isDemo ? (
                <div className={styles.demoUploads}>
                  <p>{photosCopy.demoUploads.body}</p>
                  <Link href="/sign-up">{photosCopy.demoUploads.signUp}</Link>
                </div>
              ) : (
                <PhotoUploader albumId={album.id} pageId={page.id} photoCount={photos.length} />
              )}
            </div>

            <div className={styles.workspace}>
              <div className={styles.overview}>
                {tiles.length > 0 ? (
                  <PhotoGrid
                    tiles={tiles}
                    pageHref={pageHref}
                    label={`${heading} on ${page.title}`}
                  />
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
