import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/Container/Container";
import { site } from "@/content/site";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Page not found" };

const NotFoundPage = () => (
  <Container>
    <section className={styles.hero} aria-labelledby="not-found-heading">
      <h1 id="not-found-heading">{site.notFound.heading}</h1>
      <p>{site.notFound.body}</p>
      <p>
        <Link href="/">Go to the home page</Link>
      </p>
    </section>
  </Container>
);

export default NotFoundPage;
