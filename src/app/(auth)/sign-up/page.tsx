import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { parseReturnPath, withReturnPath } from "@/lib/return-path";
import { getSession } from "@/server/auth/session";
import { env } from "@/server/env";
import styles from "../form.module.css";
import { SignUpForm } from "./SignUpForm";

export const metadata: Metadata = { title: "Create an account" };

type SignUpPageProps = Readonly<{ searchParams: Promise<{ next?: string }> }>;

const SignUpPage = async ({ searchParams }: SignUpPageProps) => {
  // Someone invited to an album comes back to the invitation
  const returnPath = parseReturnPath((await searchParams).next);
  const returnTo = returnPath ?? "/albums";
  if (await getSession()) redirect(returnTo);

  return (
    <>
      <h1>Create an account</h1>
      {env.SIGNUP_MODE === "closed" ? (
        <p>New accounts aren&apos;t available right now.</p>
      ) : (
        <SignUpForm returnTo={returnTo} />
      )}
      <p className={styles.links}>
        <Link href={withReturnPath("/sign-in", returnPath)}>Already have an account? Sign in</Link>
      </p>
    </>
  );
};

export default SignUpPage;
