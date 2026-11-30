import styles from "./SkipLink.module.css";

type SkipLinkProps = Readonly<{ targetId: string }>;

export const SkipLink = ({ targetId }: SkipLinkProps) => (
  <a className={styles.skipLink} href={`#${targetId}`}>
    Skip to content
  </a>
);
