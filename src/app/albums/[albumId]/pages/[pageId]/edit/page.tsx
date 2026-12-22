import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Container } from "@/components/Container/Container";
import { toDateFieldValues } from "@/lib/partial-date";
import { listNamedAudiences } from "@/server/access/audiences";
import { findAlbum } from "@/server/albums/queries";
import { requireMembership } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findPage, listPageAudienceIds } from "@/server/pages/queries";
import { updatePageAction } from "../../../../actions";
import styles from "../../../../forms.module.css";
import { PageForm } from "../../../../PageForm";

export const metadata: Metadata = { title: "Edit page" };

type EditPagePageProps = Readonly<{ params: Promise<{ albumId: string; pageId: string }> }>;

const EditPagePage = async ({ params }: EditPagePageProps) => {
  const { albumId, pageId } = await params;
  const membership = await requireMembership(albumId);
  const album = await findAlbum(db, membership);
  const page = await findPage(db, membership, pageId);
  if (!album || !page) notFound();
  const audiences = await listNamedAudiences(db, membership);
  const audienceIds = (await listPageAudienceIds(db, membership, [page.id])).get(page.id) ?? [];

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
            seenBy: page.visibility,
            audienceIds: audienceIds.join(","),
            ...toDateFieldValues(page.date),
          }}
          submitLabel="Save changes"
          cancelHref={`/albums/${album.id}`}
          audiences={audiences}
        />
        <section className={styles.deleteSection} aria-labelledby="delete-heading">
          <h2 id="delete-heading">Delete this page</h2>
          <p>Its photos go with it. Its QR code will say it was deleted, and lead to the album.</p>
          <ButtonLink variant="dangerOutline" href={`/albums/${album.id}/pages/${page.id}/delete`}>
            Delete page
          </ButtonLink>
        </section>
      </div>
    </Container>
  );
};

export default EditPagePage;
