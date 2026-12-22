import "server-only";
import { cache } from "react";
import type { ShortCode } from "@/lib/short-code";
import { shortCodeSchema } from "@/lib/short-code";
import type { AlbumAccess } from "@/server/access/album-access";
import { listAudiences } from "@/server/access/audiences";
import { findAccessAsMember } from "@/server/access/grants";
import { findDeviceAccess } from "@/server/access/visitor-access";
import { getSession } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findMembership } from "@/server/members/membership";
import type { UserId } from "@/server/user-id";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { resolveShortLink } from "@/server/short-links/queries";
import type { VisitorAlbum } from "@/server/visitor/queries";
import { loadVisitorAlbum } from "@/server/visitor/queries";

// What a member previews as: one of the album's audiences (ADR 0011). The
// one with the general password has no name.
export type Preview = {
  audiences: { id: string; name: string | null }[];
  audienceId: string | null;
};

// Screens that say why the page can't be shown (ADR 0024)
export type BlockedVisit =
  | { kind: "unavailable" }
  | { kind: "albumDeleted" }
  | { kind: "locked"; code: ShortCode }
  // "locked" until this device has a password. "empty" when its passwords
  // open none of the album's other pages.
  | { kind: "pageDeleted"; code: ShortCode; album: "locked" | "open" | "empty" }
  | { kind: "notShared"; code: ShortCode; album: "open" | "empty" };

type OpenAlbum = {
  kind: "visitor";
  code: ShortCode;
  // Set when a member is looking at what visitors see
  preview: Preview | null;
  visitorAlbum: VisitorAlbum;
  // The proof of access, for loading the page's photos
  access: AlbumAccess;
};

type Elsewhere =
  | { kind: "notFound" }
  // Members go to the editing screens. No page when theirs was deleted.
  | { kind: "member"; albumId: string; pageId: string | null }
  | BlockedVisit;

export type PageVisit = Elsewhere | (OpenAlbum & { pageId: string });
export type AlbumVisit = Elsewhere | OpenAlbum;

// "1" asks for the default preview; an audience ID for that audience's
export type PreviewParam = string | null;

const findPreview = async (
  viewer: UserId,
  albumId: string,
  audienceIds: readonly string[],
): Promise<Preview | null> => {
  const membership = await findMembership(db, viewer, albumId);
  if (!membership) return null;
  const audiences = (await listAudiences(db, membership)).map((audience) => ({
    id: audience.id,
    name: audience.kind === "everyone" ? null : (audience.name ?? ""),
  }));
  return { audiences, audienceId: audienceIds[0] ?? null };
};

// The code decides where someone lands, the password decides what they see
// (ADR 0024). Members are sent to the editing screens unless they ask for a
// preview; everyone else needs this device to have unlocked the album. When
// it has, but the code's own page can't be shown, the album comes with the
// reason, so each screen can choose between them.
const openShortLink = cache(
  async (
    rawCode: string,
    previewParam: PreviewParam,
  ): Promise<
    | Elsewhere
    | (OpenAlbum & { pageId: string; blocked: null })
    | (OpenAlbum & { pageId: null; blocked: BlockedVisit })
  > => {
    const code = shortCodeSchema.safeParse(rawCode);
    if (!code.success) return { kind: "notFound" };

    const session = await getSession();
    const viewer = session ? toUserIdFromVerifiedSession(session.user.id) : null;
    const target = await resolveShortLink(db, code.data, viewer);
    if (target.status === "unknown") return { kind: "notFound" };
    if (target.status === "unavailable") return { kind: "unavailable" };
    if (target.status === "album-deleted") return { kind: "albumDeleted" };
    if (target.status === "page-deleted") {
      if (target.isMember) return { kind: "member", albumId: target.albumId, pageId: null };
      const access = await findDeviceAccess(db, target.albumId);
      if (!access) return { kind: "pageDeleted", code: code.data, album: "locked" };
      const visitorAlbum = await loadVisitorAlbum(db, access);
      if (!visitorAlbum) return { kind: "notFound" };
      return {
        kind: "visitor",
        code: code.data,
        preview: null,
        visitorAlbum,
        access,
        pageId: null,
        blocked: {
          kind: "pageDeleted",
          code: code.data,
          album: visitorAlbum.pages.length > 0 ? "open" : "empty",
        },
      };
    }

    if (target.isMember && viewer && previewParam === null) {
      return { kind: "member", albumId: target.albumId, pageId: target.pageId };
    }
    const access =
      target.isMember && viewer
        ? await findAccessAsMember(db, viewer, target.albumId, previewParam)
        : await findDeviceAccess(db, target.albumId);
    if (!access) return { kind: "locked", code: code.data };

    const visitorAlbum = await loadVisitorAlbum(db, access);
    if (!visitorAlbum) return { kind: "notFound" };
    const preview =
      access.via === "member" && viewer
        ? await findPreview(
            viewer,
            target.albumId,
            access.scope.kind === "audiences" ? access.scope.audienceIds : [],
          )
        : null;
    const open = { kind: "visitor", code: code.data, preview, visitorAlbum, access } as const;
    // An empty page they may see says so itself (ADR 0015), and a preview
    // explains to members why a page is hidden
    const canSeePage =
      visitorAlbum.pages.some((page) => page.id === target.pageId) ||
      visitorAlbum.emptyPageIds.has(target.pageId);
    if (canSeePage || preview) return { ...open, pageId: target.pageId, blocked: null };
    return {
      ...open,
      pageId: null,
      blocked: {
        kind: "notShared",
        code: code.data,
        album: visitorAlbum.pages.length > 0 ? "open" : "empty",
      },
    };
  },
);

// What the person opening /p/<code> gets
export const resolveVisit = async (
  rawCode: string,
  previewParam: PreviewParam,
): Promise<PageVisit> => {
  const link = await openShortLink(rawCode, previewParam);
  if (link.kind !== "visitor") return link;
  return link.blocked ?? link;
};

// What the person opening /p/<code>/album gets: the album even when the
// code's own page can't be shown, as long as there's a page to see in it
export const resolveAlbumVisit = async (
  rawCode: string,
  previewParam: PreviewParam,
): Promise<AlbumVisit> => {
  const link = await openShortLink(rawCode, previewParam);
  if (link.kind !== "visitor") return link;
  return link.blocked && link.visitorAlbum.pages.length === 0 ? link.blocked : link;
};

type PreviewParams = Promise<{ preview?: string | string[] }>;

export const readPreviewParam = async (searchParams: PreviewParams): Promise<PreviewParam> => {
  const { preview } = await searchParams;
  return typeof preview === "string" && preview.length > 0 ? preview : null;
};

// Links between visitor screens keep a member in the same preview
export const visitHref = (code: ShortCode, preview: Preview | null, screen: "page" | "album") => {
  const path = `/p/${code}${screen === "album" ? "/album" : ""}`;
  return preview ? `${path}?preview=${preview.audienceId ?? "1"}` : path;
};
