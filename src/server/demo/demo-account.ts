import "server-only";
import { hashPassword } from "better-auth/crypto";
import { demo } from "@/content/demo";
import { setAlbumPassword } from "@/server/access/album-password";
import { createAlbum } from "@/server/albums/queries";
import { auth } from "@/server/auth/auth";
import { db } from "@/server/db/client";
import { createPage } from "@/server/pages/queries";
import { toUserIdFromVerifiedSession } from "@/server/user-id";

// Creates the fictional demo owner with sample albums, once. It skips the
// sign-up flow (and its email), so the address doesn't need a real inbox.
export const ensureDemoAccount = async () => {
  const context = await auth.$context;
  if (await context.internalAdapter.findUserByEmail(demo.email)) return;

  const user = await context.internalAdapter.createUser(
    { name: demo.name, email: demo.email, emailVerified: true },
    { method: "admin" },
  );
  await context.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    // The same hashing Better Auth uses for sign-ups
    password: await hashPassword(demo.password),
  });

  const userId = toUserIdFromVerifiedSession(user.id);
  for (const album of demo.albums) {
    const { ownership } = await createAlbum(db, userId, {
      title: album.title,
      description: album.description,
    });
    for (const page of album.pages) {
      await createPage(db, ownership, page);
    }
    if (album.visitorPassword) {
      await setAlbumPassword(db, ownership, album.visitorPassword);
    }
  }
};
