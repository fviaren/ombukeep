// What a page holds: photos and videos, in one list (ADR 0021). Shared by the
// database schema, the server checks and the screens, so all three agree.

export const mediaKinds = ["photo", "video"] as const;
export type MediaKind = (typeof mediaKinds)[number];

// An item is "pending" from the moment its upload is signed until the server
// has checked the stored files; only "ready" items are ever shown.
export const mediaStatuses = ["pending", "ready"] as const;
export type MediaStatus = (typeof mediaStatuses)[number];

// Photos and videos together (ADR 0021)
export const maxItemsPerPage = 200;

// Storage counts against the account that added the item (ADR 0013)
export const storageQuotaBytes = 1024 * 1024 * 1024;

// "3 photos", "1 video" or "3 photos · 1 video"; null when there's nothing
export const itemCountLabel = ({ photos, videos }: { photos: number; videos: number }) =>
  [
    photos > 0 && `${photos} ${photos === 1 ? "photo" : "photos"}`,
    videos > 0 && `${videos} ${videos === 1 ? "video" : "videos"}`,
  ]
    .filter(Boolean)
    .join(" · ") || null;

export const countByKind = (items: readonly { kind: MediaKind }[]) => {
  const videos = items.filter((item) => item.kind === "video").length;
  return { photos: items.length - videos, videos };
};
