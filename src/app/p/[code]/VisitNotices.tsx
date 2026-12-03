import Link from "next/link";
import { Button } from "@/components/Button/Button";
import { shortLinkCopy } from "@/content/short-links";
import type { ShortCode } from "@/lib/short-code";
import { shortLinkPath } from "@/lib/short-code";
import { forgetDeviceAction, unlockAction } from "./actions";
import { UnlockForm } from "./UnlockForm";
import styles from "./visit.module.css";

// The same screen for every locked code, so it reveals nothing (ADR 0001)
export const LockedNotice = ({ code }: Readonly<{ code: ShortCode }>) => (
  <section className={styles.notice} aria-labelledby="notice-heading">
    <h1 id="notice-heading">{shortLinkCopy.locked.heading}</h1>
    <p>{shortLinkCopy.locked.body}</p>
    <UnlockForm action={unlockAction.bind(null, code)} />
    <p className={styles.note}>{shortLinkCopy.locked.remember}</p>
    <p className={styles.note}>
      {shortLinkCopy.locked.owner}{" "}
      <Link href={`/sign-in?next=${encodeURIComponent(shortLinkPath(code))}`}>
        {shortLinkCopy.locked.signIn}
      </Link>
    </p>
  </section>
);

export const UnavailableNotice = () => (
  <section className={styles.notice} aria-labelledby="notice-heading">
    <h1 id="notice-heading">{shortLinkCopy.unavailable.heading}</h1>
    <p>{shortLinkCopy.unavailable.body}</p>
  </section>
);

type PreviewNoticeProps = Readonly<{ hasPassword: boolean; editHref: string }>;

export const PreviewNotice = ({ hasPassword, editHref }: PreviewNoticeProps) => (
  <aside className={styles.preview} aria-label="Preview">
    <p>
      {hasPassword ? shortLinkCopy.preview.withPassword : shortLinkCopy.preview.withoutPassword}
    </p>
    <Link href={editHref}>Back to editing</Link>
  </aside>
);

export const ForgetDeviceForm = ({ code }: Readonly<{ code: ShortCode }>) => (
  <form className={styles.forget} action={forgetDeviceAction.bind(null, code)}>
    <p>{shortLinkCopy.forget.hint}</p>
    <div>
      <Button type="submit" variant="secondary" size="small">
        Forget this album on this device
      </Button>
    </div>
  </form>
);
