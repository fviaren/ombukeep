import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Container } from "@/components/Container/Container";
import { QrCode } from "@/components/QrCode/QrCode";
import { formatPartialDate, toDateTimeAttribute } from "@/lib/partial-date";
import { shortLinkPath } from "@/lib/short-code";
import { stickerLabelFor } from "@/lib/sticker-label";
import { findAlbum } from "@/server/albums/queries";
import { requireOwner } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findPage } from "@/server/pages/queries";
import { ensureShortLink } from "@/server/short-links/queries";
import { getSiteOrigin } from "@/server/site-origin";
import styles from "./page.module.css";

type PagePageProps = Readonly<{ params: Promise<{ albumId: string; pageId: string }> }>;

const loadPage = async ({ params }: PagePageProps) => {
  const { ownerId } = await requireOwner();
  const { albumId, pageId } = await params;
  const album = await findAlbum(db, ownerId, albumId);
  const page = await findPage(db, ownerId, pageId);
  // Another owner's page looks exactly like one that doesn't exist
  if (!album || !page || page.albumId !== album.id) notFound();
  return { ownerId, album, page };
};

export const generateMetadata = async (props: PagePageProps): Promise<Metadata> => {
  const { page } = await loadPage(props);
  return { title: page.title };
};

const PagePage = async (props: PagePageProps) => {
  const { ownerId, album, page } = await loadPage(props);
  const code = await ensureShortLink(db, ownerId, page.id);
  if (!code) notFound();
  const shortLink = `${await getSiteOrigin()}${shortLinkPath(code)}`;
  const pageHref = `/albums/${album.id}/pages/${page.id}`;

  return (
    <Container>
      <div className={styles.page}>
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
              <time dateTime={toDateTimeAttribute(page.date)}>{formatPartialDate(page.date)}</time>
            </p>
          )}
          <div className={styles.actions}>
            <ButtonLink variant="secondary" size="small" href={`${pageHref}/edit`}>
              Edit page
            </ButtonLink>
            <ButtonLink variant="secondary" size="small" href={`${pageHref}/delete`}>
              Delete page
            </ButtonLink>
            <ButtonLink variant="secondary" size="small" href={`${shortLinkPath(code)}?preview=1`}>
              Preview as a visitor
            </ButtonLink>
          </div>
        </header>

        {page.description && <p className={styles.description}>{page.description}</p>}

        <section className={styles.sticker} aria-labelledby="sticker-heading">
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
    </Container>
  );
};

export default PagePage;
