import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { parseShortLinkPath } from "@/lib/short-code";
import { getSession } from "@/server/auth/session";
import styles from "../form.module.css";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in" };

type SignInPageProps = Readonly<{ searchParams: Promise<{ reset?: string; next?: string }> }>;

const SignInPage = async ({ searchParams }: SignInPageProps) => {
  const { reset, next } = await searchParams;
  // Owners who scan their own sticker come back to it after signing in
  const returnTo = parseShortLinkPath(next) ?? "/albums";
  if (await getSession()) redirect(returnTo);
  const notice = reset === "done" ? "Password changed. Sign in with your new password." : undefined;

  return (
    <>
      <h1>Sign in</h1>
      <SignInForm notice={notice} returnTo={returnTo} />
      <p className={styles.links}>
        <Link href="/forgot-password">Forgot your password?</Link>
        <Link href="/sign-up">New here? Create an account</Link>
      </p>
    </>
  );
};

export default SignInPage;
