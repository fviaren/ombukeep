import "server-only";
import { and, asc, eq, exists, inArray, or } from "drizzle-orm";
import type { ShortCode } from "@/lib/short-code";
import type { AlbumAccess, PageScope } from "@/server/access/album-access";
import { hasVisitorPassword } from "@/server/access/audiences";
import type { Database } from "@/server/db/client";
import { albums, pageAudiences, pages } from "@/server/db/schema";
import { toPage } from "@/server/pages/queries";
import { ensureAlbumShortLinks } from "@/server/short-links/queries";

// The pages a scope may see: all of them for members, otherwise the pages for
// everyone and those for one of its audiences (ADR 0011). A page whose
// audiences were all deleted matches neither, so it stays hidden.
const visiblePages = (db: Database, scope: PageScope) =>
  scope.kind === "all"
    ? undefined
    : or(
        eq(pages.visibility, "everyone"),
        exists(
          db
            .select({ pageId: pageAudiences.pageId })
            .from(pageAudiences)
            .where(
              and(
                eq(pageAudiences.pageId, pages.id),
                inArray(pageAudiences.audienceId, [...scope.audienceIds]),
              ),
            ),
        ),
      );

// Everything a visitor sees of an album: the pages they may see, in order,
// each with the short link visitors use to move between them. Requires proof
// of access.
export const loadVisitorAlbum = async (db: Database, access: AlbumAccess) => {
  const [album] = await db
    .select({ id: albums.id, title: albums.title, description: albums.description })
    .from(albums)
    .where(eq(albums.id, access.albumId));
  if (!album) return null;

  const rows = await db
    .select()
    .from(pages)
    .where(and(eq(pages.albumId, album.id), visiblePages(db, access.scope)))
    .orderBy(asc(pages.position));
  const codes = await ensureAlbumShortLinks(db, access);
  return {
    album: { ...album, hasPassword: await hasVisitorPassword(db, album.id) },
    pages: rows.flatMap((row) => {
      const code: ShortCode | undefined = codes.get(row.id);
      return code ? [{ ...toPage(row), code }] : [];
    }),
  };
};

export type VisitorAlbum = NonNullable<Awaited<ReturnType<typeof loadVisitorAlbum>>>;
