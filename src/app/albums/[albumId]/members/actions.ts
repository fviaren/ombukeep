"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { MembersOutcome } from "@/content/members";
import { membersCopy } from "@/content/members";
import { invitationPath } from "@/lib/invitation-link";
import type { AlbumRole } from "@/lib/album-role";
import { findAlbum } from "@/server/albums/queries";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { sendEmail } from "@/server/email/send-email";
import { invitationEmail } from "@/server/email/templates";
import { cancelInvitation, inviteMember } from "@/server/members/invitations";
import { findMembership, findOwnership } from "@/server/members/membership";
import type { MemberChange } from "@/server/members/queries";
import { changeMemberRole, leaveAlbum, removeMember } from "@/server/members/queries";
import { getSiteOrigin } from "@/server/site-origin";
import { parseInvitationForm, readFormValues } from "../../form-schemas";
import type { InviteState } from "./invite-state";

// Only owners invite, remove and change roles (ADR 0010). Each action checks
// the role itself and goes through queries that need an ownership, so an
// editor's forged request can't change who belongs to the album.

const ownershipOf = async (albumId: string) => {
  const { userId } = await requireUser();
  const ownership = await findOwnership(db, userId, albumId);
  if (!ownership) redirect("/albums");
  return ownership;
};

const membersPath = (albumId: string) => `/albums/${albumId}/members`;

const finish = (albumId: string, outcome: MembersOutcome) => {
  revalidatePath(`/albums/${albumId}`, "layout");
  redirect(`${membersPath(albumId)}?done=${outcome}`);
};

const finishChange = (albumId: string, change: MemberChange, outcome: MembersOutcome) =>
  // A member who's gone already needs no message
  finish(albumId, change === "last-owner" ? "last-owner" : outcome);

const refused = (message: string, values: Record<string, string>): InviteState => ({
  status: "error",
  message,
  fieldErrors: {},
  values,
});

export const inviteMemberAction = async (
  albumId: string,
  _previous: InviteState,
  formData: FormData,
): Promise<InviteState> => {
  const ownership = await ownershipOf(albumId);
  const values = readFormValues(formData);
  const parsed = parseInvitationForm(values);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: parsed.fieldErrors,
      values,
    };
  }

  const result = await inviteMember(db, ownership, parsed.data);
  switch (result.status) {
    case "demo":
      return refused(membersCopy.invite.demo, values);
    case "already-member":
      return refused(membersCopy.invite.alreadyMember, values);
    case "limit":
      return refused(membersCopy.invite.limit, values);
    case "invited":
      break;
  }

  const { user } = await requireUser();
  const album = await findAlbum(db, ownership);
  const link = `${await getSiteOrigin()}${invitationPath(result.token)}`;
  // The owner can still copy the link if the email can't be sent: until the
  // domain is set up, email only reaches the site owner's address (ADR 0002)
  const emailed = await sendEmail(
    invitationEmail({
      to: result.email,
      inviterName: user.name,
      albumTitle: album?.title ?? "",
      role: result.role,
      link,
    }),
  ).then(
    () => true,
    (error: unknown) => {
      console.error("Invitation email could not be sent", error);
      return false;
    },
  );

  revalidatePath(membersPath(albumId));
  return { status: "invited", email: result.email, role: result.role, link, emailed };
};

export const cancelInvitationAction = async (albumId: string, invitationId: string) => {
  await cancelInvitation(db, await ownershipOf(albumId), invitationId);
  finish(albumId, "cancelled");
};

export const changeRoleAction = async (albumId: string, userId: string, role: AlbumRole) => {
  const change = await changeMemberRole(db, await ownershipOf(albumId), userId, role);
  finishChange(albumId, change, "role-changed");
};

export const removeMemberAction = async (albumId: string, userId: string) => {
  const change = await removeMember(db, await ownershipOf(albumId), userId);
  finishChange(albumId, change, "removed");
};

// Any member may leave, so this needs a membership, not an ownership
export const leaveAlbumAction = async (albumId: string) => {
  const { userId } = await requireUser();
  const membership = await findMembership(db, userId, albumId);
  if (!membership) redirect("/albums");
  const change = await leaveAlbum(db, membership);
  if (change === "last-owner") finish(albumId, "last-owner");
  revalidatePath("/albums");
  redirect("/albums");
};
