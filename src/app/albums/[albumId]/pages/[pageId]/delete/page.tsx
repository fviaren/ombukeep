import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Container } from "@/components/Container/Container";
import { findAlbum } from "@/server/albums/queries";
import { requireOwner } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findPage } from "@/server/pages/queries";
import { deletePageAction } from "../../../../actions";
import styles from "../../../../forms.module.css";

export const metadata: Metadata = { title: "Delete page" };

type DeletePagePageProps = Readonly<{ params: Promise<{ albumId: string; pageId: string }> }>;

const DeletePagePage = async ({ params }: DeletePagePageProps) => {
  const { ownerId } = await requireOwner();
  const { albumId, pageId } = await params;
  const album = await findAlbum(db, ownerId, albumId);
  const page = await findPage(db, ownerId, pageId);
  if (!album || !page || page.albumId !== album.id) notFound();

  return (
    <Container>
      <div className={styles.confirm}>
        <Breadcrumbs
          trail={[
            { label: "Your albums", href: "/albums" },
            { label: album.title, href: `/albums/${album.id}` },
          ]}
          current={`Delete “${page.title}”`}
        />
        <h1>Delete this page?</h1>
        <p>
          “{page.title}” will be deleted from “{album.title}”. This can&apos;t be undone.
        </p>
        <form action={deletePageAction.bind(null, album.id, page.id)} className={styles.actions}>
          <Button type="submit" variant="danger">
            Delete page
          </Button>
          <ButtonLink variant="secondary" href={`/albums/${album.id}`}>
            Keep it
          </ButtonLink>
        </form>
      </div>
    </Container>
  );
};

export default DeletePagePage;
