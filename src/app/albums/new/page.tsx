import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { Container } from "@/components/Container/Container";
import { requireOwner } from "@/server/auth/session";
import { createAlbumAction } from "../actions";
import { AlbumForm } from "../AlbumForm";
import styles from "../forms.module.css";

export const metadata: Metadata = { title: "New album" };

const NewAlbumPage = async () => {
  await requireOwner();

  return (
    <Container>
      <div className={styles.page}>
        <Breadcrumbs trail={[{ label: "Your albums", href: "/albums" }]} current="New album" />
        <h1>New album</h1>
        <AlbumForm action={createAlbumAction} submitLabel="Create album" cancelHref="/albums" />
      </div>
    </Container>
  );
};

export default NewAlbumPage;
