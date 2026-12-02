import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { Container } from "@/components/Container/Container";
import { toDateFieldValues } from "@/lib/partial-date";
import { findAlbum } from "@/server/albums/queries";
import { requireOwner } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findPage } from "@/server/pages/queries";
import { updatePageAction } from "../../../../actions";
import styles from "../../../../forms.module.css";
import { PageForm } from "../../../../PageForm";

export const metadata: Metadata = { title: "Edit page" };

type EditPagePageProps = Readonly<{ params: Promise<{ albumId: string; pageId: string }> }>;

const EditPagePage = async ({ params }: EditPagePageProps) => {
  const { ownerId } = await requireOwner();
  const { albumId, pageId } = await params;
  const album = await findAlbum(db, ownerId, albumId);
  const page = await findPage(db, ownerId, pageId);
  if (!album || !page || page.albumId !== album.id) notFound();

  return (
    <Container>
      <div className={styles.page}>
        <Breadcrumbs
          trail={[
            { label: "Your albums", href: "/albums" },
            { label: album.title, href: `/albums/${album.id}` },
          ]}
          current={`Edit “${page.title}”`}
        />
        <h1>Edit page</h1>
        <PageForm
          action={updatePageAction.bind(null, album.id, page.id)}
          initialValues={{
            title: page.title,
            description: page.description ?? "",
            stickerLabel: page.stickerLabel ?? "",
            ...toDateFieldValues(page.date),
          }}
          submitLabel="Save changes"
          cancelHref={`/albums/${album.id}`}
        />
      </div>
    </Container>
  );
};

export default EditPagePage;
