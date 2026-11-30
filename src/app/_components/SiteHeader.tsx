import Link from "next/link";
import { Container } from "@/components/Container/Container";
import { site } from "@/content/site";
import styles from "./SiteHeader.module.css";

export const SiteHeader = () => (
  <header className={styles.header}>
    <Container>
      <Link className={styles.brand} href="/">
        {site.name}
      </Link>
    </Container>
  </header>
);
