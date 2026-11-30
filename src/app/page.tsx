import { Container } from "@/components/Container/Container";
import { site } from "@/content/site";
import styles from "./page.module.css";

const HomePage = () => (
  <Container>
    <section className={styles.hero} aria-labelledby="home-heading">
      <h1 id="home-heading">{site.home.heading}</h1>
      <p className={styles.lead}>{site.home.lead}</p>
      <p>{site.home.body}</p>
      <p className={styles.status}>{site.home.status}</p>
    </section>
  </Container>
);

export default HomePage;
