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

// What a member previews as: one of the album's audiences (ADR 0011)
export type Preview = {
  audiences: { id: string; label: string }[];
  audienceId: string | null;
};

export type Visit =
  | { kind: "notFound" }
  | { kind: "unavailable" }
  | { kind: "member"; albumId: string; pageId: string }
  | { kind: "locked"; code: ShortCode }
  | {
      kind: "visitor";
      code: ShortCode;
      pageId: string;
      // Set when a member is looking at what visitors see
      preview: Preview | null;
      visitorAlbum: VisitorAlbum;
      // The proof of access, for loading the page's photos
      access: AlbumAccess;
    };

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
    label: audience.kind === "everyone" ? "Everyone" : (audience.name ?? ""),
  }));
  return { audiences, audienceId: audienceIds[0] ?? null };
};

// What the person opening /p/<code> may see (ADR 0001, ADR 0011). Members are
// sent to the editing screens unless they ask for a preview; everyone else
// needs this device to have unlocked the album for an audience that may see
// the page.
export const resolveVisit = cache(
  async (rawCode: string, previewParam: PreviewParam): Promise<Visit> => {
    const code = shortCodeSchema.safeParse(rawCode);
    if (!code.success) return { kind: "notFound" };

    const session = await getSession();
    const viewer = session ? toUserIdFromVerifiedSession(session.user.id) : null;
    const target = await resolveShortLink(db, code.data, viewer);
    if (target.status === "unknown") return { kind: "notFound" };
    if (target.status === "unavailable") return { kind: "unavailable" };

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
    // A page this device's audiences can't see looks like any private page.
    // An empty one they may see says so (ADR 0015).
    const canSeePage =
      visitorAlbum.pages.some((page) => page.id === target.pageId) ||
      visitorAlbum.emptyPageIds.has(target.pageId);
    if (!canSeePage && !preview) return { kind: "locked", code: code.data };

    return {
      kind: "visitor",
      code: code.data,
      pageId: target.pageId,
      preview,
      visitorAlbum,
      access,
    };
  },
);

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
