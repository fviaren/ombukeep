import { Container } from "@/components/Container/Container";
import { site } from "@/content/site";
import styles from "./SiteFooter.module.css";

export const SiteFooter = () => (
  <footer className={styles.footer}>
    <Container>
      <p>{site.footer.note}</p>
    </Container>
  </footer>
);
