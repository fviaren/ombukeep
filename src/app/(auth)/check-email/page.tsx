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
    {process.env.NODE_ENV === "development" && (
      <p>Running locally? The link is printed in the terminal where the app runs.</p>
    )}
    <p className={styles.links}>
      <Link href="/sign-in">Back to sign in</Link>
    </p>
  </>
);

export default CheckEmailPage;
