import { membersCopy } from "@/content/members";
import type { AlbumRole } from "@/lib/album-role";
import styles from "./RoleBadge.module.css";

type RoleBadgeProps = Readonly<{ role: AlbumRole }>;

export const RoleBadge = ({ role }: RoleBadgeProps) => (
  <span className={styles.badge} data-role={role}>
    {membersCopy.roles[role].label}
  </span>
);
