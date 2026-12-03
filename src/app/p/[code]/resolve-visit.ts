import "server-only";
import { cache } from "react";
import type { ShortCode } from "@/lib/short-code";
import { shortCodeSchema } from "@/lib/short-code";
import { findAccessAsOwner } from "@/server/access/grants";
import { findDeviceAccess } from "@/server/access/visitor-access";
import { getSession } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { toOwnerIdFromVerifiedSession } from "@/server/owner";
import { resolveShortLink } from "@/server/short-links/queries";
import type { VisitorAlbum } from "@/server/visitor/queries";
import { loadVisitorAlbum } from "@/server/visitor/queries";

export type Visit =
  | { kind: "notFound" }
  | { kind: "unavailable" }
  | { kind: "owner"; albumId: string; pageId: string }
  | { kind: "locked"; code: ShortCode }
  | {
      kind: "visitor";
      code: ShortCode;
      pageId: string;
      // The owner looking at what visitors see
      isPreview: boolean;
      visitorAlbum: VisitorAlbum;
    };

// What the person opening /p/<code> may see (ADR 0001). The owner is sent to
// their own screens unless they ask for a preview; everyone else needs this
// device to have unlocked the album.
export const resolveVisit = cache(
  async (rawCode: string, wantsPreview: boolean): Promise<Visit> => {
    const code = shortCodeSchema.safeParse(rawCode);
    if (!code.success) return { kind: "notFound" };

    const session = await getSession();
    const viewer = session ? toOwnerIdFromVerifiedSession(session.user.id) : null;
    const target = await resolveShortLink(db, code.data, viewer);
    if (target.status === "unknown") return { kind: "notFound" };
    if (target.status === "unavailable") return { kind: "unavailable" };

    if (target.isOwner && viewer && !wantsPreview) {
      return { kind: "owner", albumId: target.albumId, pageId: target.pageId };
    }
    const access =
      target.isOwner && viewer
        ? await findAccessAsOwner(db, viewer, target.albumId)
        : await findDeviceAccess(db, target.albumId);
    if (!access) return { kind: "locked", code: code.data };

    const visitorAlbum = await loadVisitorAlbum(db, access);
    if (!visitorAlbum) return { kind: "notFound" };
    return {
      kind: "visitor",
      code: code.data,
      pageId: target.pageId,
      isPreview: access.via === "owner",
      visitorAlbum,
    };
  },
);

type PreviewParams = Promise<{ preview?: string | string[] }>;

export const readPreviewParam = async (searchParams: PreviewParams) =>
  (await searchParams).preview === "1";

// Links between visitor screens keep the owner in preview
export const visitHref = (code: ShortCode, isPreview: boolean, screen: "page" | "album") =>
  `/p/${code}${screen === "album" ? "/album" : ""}${isPreview ? "?preview=1" : ""}`;
