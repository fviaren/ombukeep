import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Container } from "@/components/Container/Container";
import { DismissibleMessage } from "@/components/FormMessage/DismissibleMessage";
import { ScreenHeader } from "@/components/ScreenHeader/ScreenHeader";
import { formatPartialDate, toDateTimeAttribute } from "@/lib/partial-date";
import { findAlbum } from "@/server/albums/queries";
import { sharingCopy } from "@/content/sharing";
import { shortLinkPath } from "@/lib/short-code";
import { hasVisitorPassword, listNamedAudiences } from "@/server/access/audiences";
import { countActiveGrants } from "@/server/access/grants";
import { requireMembership } from "@/server/auth/session";
import { isOwner } from "@/server/members/membership";
import { db } from "@/server/db/client";
import { listPageAudienceIds, listPages } from "@/server/pages/queries";
import { countItemsByPage } from "@/server/media/queries";
import { ensureShortLink } from "@/server/short-links/queries";
import styles from "./page.module.css";
import { PageList } from "./PageList";

type AlbumPageProps = Readonly<{
  params: Promise<{ albumId: string }>;
  searchParams: Promise<{ notice?: string | string[] }>;
}>;

export const generateMetadata = async ({ params }: AlbumPageProps): Promise<Metadata> => {
  const album = await findAlbum(db, await requireMembership((await params).albumId));
  return { title: album?.title ?? "Album" };
};

const AlbumPage = async ({ params, searchParams }: AlbumPageProps) => {
  const membership = await requireMembership((await params).albumId);
  const album = await findAlbum(db, membership);
  if (!album) notFound();
  const pages = await listPages(db, membership);
  const photoCounts = await countItemsByPage(db, membership);
  const hasPassword = await hasVisitorPassword(db, album.id);
  const audienceNames = new Map(
    (await listNamedAudiences(db, membership)).map((audience) => [audience.id, audience.name]),
  );
  const pageAudiences = await listPageAudienceIds(
    db,
    membership,
    pages.map((page) => page.id),
  );
  // Members see at a glance which pages are limited, and to whom (ADR 0011)
  const seenByLabel = (pageId: string, visibility: string) => {
    if (visibility === "everyone") return null;
    const names = (pageAudiences.get(pageId) ?? []).flatMap((id) => audienceNames.get(id) ?? []);
    return names.length > 0 ? `Only for ${names.join(", ")}` : "Hidden from visitors";
  };
  const devices =
    hasPassword && isOwner(membership) ? await countActiveGrants(db, membership) : null;
  // Visitors reach the album through a page's short link
  const copy = isOwner(membership) ? sharingCopy : sharingCopy.editor;
  const sharingText = hasPassword ? copy.withPassword : copy.withoutPassword;
  const firstCode = pages[0] ? await ensureShortLink(db, membership, pages[0].id) : null;

  return (
    <Container>
      <div className={styles.page}>
        <Breadcrumbs trail={[{ label: "Your albums", href: "/albums" }]} current={album.title} />

        <ScreenHeader
          label={`Album · ${pages.length === 1 ? "1 page" : `${pages.length} pages`}`}
          title={album.title}
          actions={
            <>
              <ButtonLink variant="secondary" size="small" href={`/albums/${album.id}/edit`}>
                Edit album
              </ButtonLink>
              <ButtonLink variant="secondary" size="small" href={`/albums/${album.id}/members`}>
                Members
              </ButtonLink>
            </>
          }
        >
          {album.description && <p className={styles.description}>{album.description}</p>}
        </ScreenHeader>

        {/* Members who scan a deleted page's code land here (ADR 0024) */}
        {(await searchParams).notice === "page-deleted" && (
          <DismissibleMessage>That page was deleted. Its code now leads here.</DismissibleMessage>
        )}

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
                photoCount: photoCounts.get(page.id) ?? 0,
                seenBy: seenByLabel(page.id, page.visibility),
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
          <p>{sharingText}</p>
          {devices !== null && (
            <p className={styles.sharingStatus}>
              {devices === 0
                ? "No devices have opened it yet."
                : `${devices} ${devices === 1 ? "device has" : "devices have"} opened it.`}
            </p>
          )}
          <div className={styles.actions}>
            {/* Only owners decide who can see the album (ADR 0010) */}
            {isOwner(membership) && (
              <ButtonLink variant="secondary" href={`/albums/${album.id}/sharing`}>
                {hasPassword ? "Manage sharing" : "Set a password"}
              </ButtonLink>
            )}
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
