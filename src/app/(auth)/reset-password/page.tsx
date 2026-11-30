import type { Metadata } from "next";
import Link from "next/link";
import styles from "../form.module.css";
import { ResetPasswordForm } from "./ResetPasswordForm";

export const metadata: Metadata = { title: "Choose a new password" };

type ResetPasswordPageProps = Readonly<{
  searchParams: Promise<{ token?: string; error?: string }>;
}>;

const ResetPasswordPage = async ({ searchParams }: ResetPasswordPageProps) => {
  const { token, error } = await searchParams;
  const hasUsableToken = Boolean(token) && !error;

  return (
    <>
      <h1>Choose a new password</h1>
      {hasUsableToken && token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <p>This link has expired or was already used.</p>
      )}
      <p className={styles.links}>
        <Link href="/forgot-password">Ask for a new link</Link>
      </p>
    </>
  );
};

export default ResetPasswordPage;
