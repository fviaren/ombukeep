import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { SignOutButton } from "@/components/SignOutButton/SignOutButton";
import { shortLinkCopy } from "@/content/short-links";
import type { ShortCode } from "@/lib/short-code";
import { shortLinkPath } from "@/lib/short-code";
import { getSession } from "@/server/auth/session";
import { forgetDeviceAction, unlockAction } from "./actions";
import type { BlockedVisit, Preview } from "./resolve-visit";
import { UnlockForm } from "./UnlockForm";
import styles from "./visit.module.css";

type NoticeProps = Readonly<{ heading: string; body: string; children?: ReactNode }>;

const Notice = ({ heading, body, children }: NoticeProps) => (
  <section className={styles.notice} aria-labelledby="notice-heading">
    <h1 id="notice-heading">{heading}</h1>
    <p>{body}</p>
    {children}
  </section>
);

type PasswordFormProps = Readonly<{ code: ShortCode; submitLabel: string }>;

const AlbumPasswordForm = ({ code, submitLabel }: PasswordFormProps) => (
  <UnlockForm
    action={unlockAction.bind(null, code)}
    label="Album password"
    submitLabel={submitLabel}
  />
);

const AnotherPassword = ({ code, submitLabel }: PasswordFormProps) => (
  <div className={styles.anotherPassword}>
    <p>{shortLinkCopy.anotherPassword.question}</p>
    <UnlockForm
      action={unlockAction.bind(null, code)}
      label={shortLinkCopy.anotherPassword.label}
      submitLabel={submitLabel}
      variant="secondary"
    />
  </div>
);

const ToAlbum = ({ code }: Readonly<{ code: ShortCode }>) => (
  <div className={styles.wideButton}>
    <ButtonLink href={`${shortLinkPath(code)}/album`}>{shortLinkCopy.toAlbum}</ButtonLink>
  </div>
);

// The same screen for every locked code, so it reveals nothing about the
// album (ADR 0001). Only the visitor's own account is named.
const LockedNotice = async ({ code }: Readonly<{ code: ShortCode }>) => {
  const session = await getSession();
  const signInPath = `/sign-in?next=${encodeURIComponent(shortLinkPath(code))}`;
  return (
    <Notice heading={shortLinkCopy.locked.heading} body={shortLinkCopy.locked.body}>
      <AlbumPasswordForm code={code} submitLabel="Open the album" />
      <p className={styles.note}>{shortLinkCopy.locked.remember}</p>
      {session ? (
        <div className={styles.otherAccount}>
          <p className={styles.note}>
            {shortLinkCopy.locked.signedInAs(session.user.name)} {shortLinkCopy.locked.otherAccount}
          </p>
          <div>
            <SignOutButton size="small" />
          </div>
        </div>
      ) : (
        <p className={styles.note}>
          {shortLinkCopy.locked.owner} <Link href={signInPath}>{shortLinkCopy.locked.signIn}</Link>
        </p>
      )}
    </Notice>
  );
};

type PageDeletedProps = Readonly<Extract<BlockedVisit, { kind: "pageDeleted" }>>;

const PageDeletedNotice = ({ code, album }: PageDeletedProps) => {
  const { heading, locked, open } = shortLinkCopy.pageDeleted;
  switch (album) {
    case "locked":
      return (
        <Notice heading={heading} body={locked}>
          <AlbumPasswordForm code={code} submitLabel="Open the album" />
        </Notice>
      );
    case "open":
      return (
        <Notice heading={heading} body={open}>
          <ToAlbum code={code} />
        </Notice>
      );
    case "empty":
      return (
        <Notice heading={heading} body={shortLinkCopy.noOtherPages}>
          <AnotherPassword code={code} submitLabel="Open the album" />
        </Notice>
      );
  }
};

type NotSharedProps = Readonly<Extract<BlockedVisit, { kind: "notShared" }>>;

const NotSharedNotice = ({ code, album }: NotSharedProps) => (
  <Notice
    heading={shortLinkCopy.notShared.heading}
    body={album === "open" ? shortLinkCopy.notShared.open : shortLinkCopy.noOtherPages}
  >
    {album === "open" && <ToAlbum code={code} />}
    <AnotherPassword code={code} submitLabel="Open the page" />
  </Notice>
);

// Why a code's page can't be shown, and what to do about it (ADR 0024)
export const BlockedNotice = ({ visit }: Readonly<{ visit: BlockedVisit }>) => {
  switch (visit.kind) {
    case "unavailable":
      return <Notice {...shortLinkCopy.unavailable} />;
    case "albumDeleted":
      return <Notice {...shortLinkCopy.albumDeleted} />;
    case "locked":
      return <LockedNotice code={visit.code} />;
    case "pageDeleted":
      return <PageDeletedNotice {...visit} />;
    case "notShared":
      return <NotSharedNotice {...visit} />;
  }
};

type PreviewNoticeProps = Readonly<{
  preview: Preview;
  // This screen's own path, so choosing an audience reloads it
  path: string;
  editHref: string;
}>;

// Undefined while the album has no password at all
export const findPreviewed = (preview: Preview) =>
  preview.audiences.find((audience) => audience.id === preview.audienceId);

// Members choose which audience to preview as (ADR 0011). A plain GET form,
// so it works without JavaScript.
export const PreviewNotice = ({ preview, path, editHref }: PreviewNoticeProps) => {
  const previewed = findPreviewed(preview);
  return (
    <aside className={styles.preview} aria-label="Preview">
      {!previewed ? (
        <p>{shortLinkCopy.preview.withoutPassword}</p>
      ) : (
        <div className={styles.previewChoice}>
          <p>{shortLinkCopy.preview.seeingAs(previewed.name)}</p>
          {preview.audiences.length > 1 && (
            <form className={styles.previewForm} method="get" action={path}>
              <label htmlFor="preview-as">Preview as</label>
              <select id="preview-as" name="preview" defaultValue={preview.audienceId ?? ""}>
                {preview.audiences.map((audience) => (
                  <option key={audience.id} value={audience.id}>
                    {audience.name ?? shortLinkCopy.preview.generalPassword}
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
