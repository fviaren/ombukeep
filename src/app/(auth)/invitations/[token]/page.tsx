import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/Button/Button";
import { SignOutButton } from "@/components/SignOutButton/SignOutButton";
import { membersCopy } from "@/content/members";
import { invitationPath, invitationTokenSchema } from "@/lib/invitation-link";
import { withReturnPath } from "@/lib/return-path";
import { getSession } from "@/server/auth/session";
import { db } from "@/server/db/client";
import type { InvitationLookup } from "@/server/members/invitations";
import { lookUpInvitation } from "@/server/members/invitations";
import { toUserIdFromVerifiedSession } from "@/server/user-id";
import styles from "../../form.module.css";
import { acceptInvitationAction } from "./actions";

export const metadata: Metadata = { title: "Invitation" };

type InvitationPageProps = Readonly<{ params: Promise<{ token: string }> }>;

const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "long" });

const Ended = () => (
  <>
    <h1>{membersCopy.invitation.ended.heading}</h1>
    <p>{membersCopy.invitation.ended.body}</p>
    <p className={styles.links}>
      <Link href="/albums">Go to your albums</Link>
    </p>
  </>
);

const InvitationPage = async ({ params }: InvitationPageProps) => {
  const token = invitationTokenSchema.safeParse((await params).token);
  if (!token.success) return <Ended />;
  const path = invitationPath(token.data);

  // Nothing about the album is shown until the invited person signs in
  const session = await getSession();
  if (!session) {
    return (
      <>
        <h1>{membersCopy.invitation.signedOut.heading}</h1>
        <p>{membersCopy.invitation.signedOut.body}</p>
        <p className={styles.links}>
          <Link href={withReturnPath("/sign-in", path)}>Sign in to see the invitation</Link>
          <Link href={withReturnPath("/sign-up", path)}>Create an account</Link>
        </p>
      </>
    );
  }

  const lookup: InvitationLookup = await lookUpInvitation(db, token.data, {
    userId: toUserIdFromVerifiedSession(session.user.id),
    email: session.user.email,
  });

  switch (lookup.status) {
    case "member":
      redirect(`/albums/${lookup.albumId}`);
    case "ended":
      return <Ended />;
    case "other-email":
      return (
        <>
          <h1>{membersCopy.invitation.otherEmail.heading}</h1>
          <p>
            You&apos;re signed in as <strong>{session.user.email}</strong>, but the invitation was
            sent to <strong>{lookup.maskedEmail}</strong>.
          </p>
          <p>{membersCopy.invitation.otherEmail.body}</p>
          <div>
            <SignOutButton returnTo={withReturnPath("/sign-in", path)} />
          </div>
        </>
      );
    case "open": {
      const { invitation } = lookup;
      const role = membersCopy.roles[invitation.role];
      return (
        <>
          <h1>Join “{invitation.albumTitle}”</h1>
          <p>
            {invitation.inviterName} invited you to help with this album as{" "}
            {invitation.role === "owner" ? "an owner" : "an editor"}.
          </p>
          <p>
            <strong>{role.label}:</strong> {role.description}
          </p>
          <form className={styles.form} action={acceptInvitationAction.bind(null, token.data)}>
            <Button type="submit">Join album</Button>
          </form>
          <p className={styles.links}>
            The invitation is for {invitation.email} and works until{" "}
            {dayFormat.format(invitation.expiresAt)}.
          </p>
        </>
      );
    }
  }
};

export default InvitationPage;
