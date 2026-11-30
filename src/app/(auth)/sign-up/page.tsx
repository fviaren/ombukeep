import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import { env } from "@/server/env";
import styles from "../form.module.css";
import { SignUpForm } from "./SignUpForm";

export const metadata: Metadata = { title: "Create an account" };

const SignUpPage = async () => {
  if (await getSession()) redirect("/albums");

  return (
    <>
      <h1>Create an account</h1>
      {env.SIGNUP_MODE === "closed" ? (
        <p>New accounts aren&apos;t available right now.</p>
      ) : (
        <SignUpForm />
      )}
      <p className={styles.links}>
        <Link href="/sign-in">Already have an account? Sign in</Link>
      </p>
    </>
  );
};

export default SignUpPage;
