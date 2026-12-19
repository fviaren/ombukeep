import "server-only";
import { and, asc, eq, inArray, lte, or, sql } from "drizzle-orm";
import type { ShortCode } from "@/lib/short-code";
import type { AlbumAccess } from "@/server/access/album-access";
import { hasVisitorPassword } from "@/server/access/audiences";
import { visiblePages } from "@/server/access/visible-pages";
import type { Database } from "@/server/db/client";
import { albums, pages, mediaItems } from "@/server/db/schema";
import { toPage } from "@/server/pages/queries";
import { ensureAlbumShortLinks } from "@/server/short-links/queries";

// What a sheet in the album's contents shows of a photo or video
export type PreviewItem = {
  id: string;
  storageKey: string;
  width: number;
  height: number;
  altText: string | null;
  // Only videos have one
  durationMs: number | null;
};

// How many photos a sheet shows at most: the cover and two more (ADR 0015)
const previewsPerPage = 3;

// Each page's number of ready photos and videos, and the ones its sheet shows: the
// chosen cover, or else the first one, then the earliest others. Only
// called with pages the access was already checked for.
const loadPageItems = async (
  db: Database,
  pageList: readonly { id: string; coverPhotoId: string | null }[],
) => {
  const pageIds = pageList.map((page) => page.id);
  const coverIds = pageList.flatMap((page) => (page.coverPhotoId ? [page.coverPhotoId] : []));
  const result = new Map<string, { count: number; videoCount: number; previews: PreviewItem[] }>();
  if (pageIds.length === 0) return result;

  const ranked = db
    .select({
      id: mediaItems.id,
      pageId: mediaItems.pageId,
      storageKey: mediaItems.storageKey,
      width: mediaItems.width,
      height: mediaItems.height,
      altText: mediaItems.altText,
      durationMs: mediaItems.durationMs,
      rank: sql<number>`row_number() over (partition by ${mediaItems.pageId} order by ${mediaItems.position}, ${mediaItems.createdAt})`.as(
        "rank",
      ),
      count: sql<number>`count(*) over (partition by ${mediaItems.pageId})`.as("count"),
      videoCount:
        sql<number>`count(*) filter (where ${mediaItems.kind} = 'video') over (partition by ${mediaItems.pageId})`.as(
          "video_count",
        ),
    })
    .from(mediaItems)
    .where(and(inArray(mediaItems.pageId, pageIds), eq(mediaItems.status, "ready")))
    .as("ranked");
  const rows = await db
    .select()
    .from(ranked)
    .where(
      coverIds.length > 0
        ? or(lte(ranked.rank, previewsPerPage), inArray(ranked.id, coverIds))
        : lte(ranked.rank, previewsPerPage),
    )
    .orderBy(asc(ranked.pageId), asc(ranked.rank));

  for (const page of pageList) {
    const own = rows.filter((row) => row.pageId === page.id);
    // A cover that's no longer a ready item of this page falls back to the first
    const cover = own.find((row) => row.id === page.coverPhotoId) ?? own[0];
    const others = own.filter((row) => row !== cover && Number(row.rank) <= previewsPerPage);
    const previews = (cover ? [cover, ...others] : others)
      .slice(0, previewsPerPage)
      .map(({ id, storageKey, width, height, altText, durationMs }) => ({
        id,
        storageKey,
        width,
        height,
        altText,
        durationMs,
      }));
    result.set(page.id, {
      count: Number(own[0]?.count ?? 0),
      videoCount: Number(own[0]?.videoCount ?? 0),
      previews,
    });
  }
  return result;
};

// Everything a visitor sees of an album: the pages they may see, in order,
// each with the short link visitors use to move between them and the items
// its sheet shows. Pages with nothing on them and no description are left out
// (ADR 0015), but their IDs are kept, so their own link can say so. Requires
// proof of access.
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
  const pageItems = await loadPageItems(db, rows);

  const withItems = rows.flatMap((row) => {
    const code: ShortCode | undefined = codes.get(row.id);
    const { count, videoCount, previews } = pageItems.get(row.id) ?? {
      count: 0,
      videoCount: 0,
      previews: [],
    };
    const counts = { photos: count - videoCount, videos: videoCount };
    return code ? [{ ...toPage(row), code, itemCount: count, counts, previews }] : [];
  });
  const isEmpty = (page: (typeof withItems)[number]) => page.itemCount === 0 && !page.description;

  return {
    album: { ...album, hasPassword: await hasVisitorPassword(db, album.id) },
    pages: withItems.filter((page) => !isEmpty(page)),
    emptyPageIds: new Set(withItems.filter(isEmpty).map((page) => page.id)),
  };
};

export type VisitorAlbum = NonNullable<Awaited<ReturnType<typeof loadVisitorAlbum>>>;
export type VisitorPage = VisitorAlbum["pages"][number];
