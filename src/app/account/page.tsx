import type { Metadata } from "next";
import { Container } from "@/components/Container/Container";
import { SignOutButton } from "@/components/SignOutButton/SignOutButton";
import { requireUser } from "@/server/auth/session";
import { listActiveSessions } from "@/server/auth/sessions";
import { db } from "@/server/db/client";
import { isDemoUser } from "@/server/demo/is-demo-user";
import { describeDevice } from "./describe-device";
import styles from "./page.module.css";
import { SignOutEverywhereButton } from "./SignOutEverywhereButton";

export const metadata: Metadata = { title: "Your account" };

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

const AccountPage = async () => {
  const { userId, user, session } = await requireUser();
  // Other demo sessions belong to other visitors, who share its public login,
  // so the demo sees only its own device and can't sign the others out
  const isDemo = await isDemoUser(db, userId);
  const activeSessions = (await listActiveSessions(db, userId)).filter(
    (active) => !isDemo || active.id === session.id,
  );
  const hasOtherSessions = activeSessions.some((active) => active.id !== session.id);

  return (
    <Container>
      <div className={styles.page}>
        <h1>Your account</h1>

        <section className={styles.section} aria-labelledby="details-heading">
          <h2 id="details-heading">Details</h2>
          <dl className={styles.details}>
            <dt>Name</dt>
            <dd>{user.name}</dd>
            <dt>Email</dt>
            <dd>{user.email}</dd>
          </dl>
        </section>

        <section className={styles.section} aria-labelledby="sessions-heading">
          <h2 id="sessions-heading">Where you&apos;re signed in</h2>
          <ul className={styles.sessions}>
            {activeSessions.map((active) => (
              <li key={active.id}>
                <strong>{describeDevice(active.userAgent)}</strong>
                {active.id === session.id && " (this device)"}
                <br />
                <span className={styles.muted}>
                  Signed in {dateFormat.format(new Date(active.createdAt))}
                </span>
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            <SignOutButton />
            {hasOtherSessions && <SignOutEverywhereButton />}
          </div>
        </section>
      </div>
    </Container>
  );
};

export default AccountPage;
