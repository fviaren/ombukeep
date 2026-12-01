import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { toOwnerIdFromVerifiedSession } from "@/server/owner";
import { auth } from "./auth";

// Every page, server action and route handler that touches owner data checks
// the session itself, through these helpers. Nothing relies on middleware
// alone (ADR 0004).

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export const requireOwner = async () => {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return {
    ownerId: toOwnerIdFromVerifiedSession(session.user.id),
    user: session.user,
    session: session.session,
  };
};
