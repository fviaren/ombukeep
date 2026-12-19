import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Container } from "@/components/Container/Container";
import { formatPartialDate, toDateTimeAttribute } from "@/lib/partial-date";
import { itemCountLabel } from "@/lib/media";
import { scaledSize } from "@/lib/photo";
import { photoFileKey } from "@/server/storage/photo-files";
import { photoStorage } from "@/server/storage/storage";
import { readPreviewParam, resolveVisit, visitHref } from "../resolve-visit";
import { ForgetDeviceForm, LockedNotice, PreviewNotice, UnavailableNotice } from "../VisitNotices";
import styles from "../visit.module.css";
import { PageSheet } from "./PageSheet";
import sheetStyles from "./PageSheet.module.css";

export const metadata: Metadata = {
  title: "Private album",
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
  // Signed only now, after resolveVisit checked this device may see them
  const sheets = await Promise.all(
    pages.map(async (page) => ({
      page,
      items: await Promise.all(
        page.previews.map(async (item) => ({
          src: await photoStorage.signDownload(photoFileKey(item.storageKey, "thumb")),
          ...scaledSize(item, "thumb"),
          alt: item.altText ?? "",
          durationMs: item.durationMs,
        })),
      ),
    })),
  );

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
        <header className={styles.albumHeader}>
          <p className={styles.eyebrow}>
            Album · {pages.length === 1 ? "1 page" : `${pages.length} pages`}
          </p>
          <h1>{album.title}</h1>
          {album.description && <p className={styles.description}>{album.description}</p>}
          <span className={styles.flourish} aria-hidden="true" />
        </header>

        <section aria-labelledby="contents-heading">
          <h2 id="contents-heading" className="visuallyHidden">
            Pages
          </h2>
          <ol className={sheetStyles.list}>
            {sheets.map(({ page, items }, index) => (
              <PageSheet
                key={page.id}
                href={visitHref(page.code, preview, "page")}
                number={index + 1}
                title={page.title}
                date={
                  page.date
                    ? {
                        label: formatPartialDate(page.date),
                        dateTime: toDateTimeAttribute(page.date),
                      }
                    : null
                }
                countLabel={itemCountLabel(page.counts)}
                items={items}
              />
            ))}
          </ol>
        </section>

        {!preview && <ForgetDeviceForm code={code} />}
      </div>
    </Container>
  );
};

export default ShortLinkAlbum;
