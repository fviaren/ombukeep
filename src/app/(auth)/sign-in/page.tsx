import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import styles from "../form.module.css";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in" };

type SignInPageProps = Readonly<{ searchParams: Promise<{ reset?: string }> }>;

const SignInPage = async ({ searchParams }: SignInPageProps) => {
  if (await getSession()) redirect("/albums");
  const { reset } = await searchParams;
  const notice = reset === "done" ? "Password changed. Sign in with your new password." : undefined;

  return (
    <>
      <h1>Sign in</h1>
      <SignInForm notice={notice} />
      <p className={styles.links}>
        <Link href="/forgot-password">Forgot your password?</Link>
        <Link href="/sign-up">New here? Create an account</Link>
      </p>
    </>
  );
};

export default SignInPage;
