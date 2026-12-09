import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { Container } from "@/components/Container/Container";
import { shortLinkCopy } from "@/content/short-links";
import { formatPartialDate, toDateTimeAttribute } from "@/lib/partial-date";
import { readPreviewParam, resolveVisit, visitHref } from "./resolve-visit";
import {
  ForgetDeviceForm,
  LockedNotice,
  PreviewNotice,
  previewLabel,
  UnavailableNotice,
} from "./VisitNotices";
import styles from "./visit.module.css";

// The same title for every code, so a browser tab or history entry doesn't
// reveal anything either
export const metadata: Metadata = {
  title: "Scrapbook page",
  robots: { index: false, follow: false },
};

type ShortLinkPageProps = Readonly<{
  params: Promise<{ code: string }>;
  searchParams: Promise<{ preview?: string | string[] }>;
}>;

// Where a printed QR code leads (ADR 0001)
const ShortLinkPage = async ({ params, searchParams }: ShortLinkPageProps) => {
  const visit = await resolveVisit((await params).code, await readPreviewParam(searchParams));

  switch (visit.kind) {
    case "notFound":
      notFound();
    case "member":
      // A temporary redirect, so the code keeps following the page (ADR 0009)
      redirect(`/albums/${visit.albumId}/pages/${visit.pageId}`);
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
  const index = pages.findIndex((page) => page.id === visit.pageId);
  const page = pages[index];
  const label = preview ? previewLabel(preview) : null;

  if (!page && visitorAlbum.emptyPageIds.has(visit.pageId)) {
    return (
      <Container>
        <div className={styles.visit}>
          {preview && (
            <PreviewNotice
              preview={preview}
              path={`/p/${code}`}
              editHref={`/albums/${album.id}/pages/${visit.pageId}`}
            />
          )}
          <section className={styles.hiddenPage} aria-labelledby="empty-heading">
            <h1 id="empty-heading">{shortLinkCopy.emptyPage.heading}</h1>
            <p>{shortLinkCopy.emptyPage.body}</p>
            {pages.length > 0 && (
              <p>
                <Link href={visitHref(code, preview, "album")}>
                  {shortLinkCopy.emptyPage.toAlbum}
                </Link>
              </p>
            )}
          </section>
        </div>
      </Container>
    );
  }

  // Only a preview reaches here with a page its audience can't see (ADR 0011)
  if (!page) {
    if (!preview || label === null) notFound();
    return (
      <Container>
        <div className={styles.visit}>
          <PreviewNotice
            preview={preview}
            path={`/p/${code}`}
            editHref={`/albums/${album.id}/pages/${visit.pageId}`}
          />
          <section className={styles.hiddenPage} aria-labelledby="hidden-heading">
            <h1 id="hidden-heading">Hidden page</h1>
            <p>{shortLinkCopy.preview.hiddenPage(label)}</p>
            <p>
              <Link href={visitHref(code, preview, "album")}>See the pages they can see</Link>
            </p>
          </section>
        </div>
      </Container>
    );
  }
  const previous = pages[index - 1];
  const next = pages[index + 1];

  return (
    <Container>
      <div className={styles.visit}>
        {preview && (
          <PreviewNotice
            preview={preview}
            path={`/p/${code}`}
            editHref={`/albums/${album.id}/pages/${page.id}`}
          />
        )}
        <Breadcrumbs
          trail={[{ label: album.title, href: visitHref(code, preview, "album") }]}
          current={page.title}
        />
        <article className={styles.article}>
          <header className={styles.header}>
            <h1>{page.title}</h1>
            {page.date && (
              <p className={styles.date}>
                <time dateTime={toDateTimeAttribute(page.date)}>
                  {formatPartialDate(page.date)}
                </time>
              </p>
            )}
          </header>
          {page.description && <p className={styles.description}>{page.description}</p>}
        </article>

        {(previous || next) && (
          <nav className={styles.pager} aria-label="Pages">
            {previous && (
              <Link className={styles.previous} href={visitHref(previous.code, preview, "page")}>
                <span className={styles.direction}>Previous page</span>
                {previous.title}
              </Link>
            )}
            {next && (
              <Link className={styles.next} href={visitHref(next.code, preview, "page")}>
                <span className={styles.direction}>Next page</span>
                {next.title}
              </Link>
            )}
          </nav>
        )}

        {!preview && <ForgetDeviceForm code={code} />}
      </div>
    </Container>
  );
};

export default ShortLinkPage;
