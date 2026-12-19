import type { MediaKind } from "@/lib/media";

// What the editor calls a photo or a video, inside and at the start of a
// sentence
export const itemNames: Record<MediaKind, { noun: string; title: string }> = {
  photo: { noun: "photo", title: "Photo" },
  video: { noun: "video", title: "Video" },
};
