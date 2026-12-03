import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Container } from "@/components/Container/Container";
import { formatPartialDate, toDateTimeAttribute } from "@/lib/partial-date";
import { findAlbum } from "@/server/albums/queries";
import { sharingCopy } from "@/content/sharing";
import { shortLinkPath } from "@/lib/short-code";
import { countActiveGrants } from "@/server/access/grants";
import { requireOwner } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { listPages } from "@/server/pages/queries";
import { ensureShortLink } from "@/server/short-links/queries";
import styles from "./page.module.css";
import { PageList } from "./PageList";

type AlbumPageProps = Readonly<{ params: Promise<{ albumId: string }> }>;

export const generateMetadata = async ({ params }: AlbumPageProps): Promise<Metadata> => {
  const { ownerId } = await requireOwner();
  const album = await findAlbum(db, ownerId, (await params).albumId);
  return { title: album?.title ?? "Album" };
};

const AlbumPage = async ({ params }: AlbumPageProps) => {
  const { ownerId } = await requireOwner();
  const { albumId } = await params;
  const album = await findAlbum(db, ownerId, albumId);
  const pages = album ? await listPages(db, ownerId, album.id) : null;
  // Another owner's album looks exactly like one that doesn't exist
  if (!album || !pages) notFound();
  const hasPassword = album.passwordHash !== null;
  const devices = hasPassword ? await countActiveGrants(db, ownerId, album.id) : 0;
  // Visitors reach the album through a page's short link
  const firstCode = pages[0] ? await ensureShortLink(db, ownerId, pages[0].id) : null;

  return (
    <Container>
      <div className={styles.page}>
        <Breadcrumbs trail={[{ label: "Your albums", href: "/albums" }]} current={album.title} />

        <header className={styles.header}>
          <h1>{album.title}</h1>
          {album.description && <p className={styles.description}>{album.description}</p>}
          <div className={styles.actions}>
            <ButtonLink variant="secondary" size="small" href={`/albums/${album.id}/edit`}>
              Edit album
            </ButtonLink>
            <ButtonLink variant="secondary" size="small" href={`/albums/${album.id}/delete`}>
              Delete album
            </ButtonLink>
          </div>
        </header>

        <section className={styles.pages} aria-labelledby="pages-heading">
          <h2 id="pages-heading">Pages</h2>
          {pages.length === 0 ? (
            <p>No pages yet. Each page gets its own QR code, so think of one page per moment.</p>
          ) : (
            <PageList
              albumId={album.id}
              pages={pages.map((page) => ({
                id: page.id,
                title: page.title,
                description: page.description,
                date: page.date
                  ? {
                      label: formatPartialDate(page.date),
                      dateTime: toDateTimeAttribute(page.date),
                    }
                  : null,
              }))}
            />
          )}
          <div className={styles.actions}>
            <ButtonLink href={`/albums/${album.id}/pages/new`}>Add page</ButtonLink>
          </div>
        </section>

        <section className={styles.sharing} aria-labelledby="sharing-heading">
          <h2 id="sharing-heading">Sharing</h2>
          <p>{hasPassword ? sharingCopy.withPassword : sharingCopy.withoutPassword}</p>
          {hasPassword && (
            <p className={styles.sharingStatus}>
              {devices === 0
                ? "No devices have opened it yet."
                : `${devices} ${devices === 1 ? "device has" : "devices have"} opened it.`}
            </p>
          )}
          <div className={styles.actions}>
            <ButtonLink variant="secondary" href={`/albums/${album.id}/sharing`}>
              {hasPassword ? "Manage sharing" : "Set a password"}
            </ButtonLink>
            {/* After the password: printed codes are only useful once it's set */}
            {pages.length > 0 && (
              <ButtonLink variant="secondary" href={`/albums/${album.id}/stickers`}>
                Print QR stickers
              </ButtonLink>
            )}
            {firstCode && (
              <ButtonLink variant="secondary" href={`${shortLinkPath(firstCode)}/album?preview=1`}>
                Preview as a visitor
              </ButtonLink>
            )}
          </div>
        </section>
      </div>
    </Container>
  );
};

export default AlbumPage;
