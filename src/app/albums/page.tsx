import type { Metadata } from "next";
import { Container } from "@/components/Container/Container";
import { listAlbums } from "@/server/albums/queries";
import { requireOwner } from "@/server/auth/session";
import { db } from "@/server/db/client";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Your albums" };

const AlbumsPage = async () => {
  const { ownerId, user } = await requireOwner();
  const albums = await listAlbums(db, ownerId);

  return (
    <Container>
      <div className={styles.page}>
        <h1>Your albums</h1>
        {albums.length === 0 ? (
          <div className={styles.empty}>
            <h2>Start your first album, {user.name}</h2>
            <p>Creating albums and pages is coming in the next update.</p>
          </div>
        ) : (
          <ul className={styles.list}>
            {albums.map((album) => (
              <li className={styles.album} key={album.id}>
                <h2>{album.title}</h2>
                {album.description && <p>{album.description}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Container>
  );
};

export default AlbumsPage;
