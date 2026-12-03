import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Container } from "@/components/Container/Container";
import { shortLinkCopy } from "@/content/short-links";
import { shortCodeSchema, shortLinkPath } from "@/lib/short-code";
import { getSession } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { toOwnerIdFromVerifiedSession } from "@/server/owner";
import { resolveShortLink } from "@/server/short-links/queries";
import styles from "./page.module.css";

// The same title for every code, so a browser tab or history entry doesn't
// reveal anything either
export const metadata: Metadata = {
  title: "Scrapbook page",
  robots: { index: false, follow: false },
};

type ShortLinkPageProps = Readonly<{ params: Promise<{ code: string }> }>;

// Where a printed QR code leads (ADR 0001)
const ShortLinkPage = async ({ params }: ShortLinkPageProps) => {
  const code = shortCodeSchema.safeParse((await params).code);
  if (!code.success) notFound();

  const session = await getSession();
  const viewer = session ? toOwnerIdFromVerifiedSession(session.user.id) : null;
  const result = await resolveShortLink(db, code.data, viewer);

  switch (result.status) {
    case "unknown":
      notFound();
    case "owner":
      // A temporary redirect: browsers don't cache it, so the code keeps
      // following the page
      redirect(`/albums/${result.albumId}/pages/${result.pageId}`);
    case "unavailable":
      return (
        <Container>
          <section className={styles.notice} aria-labelledby="notice-heading">
            <h1 id="notice-heading">{shortLinkCopy.unavailable.heading}</h1>
            <p>{shortLinkCopy.unavailable.body}</p>
          </section>
        </Container>
      );
    case "private":
      return (
        <Container>
          <section className={styles.notice} aria-labelledby="notice-heading">
            <h1 id="notice-heading">{shortLinkCopy.private.heading}</h1>
            <p>{shortLinkCopy.private.body}</p>
            <p>
              {shortLinkCopy.private.owner}{" "}
              <Link href={`/sign-in?next=${encodeURIComponent(shortLinkPath(code.data))}`}>
                {shortLinkCopy.private.signIn}
              </Link>
            </p>
          </section>
        </Container>
      );
  }
};

export default ShortLinkPage;
