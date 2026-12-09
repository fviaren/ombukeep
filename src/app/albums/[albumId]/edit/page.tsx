import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Container } from "@/components/Container/Container";
import { findAlbum } from "@/server/albums/queries";
import { requireMembership } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { isOwner } from "@/server/members/membership";
import { updateAlbumAction } from "../../actions";
import { AlbumForm } from "../../AlbumForm";
import styles from "../../forms.module.css";

export const metadata: Metadata = { title: "Edit album" };

type EditAlbumPageProps = Readonly<{ params: Promise<{ albumId: string }> }>;

const EditAlbumPage = async ({ params }: EditAlbumPageProps) => {
  const membership = await requireMembership((await params).albumId);
  const album = await findAlbum(db, membership);
  if (!album) notFound();

  return (
    <Container>
      <div className={styles.page}>
        <Breadcrumbs
          trail={[
            { label: "Your albums", href: "/albums" },
            { label: album.title, href: `/albums/${album.id}` },
          ]}
          current="Edit"
        />
        <h1>Edit album</h1>
        <AlbumForm
          action={updateAlbumAction.bind(null, album.id)}
          initialValues={{ title: album.title, description: album.description ?? "" }}
          submitLabel="Save changes"
          cancelHref={`/albums/${album.id}`}
        />
        {isOwner(membership) && (
          <section className={styles.deleteSection} aria-labelledby="delete-heading">
            <h2 id="delete-heading">Delete this album</h2>
            <p>All its pages and photos go with it, and its QR codes stop working.</p>
            <ButtonLink variant="dangerOutline" href={`/albums/${album.id}/delete`}>
              Delete album
            </ButtonLink>
          </section>
        )}
      </div>
    </Container>
  );
};

export default EditAlbumPage;
