import type { Metadata } from "next";
import Link from "next/link";
import styles from "../form.module.css";
import { ForgotPasswordForm } from "./ForgotPasswordForm";

export const metadata: Metadata = { title: "Reset your password" };

const ForgotPasswordPage = () => (
  <>
    <h1>Reset your password</h1>
    <p>
      Enter the email you signed up with, and we&apos;ll send you a link to choose a new password.
    </p>
    <ForgotPasswordForm />
    <p className={styles.links}>
      <Link href="/sign-in">Back to sign in</Link>
    </p>
  </>
);

export default ForgotPasswordPage;
