import type { Metadata } from "next";
import Link from "next/link";
import styles from "../form.module.css";

export const metadata: Metadata = { title: "Check your inbox" };

const CheckEmailPage = () => (
  <>
    <h1>Check your inbox</h1>
    <p>
      We&apos;ve sent you a link to confirm your email address. It works for one hour. Open it on
      this device to sign in.
    </p>
    {/* Shown to everyone, so the page never reveals whether an account exists */}
    <p>Already have an account with this email? We&apos;ve sent you a link to sign in instead.</p>
    {process.env.NODE_ENV === "development" && (
      <p>Running locally? The link is printed in the terminal where the app runs.</p>
    )}
    <p className={styles.links}>
      <Link href="/sign-in">Back to sign in</Link>
    </p>
  </>
);

export default CheckEmailPage;
