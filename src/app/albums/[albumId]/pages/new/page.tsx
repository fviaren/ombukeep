import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { Container } from "@/components/Container/Container";
import { toDateFieldValues } from "@/lib/partial-date";
import { listNamedAudiences } from "@/server/access/audiences";
import { findAlbum } from "@/server/albums/queries";
import { requireMembership } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { createPageAction } from "../../../actions";
import styles from "../../../forms.module.css";
import { PageForm } from "../../../PageForm";

export const metadata: Metadata = { title: "New page" };

type NewPagePageProps = Readonly<{ params: Promise<{ albumId: string }> }>;

const NewPagePage = async ({ params }: NewPagePageProps) => {
  const membership = await requireMembership((await params).albumId);
  const album = await findAlbum(db, membership);
  if (!album) notFound();
  const audiences = await listNamedAudiences(db, membership);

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
            seenBy: "everyone",
            audienceIds: "",
            ...toDateFieldValues(null),
          }}
          submitLabel="Add page"
          cancelHref={`/albums/${album.id}`}
          audiences={audiences}
        />
      </div>
    </Container>
  );
};

export default NewPagePage;
