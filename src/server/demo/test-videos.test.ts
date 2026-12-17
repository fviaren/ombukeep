import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { demo } from "@/content/demo";
import { testVideoAlbum } from "@/content/test-videos";
import { albums, mediaItems, users } from "@/server/db/schema";
import { createTestDatabase } from "@/test/test-database";
import { unusedStorage } from "@/test/unused-storage";
import { ensureTestVideos, hasTestVideos } from "./test-videos";

describe("where the test videos appear", () => {
  it.each([
    ["the live site", { VERCEL: "1", VERCEL_ENV: "production" }, false],
    ["an unknown Vercel deployment", { VERCEL: "1" }, false],
    ["a preview", { VERCEL: "1", VERCEL_ENV: "preview" }, true],
    ["a computer", {}, true],
  ])("%s", (_name, settings, expected) => {
    expect(hasTestVideos(settings)).toBe(expected);
  });
});

describe("the test videos", () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  const files = new Set<string>();
  const storage = {
    ...unusedStorage,
    putFile: async (fileKey: string) => {
      files.add(fileKey);
    },
  };

  beforeAll(async () => {
    db = await createTestDatabase();
  }, 60_000);

  it("are added to the demo account once, and to nobody else", async () => {
    await db.insert(users).values({ id: "someone", name: "Someone", email: "someone@example.com" });
    expect(await ensureTestVideos(db, storage)).toEqual({ added: false });

    await db.insert(users).values({ id: "demo", name: "Demo", email: demo.email });
    expect(await ensureTestVideos(db, storage)).toEqual({ added: true });
    expect(await ensureTestVideos(db, storage)).toEqual({ added: false });

    expect(await db.select({ title: albums.title }).from(albums)).toEqual([
      { title: testVideoAlbum.title },
    ]);
    const videos = await db.select().from(mediaItems).where(eq(mediaItems.kind, "video"));
    expect(videos.map((video) => video.durationMs)).toEqual([6000, 6000, 6000]);
    expect([...files].filter((key) => key.endsWith(".mp4"))).toHaveLength(3);
  }, 30_000);
});
