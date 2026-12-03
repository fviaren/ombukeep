import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { Container } from "@/components/Container/Container";
import { toDateFieldValues } from "@/lib/partial-date";
import { findAlbum } from "@/server/albums/queries";
import { requireOwner } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { createPageAction } from "../../../actions";
import styles from "../../../forms.module.css";
import { PageForm } from "../../../PageForm";

export const metadata: Metadata = { title: "New page" };

type NewPagePageProps = Readonly<{ params: Promise<{ albumId: string }> }>;

const NewPagePage = async ({ params }: NewPagePageProps) => {
  const { ownerId } = await requireOwner();
  const { albumId } = await params;
  const album = await findAlbum(db, ownerId, albumId);
  if (!album) notFound();

  return (
    <Container>
      <div className={styles.page}>
        <Breadcrumbs
          trail={[
            { label: "Your albums", href: "/albums" },
            { label: album.title, href: `/albums/${album.id}` },
          ]}
          current="New page"
        />
        <h1>New page</h1>
        <PageForm
          action={createPageAction.bind(null, album.id)}
          initialValues={{
            title: "",
            description: "",
            stickerLabel: "",
            ...toDateFieldValues(null),
          }}
          submitLabel="Add page"
          cancelHref={`/albums/${album.id}`}
        />
      </div>
    </Container>
  );
};

export default NewPagePage;
