import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/server/db/client";
import { findMembership, findOwnership } from "@/server/members/membership";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import { auth } from "./auth";

// Every page, server action and route handler that touches album data checks
// the session itself, through these helpers. Nothing relies on middleware
// alone (ADR 0004).

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export const requireUser = async () => {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return {
    userId: toUserIdFromVerifiedSession(session.user.id),
    user: session.user,
    session: session.session,
  };
};

// Anyone who isn't a member gets the same 404 as for an album that doesn't
// exist, so album IDs reveal nothing (ADR 0010)
export const requireMembership = async (albumId: string) => {
  const { userId } = await requireUser();
  const membership = await findMembership(db, userId, albumId);
  if (!membership) notFound();
  return membership;
};

// Editors get the same 404 on owner-only screens: links to them aren't shown
export const requireOwnership = async (albumId: string) => {
  const { userId } = await requireUser();
  const ownership = await findOwnership(db, userId, albumId);
  if (!ownership) notFound();
  return ownership;
};
