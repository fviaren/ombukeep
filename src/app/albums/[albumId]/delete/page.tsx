import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Container } from "@/components/Container/Container";
import { findAlbum } from "@/server/albums/queries";
import { requireOwner } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { listPages } from "@/server/pages/queries";
import { deleteAlbumAction } from "../../actions";
import styles from "../../forms.module.css";

export const metadata: Metadata = { title: "Delete album" };

type DeleteAlbumPageProps = Readonly<{ params: Promise<{ albumId: string }> }>;

const pluralPages = (count: number) => (count === 1 ? "1 page" : `${count} pages`);

const DeleteAlbumPage = async ({ params }: DeleteAlbumPageProps) => {
  const { ownerId } = await requireOwner();
  const { albumId } = await params;
  const album = await findAlbum(db, ownerId, albumId);
  if (!album) notFound();
  const pageCount = (await listPages(db, ownerId, album.id))?.length ?? 0;

  return (
    <Container>
      <div className={styles.confirm}>
        <Breadcrumbs
          trail={[
            { label: "Your albums", href: "/albums" },
            { label: album.title, href: `/albums/${album.id}` },
          ]}
          current="Delete"
        />
        <h1>Delete this album?</h1>
        <p>
          “{album.title}” and its {pluralPages(pageCount)} will be deleted. This can&apos;t be
          undone.
        </p>
        <form action={deleteAlbumAction.bind(null, album.id)} className={styles.actions}>
          <Button type="submit" variant="danger">
            Delete album
          </Button>
          <ButtonLink variant="secondary" href={`/albums/${album.id}`}>
            Keep it
          </ButtonLink>
        </form>
      </div>
    </Container>
  );
};

export default DeleteAlbumPage;
