import "server-only";
import { asc, eq } from "drizzle-orm";
import type { ShortCode } from "@/lib/short-code";
import type { AlbumAccess } from "@/server/access/album-access";
import type { Database } from "@/server/db/client";
import { albums, pages } from "@/server/db/schema";
import { toPage } from "@/server/pages/queries";
import { ensureAlbumShortLinks } from "@/server/short-links/queries";

// Everything a visitor sees of an album: its pages in order, each with the
// short link visitors use to move between them. Requires proof of access.
export const loadVisitorAlbum = async (db: Database, access: AlbumAccess) => {
  const [album] = await db
    .select({
      id: albums.id,
      title: albums.title,
      description: albums.description,
      passwordHash: albums.passwordHash,
    })
    .from(albums)
    .where(eq(albums.id, access.albumId));
  if (!album) return null;

  const rows = await db
    .select()
    .from(pages)
    .where(eq(pages.albumId, album.id))
    .orderBy(asc(pages.position));
  const codes = await ensureAlbumShortLinks(db, access);
  return {
    album: {
      id: album.id,
      title: album.title,
      description: album.description,
      hasPassword: album.passwordHash !== null,
    },
    pages: rows.flatMap((row) => {
      const code: ShortCode | undefined = codes.get(row.id);
      return code ? [{ ...toPage(row), code }] : [];
    }),
  };
};

export type VisitorAlbum = NonNullable<Awaited<ReturnType<typeof loadVisitorAlbum>>>;
