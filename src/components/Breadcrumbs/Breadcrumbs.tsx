import Link from "next/link";
import styles from "./Breadcrumbs.module.css";

type Crumb = { label: string; href: string };

type BreadcrumbsProps = Readonly<{ trail: readonly Crumb[]; current: string }>;

export const Breadcrumbs = ({ trail, current }: BreadcrumbsProps) => (
  <nav aria-label="Breadcrumb">
    <ol className={styles.list}>
      {trail.map((crumb) => (
        <li key={crumb.href}>
          <Link href={crumb.href}>{crumb.label}</Link>
        </li>
      ))}
      <li aria-current="page">{current}</li>
    </ol>
  </nav>
);
