import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Container } from "@/components/Container/Container";
import { RoleBadge } from "@/components/RoleBadge/RoleBadge";
import { listAlbums } from "@/server/albums/queries";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Your albums" };

const pluralPages = (count: number) => (count === 1 ? "1 page" : `${count} pages`);

const AlbumsPage = async () => {
  const { userId, user } = await requireUser();
  const albums = await listAlbums(db, userId);

  return (
    <Container>
      <div className={styles.page}>
        <div className={styles.heading}>
          <h1>Your albums</h1>
          {albums.length > 0 && <ButtonLink href="/albums/new">New album</ButtonLink>}
        </div>
        {albums.length === 0 ? (
          <div className={styles.empty}>
            <h2>Start your first album, {user.name}</h2>
            <p>
              An album can be anything worth remembering: a trip, a wedding, a child growing up, a
              pet or a whole life story.
            </p>
            <div>
              <ButtonLink href="/albums/new">New album</ButtonLink>
            </div>
          </div>
        ) : (
          <ul className={styles.list}>
            {albums.map((album) => (
              <li className={styles.album} key={album.id}>
                <h2>
                  {/* The whole card is clickable through this link */}
                  <Link className={styles.albumLink} href={`/albums/${album.id}`}>
                    {album.title}
                  </Link>
                </h2>
                <p className={styles.meta}>
                  <span>{pluralPages(album.pageCount)}</span>
                  <RoleBadge role={album.role} />
                </p>
                {album.description && <p className={styles.excerpt}>{album.description}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Container>
  );
};

export default AlbumsPage;
