import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Container } from "@/components/Container/Container";
import { formatPartialDate, toDateTimeAttribute } from "@/lib/partial-date";
import { readPreviewParam, resolveVisit, visitHref } from "../resolve-visit";
import { ForgetDeviceForm, LockedNotice, PreviewNotice, UnavailableNotice } from "../VisitNotices";
import styles from "../visit.module.css";

export const metadata: Metadata = {
  title: "Scrapbook album",
  robots: { index: false, follow: false },
};

type ShortLinkAlbumProps = Readonly<{
  params: Promise<{ code: string }>;
  searchParams: Promise<{ preview?: string | string[] }>;
}>;

// The contents of the album a short link belongs to, for visitors
const ShortLinkAlbum = async ({ params, searchParams }: ShortLinkAlbumProps) => {
  const visit = await resolveVisit((await params).code, await readPreviewParam(searchParams));

  switch (visit.kind) {
    case "notFound":
      notFound();
    case "member":
      redirect(`/albums/${visit.albumId}`);
    case "unavailable":
      return (
        <Container>
          <UnavailableNotice />
        </Container>
      );
    case "locked":
      return (
        <Container>
          <LockedNotice code={visit.code} />
        </Container>
      );
    case "visitor":
      break;
  }

  const { code, preview, visitorAlbum } = visit;
  const { album, pages } = visitorAlbum;

  return (
    <Container>
      <div className={styles.visit}>
        {preview && (
          <PreviewNotice
            preview={preview}
            path={`/p/${code}/album`}
            editHref={`/albums/${album.id}`}
          />
        )}
        <header className={styles.header}>
          <h1>{album.title}</h1>
          {album.description && <p className={styles.description}>{album.description}</p>}
        </header>

        <section className={styles.contents} aria-labelledby="contents-heading">
          <h2 id="contents-heading">Pages</h2>
          <ol className={styles.pageList}>
            {pages.map((page) => (
              <li key={page.id}>
                <Link href={visitHref(page.code, preview, "page")}>{page.title}</Link>
                {page.date && (
                  <time className={styles.date} dateTime={toDateTimeAttribute(page.date)}>
                    {formatPartialDate(page.date)}
                  </time>
                )}
              </li>
            ))}
          </ol>
        </section>

        {!preview && <ForgetDeviceForm code={code} />}
      </div>
    </Container>
  );
};

export default ShortLinkAlbum;
