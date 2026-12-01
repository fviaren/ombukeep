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
        <div className={styles.bar}>
          <Link className={styles.brand} href="/">
            {site.name}
          </Link>
          <nav aria-label="Main">
            <ul className={styles.links}>
              {session ? (
                <>
                  <li>
                    <Link href="/albums">Your albums</Link>
                  </li>
                  <li>
                    <Link href="/account">Account</Link>
                  </li>
                  <li>
                    <SignOutButton />
                  </li>
                </>
              ) : (
                <li>
                  <Link href="/sign-in">Sign in</Link>
                </li>
              )}
            </ul>
          </nav>
        </div>
      </Container>
    </header>
  );
};
