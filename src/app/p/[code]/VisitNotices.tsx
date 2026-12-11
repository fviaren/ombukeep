import Link from "next/link";
import { Button } from "@/components/Button/Button";
import { SignOutButton } from "@/components/SignOutButton/SignOutButton";
import { shortLinkCopy } from "@/content/short-links";
import type { ShortCode } from "@/lib/short-code";
import { shortLinkPath } from "@/lib/short-code";
import { getSession } from "@/server/auth/session";
import { forgetDeviceAction, unlockAction } from "./actions";
import type { Preview } from "./resolve-visit";
import { UnlockForm } from "./UnlockForm";
import styles from "./visit.module.css";

// The same screen for every locked code, so it reveals nothing about the
// album (ADR 0001). Only the visitor's own account is named.
export const LockedNotice = async ({ code }: Readonly<{ code: ShortCode }>) => {
  const session = await getSession();
  const signInPath = `/sign-in?next=${encodeURIComponent(shortLinkPath(code))}`;
  return (
    <section className={styles.notice} aria-labelledby="notice-heading">
      <h1 id="notice-heading">{shortLinkCopy.locked.heading}</h1>
      <p>{shortLinkCopy.locked.body}</p>
      <UnlockForm action={unlockAction.bind(null, code)} />
      <p className={styles.note}>{shortLinkCopy.locked.remember}</p>
      {session ? (
        <div className={styles.otherAccount}>
          <p className={styles.note}>
            {shortLinkCopy.locked.signedInAs(session.user.name)} {shortLinkCopy.locked.otherAccount}
          </p>
          <div>
            <SignOutButton returnTo={signInPath} size="small" />
          </div>
        </div>
      ) : (
        <p className={styles.note}>
          {shortLinkCopy.locked.owner} <Link href={signInPath}>{shortLinkCopy.locked.signIn}</Link>
        </p>
      )}
    </section>
  );
};

export const UnavailableNotice = () => (
  <section className={styles.notice} aria-labelledby="notice-heading">
    <h1 id="notice-heading">{shortLinkCopy.unavailable.heading}</h1>
    <p>{shortLinkCopy.unavailable.body}</p>
  </section>
);

type PreviewNoticeProps = Readonly<{
  preview: Preview;
  // This screen's own path, so choosing an audience reloads it
  path: string;
  editHref: string;
}>;

export const previewLabel = (preview: Preview) =>
  preview.audiences.find((audience) => audience.id === preview.audienceId)?.label ?? null;

// Members choose which audience to preview as (ADR 0011). A plain GET form,
// so it works without JavaScript.
export const PreviewNotice = ({ preview, path, editHref }: PreviewNoticeProps) => {
  const label = previewLabel(preview);
  return (
    <aside className={styles.preview} aria-label="Preview">
      {label === null ? (
        <p>{shortLinkCopy.preview.withoutPassword}</p>
      ) : (
        <div className={styles.previewChoice}>
          <p>{shortLinkCopy.preview.seeingAs(label)}</p>
          {preview.audiences.length > 1 && (
            <form className={styles.previewForm} method="get" action={path}>
              <label htmlFor="preview-as">Preview as</label>
              <select id="preview-as" name="preview" defaultValue={preview.audienceId ?? ""}>
                {preview.audiences.map((audience) => (
                  <option key={audience.id} value={audience.id}>
                    {audience.label}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="secondary" size="small">
                Show
              </Button>
            </form>
          )}
        </div>
      )}
      <Link href={editHref}>Back to editing</Link>
    </aside>
  );
};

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
