"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { invitationPath, invitationTokenSchema } from "@/lib/invitation-link";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { acceptInvitation } from "@/server/members/invitations";

// Joining happens only here, on the "Join album" click (ADR 0010)
export const acceptInvitationAction = async (token: string) => {
  const { userId, user } = await requireUser();
  const parsed = invitationTokenSchema.safeParse(token);
  if (!parsed.success) redirect("/albums");

  const result = await acceptInvitation(db, parsed.data, { userId, email: user.email });
  if (result.status === "joined") {
    revalidatePath("/albums");
    redirect(`/albums/${result.membership.albumId}`);
  }
  // The invitation page explains what went wrong
  redirect(invitationPath(parsed.data));
};
