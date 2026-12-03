import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { Button } from "@/components/Button/Button";
import { Container } from "@/components/Container/Container";
import { FormMessage } from "@/components/FormMessage/FormMessage";
import type { SharingOutcome } from "@/content/sharing";
import { sharingCopy } from "@/content/sharing";
import { countActiveGrants } from "@/server/access/grants";
import { findAlbum } from "@/server/albums/queries";
import { requireOwner } from "@/server/auth/session";
import { db } from "@/server/db/client";
import {
  removeAlbumPasswordAction,
  setAlbumPasswordAction,
  signOutVisitorsAction,
} from "./actions";
import { AlbumPasswordForm } from "./AlbumPasswordForm";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Sharing" };

type SharingPageProps = Readonly<{
  params: Promise<{ albumId: string }>;
  searchParams: Promise<{ done?: string | string[] }>;
}>;

const outcomes = Object.keys(sharingCopy.done) as [SharingOutcome, ...SharingOutcome[]];
const outcomeSchema = z.enum(outcomes).optional().catch(undefined);

const SharingPage = async ({ params, searchParams }: SharingPageProps) => {
  const { ownerId } = await requireOwner();
  const album = await findAlbum(db, ownerId, (await params).albumId);
  if (!album) notFound();
  const outcome = outcomeSchema.parse((await searchParams).done);
  const hasPassword = album.passwordHash !== null;
  const devices = hasPassword ? await countActiveGrants(db, ownerId, album.id) : 0;

  return (
    <Container>
      <div className={styles.page}>
        <Breadcrumbs
          trail={[
            { label: "Your albums", href: "/albums" },
            { label: album.title, href: `/albums/${album.id}` },
          ]}
          current="Sharing"
        />

        <header className={styles.header}>
          <h1>Sharing</h1>
          {outcome && <FormMessage tone="success">{sharingCopy.done[outcome]}</FormMessage>}
          <p>{hasPassword ? sharingCopy.withPassword : sharingCopy.withoutPassword}</p>
          {hasPassword && (
            <p className={styles.status}>
              {devices === 0
                ? "No devices have opened it yet."
                : `${devices} ${devices === 1 ? "device has" : "devices have"} opened it.`}
            </p>
          )}
        </header>

        <section className={styles.section} aria-labelledby="password-heading">
          <h2 id="password-heading">{hasPassword ? "Change the password" : "Set a password"}</h2>
          {hasPassword && <p>{sharingCopy.changeNote}</p>}
          <AlbumPasswordForm
            action={setAlbumPasswordAction.bind(null, album.id)}
            hasPassword={hasPassword}
          />
        </section>

        {hasPassword && (
          <>
            <section className={styles.section} aria-labelledby="sign-out-heading">
              <h2 id="sign-out-heading">Sign out all visitors</h2>
              <p>{sharingCopy.signOut}</p>
              <form action={signOutVisitorsAction.bind(null, album.id)}>
                <Button type="submit" variant="secondary">
                  Sign out all visitors
                </Button>
              </form>
            </section>

            <section className={styles.section} aria-labelledby="remove-heading">
              <h2 id="remove-heading">Remove the password</h2>
              <p>{sharingCopy.remove}</p>
              <form action={removeAlbumPasswordAction.bind(null, album.id)}>
                <Button type="submit" variant="danger">
                  Remove password
                </Button>
              </form>
            </section>
          </>
        )}
      </div>
    </Container>
  );
};

export default SharingPage;
