import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMembership } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { findPage } from "@/server/pages/queries";
import { listPhotos } from "@/server/photos/queries";
import { photoFileKey } from "@/server/storage/photo-files";
import { photoStorage } from "@/server/storage/storage";
import {
  deletePhotoAction,
  makePageCoverAction,
  movePhotoAction,
  savePhotoDetailsAction,
} from "./actions";
import { DeletePhoto } from "./DeletePhoto";
import { InstantForm, PhotoConfirmation, PhotoConfirmationProvider } from "./PhotoConfirmation";
import { PhotoDetailsForm } from "./PhotoDetailsForm";
import styles from "./PhotoPanel.module.css";

type PhotoPageProps = Readonly<{
  params: Promise<{ albumId: string; pageId: string; photoId: string }>;
  searchParams: Promise<{ saved?: string }>;
}>;

const loadPhoto = async (params: PhotoPageProps["params"]) => {
  const { albumId, pageId, photoId } = await params;
  const membership = await requireMembership(albumId);
  const page = await findPage(db, membership, pageId);
  const photos = page ? ((await listPhotos(db, membership, page.id)) ?? []) : [];
  const index = photos.findIndex((photo) => photo.id === photoId);
  const photo = photos[index];
  if (!page || !photo) notFound();
  return { albumId, page, photos, index, photo };
};

export const generateMetadata = async ({ params }: PhotoPageProps): Promise<Metadata> => {
  const { page, photos, index } = await loadPhoto(params);
  return { title: `Photo ${index + 1} of ${photos.length} · ${page.title}` };
};

// Previous and Next arrive here with the number of the photo they saved
const savedMessage = (saved: string | undefined, total: number) => {
  const number = Number(saved);
  return Number.isInteger(number) && number >= 1 && number <= total
    ? `Photo ${number} saved.`
    : null;
};

// The chosen photo's editor: beside the grid on wide screens, a screen of its
// own on phones (ADR 0015)
const PhotoPage = async ({ params, searchParams }: PhotoPageProps) => {
  const { albumId, page, photos, index, photo } = await loadPhoto(params);
  const { saved } = await searchParams;
  const number = index + 1;
  const total = photos.length;
  const pageHref = `/albums/${albumId}/pages/${page.id}`;
  const coverIndex = Math.max(
    0,
    photos.findIndex((candidate) => candidate.id === page.coverPhotoId),
  );
  const isCover = coverIndex === index;
  // Signed only after requireMembership in loadPhoto (ADR 0013)
  const src = await photoStorage.signDownload(photoFileKey(photo.storageKey, "medium"));
  const details = {
    altText: photo.altText ?? "",
    caption: photo.caption ?? "",
    takenOn: photo.takenOn ?? "",
  };

  return (
    <PhotoConfirmationProvider initial={savedMessage(saved, total)}>
      <section className={styles.panel} aria-labelledby="photo-heading" data-photo-panel>
        <Link className={styles.back} href={pageHref}>
          ← All photos on {page.title}
        </Link>
        <h2 id="photo-heading">
          Photo {number} of {total}
        </h2>
        {/* eslint-disable-next-line @next/next/no-img-element -- signed private links, not Next.js image optimisation (ADR 0005) */}
        <img
          className={styles.image}
          src={src}
          alt={photo.altText ?? `Photo ${number} of ${total} from ${page.title}`}
          width={photo.width}
          height={photo.height}
        />
        <PhotoConfirmation />

        <PhotoDetailsForm
          key={photo.id}
          action={savePhotoDetailsAction.bind(null, albumId, page.id, photo.id)}
          number={number}
          saved={details}
          hasPrevious={index > 0}
          hasNext={index < total - 1}
        />

        <section className={styles.onThisPage} aria-labelledby="on-this-page-heading">
          <h3 id="on-this-page-heading">On this page</h3>
          <p className={styles.hint}>Everything in this section is saved as soon as you click.</p>

          <div className={styles.group}>
            <h4>Cover</h4>
            {isCover ? (
              <p>
                {page.coverPhotoId === photo.id
                  ? "This photo is the page cover."
                  : "This photo is the page cover, as the first photo. Choose another photo to make it the cover instead."}
              </p>
            ) : (
              <>
                <InstantForm action={makePageCoverAction.bind(null, albumId, page.id, photo.id)}>
                  Make this the page cover
                </InstantForm>
                <p className={styles.hint}>
                  Photo {coverIndex + 1} is the cover now. This photo would replace it.
                </p>
              </>
            )}
          </div>

          {total > 1 && (
            <div className={styles.group}>
              <h4>
                Position: {number} of {total}
              </h4>
              <div className={styles.moves}>
                {number > 1 ? (
                  <InstantForm
                    action={movePhotoAction.bind(null, albumId, page.id, photo.id, number - 1)}
                  >
                    ← Move to {number - 1}
                  </InstantForm>
                ) : (
                  <span />
                )}
                {number < total && (
                  <InstantForm
                    action={movePhotoAction.bind(null, albumId, page.id, photo.id, number + 1)}
                  >
                    Move to {number + 1} →
                  </InstantForm>
                )}
              </div>
            </div>
          )}

          <div className={styles.end}>
            <DeletePhoto
              number={number}
              pageTitle={page.title}
              href={`${pageHref}/photos/${photo.id}/delete`}
              action={deletePhotoAction.bind(null, albumId, page.id, photo.id)}
            />
          </div>
        </section>
      </section>
    </PhotoConfirmationProvider>
  );
};

export default PhotoPage;
