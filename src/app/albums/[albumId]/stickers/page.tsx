import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Form from "next/form";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs/Breadcrumbs";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Container } from "@/components/Container/Container";
import { QrCode } from "@/components/QrCode/QrCode";
import { sharingCopy } from "@/content/sharing";
import { shortLinkPath } from "@/lib/short-code";
import { stickerLabelFor } from "@/lib/sticker-label";
import { hasVisitorPassword } from "@/server/access/audiences";
import { findAlbum } from "@/server/albums/queries";
import { requireMembership } from "@/server/auth/session";
import { isOwner } from "@/server/members/membership";
import { db } from "@/server/db/client";
import { listPages } from "@/server/pages/queries";
import { ensureShortLinks } from "@/server/short-links/queries";
import { getSiteOrigin } from "@/server/site-origin";
import styles from "./page.module.css";
import { PrintButton } from "./PrintButton";
import type { SearchParams } from "./sheet-options";
import {
  paperMarginCm,
  paperSizes,
  parseSheetOptions,
  stickerLayouts,
  stickersPerSheet,
  toSheets,
} from "./sheet-options";

export const metadata: Metadata = { title: "Print QR stickers" };

type StickersPageProps = Readonly<{
  params: Promise<{ albumId: string }>;
  searchParams: Promise<SearchParams>;
}>;

const paperLabels = { a4: "A4 (21 × 29.7 cm)", letter: "US Letter (8.5 × 11 in)" } as const;

const sizeLabels = {
  regular: `Regular: 6 × 6.25 cm, ${stickersPerSheet("regular")} per sheet`,
  small: `Small: 3.6 × 4.2 cm, ${stickersPerSheet("small")} per sheet`,
} as const;

const StickersPage = async ({ params, searchParams }: StickersPageProps) => {
  const membership = await requireMembership((await params).albumId);
  const album = await findAlbum(db, membership);
  if (!album) notFound();
  const pages = await listPages(db, membership);

  const options = parseSheetOptions(await searchParams);
  const isChosen = (pageId: string) => options.pages === "all" || options.pages.includes(pageId);
  const chosen = pages.filter((page) => isChosen(page.id));
  const codes = await ensureShortLinks(
    db,
    membership,
    chosen.map((page) => page.id),
  );
  const origin = await getSiteOrigin();
  const stickers = chosen.flatMap((page) => {
    const code = codes.get(page.id);
    return code
      ? [{ id: page.id, label: stickerLabelFor(page), url: origin + shortLinkPath(code) }]
      : [];
  });
  const sheets = toSheets(stickers, stickersPerSheet(options.size));
  const layout = stickerLayouts[options.size];
  const paper = paperSizes[options.paper];
  // Sizes in centimetres, without units: the CSS turns them into lengths
  const sheetStyle = {
    "--paper-width": paper.widthCm,
    "--paper-height": paper.heightCm,
    "--paper-margin": paperMarginCm,
    "--columns": layout.columns,
    "--rows": layout.rows,
    "--sticker-width": layout.widthCm,
    "--sticker-height": layout.heightCm,
    "--qr-size": layout.qrCm,
  } as CSSProperties;
  const slots = Array.from({ length: stickersPerSheet(options.size) }, (_, index) => index);

  return (
    <Container>
      <div className={styles.page}>
        <div className={styles.screenOnly}>
          <Breadcrumbs
            trail={[
              { label: "Your albums", href: "/albums" },
              { label: album.title, href: `/albums/${album.id}` },
            ]}
            current="Print QR stickers"
          />
        </div>

        <header className={`${styles.header} ${styles.screenOnly}`}>
          <h1>Print QR stickers</h1>
          <p>
            Print on plain paper or full-page sticker paper, then cut along the dashed lines. Each
            code leads to its page for as long as the page exists.
          </p>
        </header>

        {/* Printing before sharing is set up would make codes nobody can open */}
        <aside className={`${styles.sharingNote} ${styles.screenOnly}`} aria-label="Sharing">
          {(await hasVisitorPassword(db, album.id)) ? (
            <p>{sharingCopy.stickers.withPassword}</p>
          ) : isOwner(membership) ? (
            <>
              <p>{sharingCopy.stickers.withoutPassword}</p>
              <div>
                <ButtonLink size="small" href={`/albums/${album.id}/sharing`}>
                  Set a password
                </ButtonLink>
              </div>
            </>
          ) : (
            <p>{sharingCopy.editor.stickersWithoutPassword}</p>
          )}
        </aside>

        {pages.length === 0 ? (
          <p className={styles.screenOnly}>
            This album has no pages yet, so there&apos;s nothing to print.
          </p>
        ) : (
          <>
            {/* Updates the preview without losing the scroll position, and
                still works as a plain form without JavaScript */}
            <Form
              className={`${styles.options} ${styles.screenOnly}`}
              action={`/albums/${album.id}/stickers`}
              scroll={false}
            >
              <input type="hidden" name="pick" value="1" />
              <fieldset className={styles.fieldset}>
                <legend>Paper</legend>
                {(["a4", "letter"] as const).map((paper) => (
                  <label className={styles.choice} key={paper}>
                    <input
                      type="radio"
                      name="paper"
                      value={paper}
                      defaultChecked={options.paper === paper}
                    />
                    {paperLabels[paper]}
                  </label>
                ))}
              </fieldset>
              <fieldset className={styles.fieldset}>
                <legend>Sticker size</legend>
                {(["regular", "small"] as const).map((size) => (
                  <label className={styles.choice} key={size}>
                    <input
                      type="radio"
                      name="size"
                      value={size}
                      defaultChecked={options.size === size}
                    />
                    {sizeLabels[size]}
                  </label>
                ))}
                <label className={styles.choice}>
                  <input
                    type="checkbox"
                    name="albumTitle"
                    value="on"
                    defaultChecked={options.withAlbumTitle}
                  />
                  Add the album title under each label
                </label>
              </fieldset>
              <fieldset className={styles.fieldset}>
                <legend>Pages</legend>
                {pages.map((page) => (
                  <label className={styles.choice} key={page.id}>
                    <input
                      type="checkbox"
                      name="page"
                      value={page.id}
                      defaultChecked={isChosen(page.id)}
                    />
                    {page.title}
                  </label>
                ))}
              </fieldset>
              <div>
                <Button type="submit" variant="secondary">
                  Update preview
                </Button>
              </div>
            </Form>

            {stickers.length === 0 ? (
              <p className={styles.screenOnly}>Choose at least one page to print.</p>
            ) : (
              <>
                <div className={`${styles.printBar} ${styles.screenOnly}`}>
                  <PrintButton />
                  <p>
                    {stickers.length} {stickers.length === 1 ? "sticker" : "stickers"} on{" "}
                    {sheets.length} {sheets.length === 1 ? "sheet" : "sheets"}. Choose the same
                    paper size and 100% scale in the print settings.
                  </p>
                </div>

                <div className={styles.sheets} style={sheetStyle} data-size={options.size}>
                  {sheets.map((sheet, index) => (
                    <section
                      className={`${styles.sheet} ${styles[options.paper]}`}
                      key={sheet[0]?.id}
                      aria-labelledby={`sheet-${index + 1}`}
                    >
                      <h2 className={styles.screenOnly} id={`sheet-${index + 1}`}>
                        Sheet {index + 1} of {sheets.length}
                      </h2>
                      <div className={styles.paper} data-paper={options.paper}>
                        {/* Empty places on the sheet, shown on screen only */}
                        <div className={styles.slots} aria-hidden="true">
                          {slots.map((slot) => (
                            <div className={styles.slot} key={slot} />
                          ))}
                        </div>
                        <ul className={styles.grid}>
                          {sheet.map((sticker) => (
                            <li className={styles.sticker} key={sticker.id}>
                              <div className={styles.qr}>
                                <QrCode
                                  value={sticker.url}
                                  label={`QR code linking to ${sticker.url}`}
                                />
                              </div>
                              <p className={styles.label}>{sticker.label}</p>
                              {options.withAlbumTitle && (
                                <p className={styles.albumTitle}>{album.title}</p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </section>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Container>
  );
};

export default StickersPage;
