import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { Button } from "@/components/Button/Button";
import { Container } from "@/components/Container/Container";
import { DismissibleMessage } from "@/components/FormMessage/DismissibleMessage";
import type { SharingOutcome } from "@/content/sharing";
import { sharingCopy } from "@/content/sharing";
import { maxAudiencesPerAlbum } from "@/lib/audience";
import { listAudiences } from "@/server/access/audiences";
import { countActiveGrantsByAudience } from "@/server/access/grants";
import { findAlbum } from "@/server/albums/queries";
import { requireOwnership } from "@/server/auth/session";
import { db } from "@/server/db/client";
import {
  changeAudiencePasswordAction,
  createAudienceAction,
  deleteAudienceAction,
  removeAlbumPasswordAction,
  renameAudienceAction,
  setAlbumPasswordAction,
  signOutVisitorsAction,
} from "./actions";
import styles from "./page.module.css";
import { NewAudienceForm, PasswordForm, RenameAudienceForm } from "./SharingForms";

export const metadata: Metadata = { title: "Sharing" };

type SharingPageProps = Readonly<{
  params: Promise<{ albumId: string }>;
  searchParams: Promise<{ done?: string | string[] }>;
}>;

const outcomes = Object.keys(sharingCopy.done) as [SharingOutcome, ...SharingOutcome[]];
const outcomeSchema = z.enum(outcomes).optional().catch(undefined);

const devicesText = (devices: number) =>
  devices === 0
    ? "No devices have opened it yet."
    : `${devices} ${devices === 1 ? "device has" : "devices have"} opened it.`;

const SharingPage = async ({ params, searchParams }: SharingPageProps) => {
  const ownership = await requireOwnership((await params).albumId);
  const album = await findAlbum(db, ownership);
  if (!album) notFound();
  const outcome = outcomeSchema.parse((await searchParams).done);
  const audiences = await listAudiences(db, ownership);
  const devices = await countActiveGrantsByAudience(db, ownership);
  const everyone = audiences.find((audience) => audience.kind === "everyone");
  const named = audiences.filter((audience) => audience.kind === "named");
  const totalDevices = [...devices.values()].reduce((sum, count) => sum + count, 0);
  const canAddMore = audiences.length < maxAudiencesPerAlbum;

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
          {outcome && <DismissibleMessage>{sharingCopy.done[outcome]}</DismissibleMessage>}
          <p>{audiences.length > 0 ? sharingCopy.withPassword : sharingCopy.withoutPassword}</p>
        </header>

        <section className={styles.section} aria-labelledby="everyone-heading">
          <h2 id="everyone-heading">Password for everyone</h2>
          <p>{sharingCopy.everyone.intro}</p>
          {everyone && (
            <p className={styles.status}>{devicesText(devices.get(everyone.id) ?? 0)}</p>
          )}
          {everyone && <p>{sharingCopy.everyone.changeNote}</p>}
          {everyone || canAddMore ? (
            <PasswordForm
              action={setAlbumPasswordAction.bind(null, album.id)}
              label={everyone ? "New password" : "Password"}
              submitLabel={everyone ? "Change password" : "Set password"}
            />
          ) : (
            <p>{sharingCopy.errors.limit}</p>
          )}
          {everyone && (
            <details className={styles.more}>
              <summary>Remove the password for everyone</summary>
              <p>{sharingCopy.everyone.remove}</p>
              <form action={removeAlbumPasswordAction.bind(null, album.id)}>
                <Button type="submit" variant="danger">
                  Remove password
                </Button>
              </form>
            </details>
          )}
        </section>

        <section className={styles.section} aria-labelledby="audiences-heading">
          <h2 id="audiences-heading">Audiences</h2>
          <p>{sharingCopy.audiences.intro}</p>
          {named.length === 0 ? (
            <p>{sharingCopy.audiences.none}</p>
          ) : (
            <ul className={styles.audiences}>
              {named.map((audience) => {
                const name = audience.name ?? "";
                return (
                  <li className={styles.audience} key={audience.id}>
                    <h3>{name}</h3>
                    <p className={styles.status}>{devicesText(devices.get(audience.id) ?? 0)}</p>
                    <details className={styles.more}>
                      <summary>Change “{name}”</summary>
                      <RenameAudienceForm
                        action={renameAudienceAction.bind(null, album.id, audience.id)}
                        name={name}
                      />
                      <p>{sharingCopy.audiences.changeNote}</p>
                      <PasswordForm
                        action={changeAudiencePasswordAction.bind(null, album.id, audience.id)}
                        label="New password"
                        submitLabel="Change password"
                      />
                      <p>{sharingCopy.audiences.delete}</p>
                      <form action={deleteAudienceAction.bind(null, album.id, audience.id)}>
                        <Button type="submit" variant="danger">
                          Delete “{name}”
                        </Button>
                      </form>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
          {canAddMore ? (
            <details className={styles.more}>
              <summary>Add an audience</summary>
              <NewAudienceForm action={createAudienceAction.bind(null, album.id)} />
            </details>
          ) : (
            <p>{sharingCopy.errors.limit}</p>
          )}
        </section>

        {totalDevices > 0 && (
          <section className={styles.section} aria-labelledby="sign-out-heading">
            <h2 id="sign-out-heading">Sign out all visitors</h2>
            <p className={styles.status}>{devicesText(totalDevices)}</p>
            <p>{sharingCopy.signOut}</p>
            <form action={signOutVisitorsAction.bind(null, album.id)}>
              <Button type="submit" variant="secondary">
                Sign out all visitors
              </Button>
            </form>
          </section>
        )}
      </div>
    </Container>
  );
};

export default SharingPage;
