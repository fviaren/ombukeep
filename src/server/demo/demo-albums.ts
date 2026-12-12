import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import type { DemoPage, DemoPhoto } from "@/content/demo";
import { demo } from "@/content/demo";
import { jpegInfo } from "@/lib/jpeg";
import { photoSizes } from "@/lib/photo";
import { createAudience, listNamedAudiences, setEveryonePassword } from "@/server/access/audiences";
import { createAlbum, deleteAlbum } from "@/server/albums/queries";
import type { Database } from "@/server/db/client";
import { accounts, albumMembers, mediaItems, users } from "@/server/db/schema";
import type { AlbumMembership } from "@/server/members/membership";
import { findOwnership } from "@/server/members/membership";
import { createPage } from "@/server/pages/queries";
import { createPendingItem, markItemReady, updateItemDetails } from "@/server/media/queries";
import { removePhotoFiles } from "@/server/storage/file-deletes";
import { newStorageKey, photoFileKey } from "@/server/storage/photo-files";
import type { PhotoStorage } from "@/server/storage/photo-storage";
import type { UserId } from "@/server/user-id";
import { toUserIdFromVerifiedSession } from "@/server/user-id";

const demoPhotosDir = join(process.cwd(), "demo", "photos");

// The demo photos are already small (ADR 0014), so one file serves every
// size; there's nothing to resize on the server.
const addDemoPhoto = async (
  database: Database,
  storage: PhotoStorage,
  membership: AlbumMembership,
  pageId: string,
  path: string,
  photo: DemoPhoto,
) => {
  const bytes = new Uint8Array(await readFile(path));
  const info = jpegInfo(bytes);
  if (!info || info.hasMetadata) throw new Error(`Demo photo ${photo.file} isn't a clean JPEG`);

  const storageKey = newStorageKey();
  await Promise.all(
    photoSizes.map((size) => storage.putFile(photoFileKey(storageKey, size), bytes)),
  );
  const created = await createPendingItem(database, membership, pageId, {
    storageKey,
    width: info.width,
    height: info.height,
    bytes: bytes.length * photoSizes.length,
    takenOn: null,
  });
  if (created.status !== "created") throw new Error(`Demo photo not added: ${created.status}`);
  await markItemReady(database, membership, created.item.id);
  await updateItemDetails(database, membership, created.item.id, {
    altText: photo.alt,
    caption: photo.caption ?? null,
    takenOn: null,
  });
};

// The demo's albums, pages and photos, as src/content/demo.ts describes them
export const seedDemoAlbums = async (database: Database, storage: PhotoStorage, userId: UserId) => {
  for (const album of demo.albums) {
    const { ownership } = await createAlbum(database, userId, {
      title: album.title,
      description: album.description,
    });
    if (album.visitorPassword) {
      await setEveryonePassword(database, ownership, album.visitorPassword);
    }
    for (const audience of album.audiences) {
      await createAudience(database, ownership, audience);
    }
    const audiences = await listNamedAudiences(database, ownership);
    const pages: readonly DemoPage[] = album.pages;
    for (const { onlyFor, photos, ...page } of pages) {
      const audienceIds = audiences
        .filter((audience) => onlyFor?.includes(audience.name))
        .map((audience) => audience.id);
      const [first, ...rest] = audienceIds;
      const created = await createPage(database, ownership, {
        ...page,
        seenBy:
          first === undefined
            ? { visibility: "everyone" }
            : { visibility: "audiences", audienceIds: [first, ...rest] },
      });
      // One at a time, so each photo takes the next position on the page
      for (const photo of photos) {
        const path = join(demoPhotosDir, album.photoFolder, photo.file);
        await addDemoPhoto(database, storage, ownership, created.id, path, photo);
      }
    }
  }
};

const findDemoUserId = async (database: Database) => {
  const [user] = await database
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, demo.email));
  return user ? toUserIdFromVerifiedSession(user.id) : null;
};

// Run by the daily cleanup: whatever people changed in the demo yesterday is
// gone, and it starts again as described (ADR 0020)
export const resetDemoAlbums = async (database: Database, storage: PhotoStorage) => {
  const userId = await findDemoUserId(database);
  if (!userId) return { reset: false };
  // The account was made once, with the password of the time; this keeps it
  // the one in src/content/demo.ts, so a changed password reaches production
  await database
    .update(accounts)
    .set({ password: await hashPassword(demo.password) })
    .where(and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")));
  const owned = await database
    .select({ albumId: albumMembers.albumId })
    .from(albumMembers)
    .where(and(eq(albumMembers.userId, userId), eq(albumMembers.role, "owner")));
  for (const { albumId } of owned) {
    const ownership = await findOwnership(database, userId, albumId);
    const deleted = ownership ? await deleteAlbum(database, ownership) : null;
    if (deleted) await removePhotoFiles(database, storage, deleted.storageKeys);
  }
  await seedDemoAlbums(database, storage, userId);
  return { reset: true };
};

// A preview starts with a copy of the production database, whose demo photos
// point at files in the production bucket, which previews can't read. Their
// files are missing from the preview's own bucket, so the demo is reset into
// it (ADR 0020). Checking one file is enough: a reset stores them all.
export const restoreMissingDemoFiles = async (database: Database, storage: PhotoStorage) => {
  const userId = await findDemoUserId(database);
  if (!userId) return { reset: false };
  const [item] = await database
    .select({ storageKey: mediaItems.storageKey })
    .from(mediaItems)
    .where(eq(mediaItems.uploadedBy, userId))
    .limit(1);
  if (item && (await storage.readStart(photoFileKey(item.storageKey, "thumb"), 1))) {
    return { reset: false };
  }
  return resetDemoAlbums(database, storage);
};
