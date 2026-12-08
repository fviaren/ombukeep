import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { requireMembership } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findPage } from "@/server/pages/queries";
import { listPhotos } from "@/server/photos/queries";
import { deletePhotoAction } from "../actions";
import styles from "../PhotoPanel.module.css";

export const metadata: Metadata = { title: "Delete photo" };

type DeletePhotoPageProps = Readonly<{
  params: Promise<{ albumId: string; pageId: string; photoId: string }>;
}>;

// Asks first, in the editor's place, like deleting a page (ADR 0015)
const DeletePhotoPage = async ({ params }: DeletePhotoPageProps) => {
  const { albumId, pageId, photoId } = await params;
  const membership = await requireMembership(albumId);
  const page = await findPage(db, membership, pageId);
  const photos = page ? ((await listPhotos(db, membership, page.id)) ?? []) : [];
  const index = photos.findIndex((photo) => photo.id === photoId);
  if (!page || index < 0) notFound();
  const photoHref = `/albums/${albumId}/pages/${page.id}/photos/${photoId}`;

  return (
    <section className={styles.panel} aria-labelledby="delete-photo-heading" data-photo-panel>
      <h2 id="delete-photo-heading">Delete photo {index + 1}?</h2>
      <p>It will be removed from “{page.title}”, with its files. This can&apos;t be undone.</p>
      <form
        action={deletePhotoAction.bind(null, albumId, page.id, photoId)}
        className={styles.moves}
      >
        <Button type="submit" variant="danger">
          Delete photo
        </Button>
        <ButtonLink variant="secondary" href={photoHref}>
          Keep it
        </ButtonLink>
      </form>
    </section>
  );
};

export default DeletePhotoPage;
