import styles from "./PlayCircle.module.css";

// The round play symbol on videos (ADR 0022). It's for the eyes only; what
// it sits on says in words what pressing it does.
export const PlayCircle = () => (
  <span className={styles.circle} aria-hidden="true">
    <svg viewBox="0 0 24 24">
      <path d="M8 4.5v15l12-7.5z" />
    </svg>
  </span>
);
