import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import { demo } from "@/content/demo";
import type { TestItem } from "@/content/test-videos";
import { testVideoAlbum } from "@/content/test-videos";
import { seenByEveryone } from "@/lib/audience";
import { jpegInfo } from "@/lib/jpeg";
import { mp4Info } from "@/lib/mp4";
import { setEveryonePassword } from "@/server/access/audiences";
import { createAlbum } from "@/server/albums/queries";
import type { Database } from "@/server/db/client";
import { albumMembers, albums, users } from "@/server/db/schema";
import { createPendingItem, markItemReady, updateItemDetails } from "@/server/media/queries";
import type { AlbumMembership } from "@/server/members/membership";
import { createPage } from "@/server/pages/queries";
import { newStorageKey, photoFileKey, videoFileKey } from "@/server/storage/photo-files";
import type { PhotoStorage } from "@/server/storage/photo-storage";
import { toUserIdFromVerifiedSession } from "@/server/user-id";

const demoDir = join(process.cwd(), "demo");
const photosDir = join(demoDir, "photos", "life-with-fluffy");
const videosDir = join(demoDir, "test-videos");

const read = async (dir: string, file: string) => new Uint8Array(await readFile(join(dir, file)));

type Deployment = Readonly<Record<string, string | undefined>>;

// Previews and computers without Vercel, so never the live site
export const hasTestVideos = ({ VERCEL, VERCEL_ENV }: Deployment) =>
  VERCEL_ENV === "preview" || (VERCEL === undefined && VERCEL_ENV === undefined);

const readFiles = async (item: TestItem) => {
  if ("photo" in item) {
    const photo = await read(photosDir, item.photo);
    return { thumb: photo, medium: photo, large: photo, video: null };
  }
  const poster = await read(videosDir, `${item.video}-poster.jpg`);
  return {
    thumb: await read(videosDir, `${item.video}-thumb.jpg`),
    medium: poster,
    large: poster,
    video: await read(videosDir, `${item.video}.mp4`),
  };
};

const addItem = async (
  database: Database,
  storage: PhotoStorage,
  membership: AlbumMembership,
  pageId: string,
  item: TestItem,
) => {
  const { video, ...images } = await readFiles(item);
  const size = jpegInfo(images.large);
  const info = video && mp4Info(video, video.length);
  if (!size || (video && (!info || info.hasMetadata))) throw new Error("A test file isn't clean");

  const storageKey = newStorageKey();
  for (const name of ["thumb", "medium", "large"] as const) {
    await storage.putFile(photoFileKey(storageKey, name), images[name]);
  }
  if (video) await storage.putFile(videoFileKey(storageKey), video);
  const files = [...Object.values(images), ...(video ? [video] : [])];
  const created = await createPendingItem(database, membership, pageId, {
    storageKey,
    width: size.width,
    height: size.height,
    bytes: files.reduce((total, file) => total + file.length, 0),
    takenOn: null,
    durationMs: info?.durationMs,
  });
  if (created.status !== "created") throw new Error(`Test item not added: ${created.status}`);
  await markItemReady(database, membership, created.item.id);
  await updateItemDetails(database, membership, created.item.id, {
    altText: item.alt || null,
    caption: item.caption,
    takenOn: null,
  });
};

// Adds the album to the demo account, once
export const ensureTestVideos = async (database: Database, storage: PhotoStorage) => {
  const [user] = await database
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, demo.email));
  if (!user) return { added: false };
  const [existing] = await database
    .select({ id: albums.id })
    .from(albums)
    .innerJoin(albumMembers, eq(albumMembers.albumId, albums.id))
    .where(and(eq(albumMembers.userId, user.id), eq(albums.title, testVideoAlbum.title)));
  if (existing) return { added: false };

  const { title, description, visitorPassword, pages } = testVideoAlbum;
  const { ownership } = await createAlbum(database, toUserIdFromVerifiedSession(user.id), {
    title,
    description,
  });
  await setEveryonePassword(database, ownership, visitorPassword);
  for (const { items, ...page } of pages) {
    const created = await createPage(database, ownership, {
      ...page,
      date: null,
      stickerLabel: null,
      seenBy: seenByEveryone,
    });
    // One at a time, so each takes the next position on the page
    for (const item of items) await addItem(database, storage, ownership, created.id, item);
  }
  return { added: true };
};
