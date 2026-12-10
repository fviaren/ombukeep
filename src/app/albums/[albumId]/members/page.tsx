import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { Button } from "@/components/Button/Button";
import { Container } from "@/components/Container/Container";
import { DismissibleMessage } from "@/components/FormMessage/DismissibleMessage";
import { FormMessage } from "@/components/FormMessage/FormMessage";
import { RoleBadge } from "@/components/RoleBadge/RoleBadge";
import { demo } from "@/content/demo";
import type { MembersOutcome } from "@/content/members";
import { membersCopy } from "@/content/members";
import { findAlbum } from "@/server/albums/queries";
import { requireMembership, requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { listPendingInvitations } from "@/server/members/invitations";
import { isOwner } from "@/server/members/membership";
import { listMembers } from "@/server/members/queries";
import {
  cancelInvitationAction,
  changeRoleAction,
  inviteMemberAction,
  leaveAlbumAction,
  removeMemberAction,
} from "./actions";
import { InviteForm } from "./InviteForm";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Members" };

type MembersPageProps = Readonly<{
  params: Promise<{ albumId: string }>;
  searchParams: Promise<{ done?: string | string[] }>;
}>;

const outcomes = Object.keys(membersCopy.done) as [MembersOutcome, ...MembersOutcome[]];
const outcomeSchema = z.enum(outcomes).optional().catch(undefined);

const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "long" });

const MembersPage = async ({ params, searchParams }: MembersPageProps) => {
  const membership = await requireMembership((await params).albumId);
  const { user } = await requireUser();
  const album = await findAlbum(db, membership);
  if (!album) notFound();
  const outcome = outcomeSchema.parse((await searchParams).done);
  const members = await listMembers(db, membership);
  const ownership = isOwner(membership) ? membership : null;
  const pending = ownership ? await listPendingInvitations(db, ownership) : [];
  const isLastOwner =
    ownership !== null && members.filter((member) => member.role === "owner").length === 1;

  return (
    <Container>
      <div className={styles.page}>
        <Breadcrumbs
          trail={[
            { label: "Your albums", href: "/albums" },
            { label: album.title, href: `/albums/${album.id}` },
          ]}
          current="Members"
        />

        <header className={styles.header}>
          <h1>Members</h1>
          {outcome &&
            (outcome === "last-owner" ? (
              <FormMessage tone="error">{membersCopy.done[outcome]}</FormMessage>
            ) : (
              <DismissibleMessage>{membersCopy.done[outcome]}</DismissibleMessage>
            ))}
          <p>{membersCopy.intro}</p>
          {!ownership && <p>{membersCopy.editorNote}</p>}
        </header>

        <section className={styles.section} aria-labelledby="people-heading">
          <h2 id="people-heading">People</h2>
          <ul className={styles.list}>
            {members.map((member) => {
              const isYou = member.userId === membership.userId;
              const name = isYou ? `${member.name} (you)` : member.name;
              const otherRole = member.role === "owner" ? "editor" : "owner";
              // The last owner steps down by making someone else an owner first
              const canChangeRole = ownership && !(isYou && isLastOwner);
              return (
                <li className={styles.member} key={member.userId}>
                  <div className={styles.who}>
                    <span className={styles.name}>{name}</span>
                    <RoleBadge role={member.role} />
                    <span className={styles.email}>{member.email}</span>
                  </div>
                  {ownership && (
                    <div className={styles.actions}>
                      {canChangeRole && (
                        <form
                          action={changeRoleAction.bind(null, album.id, member.userId, otherRole)}
                        >
                          <Button type="submit" variant="secondary" size="small">
                            Make {membersCopy.roles[otherRole].label.toLowerCase()}
                            <span className="visuallyHidden"> instead: {member.name}</span>
                          </Button>
                        </form>
                      )}
                      {!isYou && (
                        <form action={removeMemberAction.bind(null, album.id, member.userId)}>
                          <Button type="submit" variant="secondary" size="small">
                            Remove<span className="visuallyHidden"> {member.name}</span>
                          </Button>
                        </form>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {ownership && (
          <section className={styles.section} aria-labelledby="invite-heading">
            <h2 id="invite-heading">Invite someone</h2>
            {/* The demo's login is public, so it never sends email (ADR 0010) */}
            {user.email === demo.email ? (
              <p className={styles.notice}>{membersCopy.invite.demo}</p>
            ) : (
              <InviteForm action={inviteMemberAction.bind(null, album.id)} />
            )}
          </section>
        )}

        {pending.length > 0 && (
          <section className={styles.section} aria-labelledby="pending-heading">
            <h2 id="pending-heading">Waiting to join</h2>
            <p>{membersCopy.pendingNote}</p>
            <ul className={styles.list}>
              {pending.map((invitation) => (
                <li className={styles.member} key={invitation.id}>
                  <div className={styles.who}>
                    <span className={styles.name}>{invitation.email}</span>
                    <RoleBadge role={invitation.role} />
                    <span className={styles.email}>
                      Invitation works until {dayFormat.format(invitation.expiresAt)}
                    </span>
                  </div>
                  <div className={styles.actions}>
                    <form action={cancelInvitationAction.bind(null, album.id, invitation.id)}>
                      <Button type="submit" variant="secondary" size="small">
                        Cancel invitation
                        <span className="visuallyHidden"> for {invitation.email}</span>
                      </Button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className={styles.section} aria-labelledby="leave-heading">
          <h2 id="leave-heading">Leave the album</h2>
          {isLastOwner ? (
            <p>{membersCopy.lastOwner}</p>
          ) : (
            <>
              <p>{membersCopy.leave}</p>
              <form action={leaveAlbumAction.bind(null, album.id)}>
                <Button type="submit" variant="danger">
                  Leave album
                </Button>
              </form>
            </>
          )}
        </section>
      </div>
    </Container>
  );
};

export default MembersPage;
