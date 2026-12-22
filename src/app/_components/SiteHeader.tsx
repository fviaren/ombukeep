import Link from "next/link";
import { Container } from "@/components/Container/Container";
import { SignOutButton } from "@/components/SignOutButton/SignOutButton";
import { site } from "@/content/site";
import { getSession } from "@/server/auth/session";
import styles from "./SiteHeader.module.css";

export const SiteHeader = async () => {
  const session = await getSession();

  return (
    <header className={styles.header}>
      <Container>
        <div className={styles.bar} data-signed-out={session ? undefined : true}>
          <Link className={styles.brand} href="/">
            {site.name}
          </Link>
          <nav className={styles.nav} aria-label="Main">
            <ul className={styles.links}>
              {session ? (
                <>
                  <li>
                    <Link href="/albums">Your albums</Link>
                  </li>
                  <li>
                    <Link href="/account">Account</Link>
                  </li>
                </>
              ) : (
                <li>
                  <Link href="/sign-in">Sign in</Link>
                </li>
              )}
            </ul>
          </nav>
          {/* An action, not a place to go, so it sits outside the navigation */}
          {session && (
            <div className={styles.signOut}>
              <SignOutButton size="small" />
            </div>
          )}
        </div>
      </Container>
    </header>
  );
};
