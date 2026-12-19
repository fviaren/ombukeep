"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import type { MoveDirection } from "@/server/pages/queries";
import { movePageAction } from "../actions";
import styles from "./page.module.css";

type PageListItem = {
  id: string;
  title: string;
  description: string | null;
  photoCount: number;
  date: { label: string; dateTime: string } | null;
  // Who may see a page limited to audiences; null when it's for everyone
  seenBy: string | null;
};

type PageListProps = Readonly<{ albumId: string; pages: readonly PageListItem[] }>;

export const PageList = ({ albumId, pages }: PageListProps) => {
  const [announcement, setAnnouncement] = useState("");

  return (
    <>
      <ol className={styles.list}>
        {pages.map((page, index) => (
          <li className={styles.item} key={page.id}>
            <div className={styles.itemText}>
              <h3>
                <Link className={styles.titleLink} href={`/albums/${albumId}/pages/${page.id}`}>
                  {page.title}
                </Link>
              </h3>
              {page.date && (
                <p className={styles.date}>
                  <time dateTime={page.date.dateTime}>{page.date.label}</time>
                </p>
              )}
              {page.seenBy && <p className={styles.seenBy}>{page.seenBy}</p>}
              {/* Visitors don't see a page until it has photos or words (ADR 0015) */}
              {page.photoCount === 0 && (
                <p className={styles.seenBy}>
                  {page.description
                    ? "No photos or videos yet"
                    : "No photos or videos yet · Hidden from visitors"}
                </p>
              )}
              {page.description && <p className={styles.excerpt}>{page.description}</p>}
            </div>
            <PageActions
              albumId={albumId}
              page={page}
              isFirst={index === 0}
              isLast={index === pages.length - 1}
              onAnnounce={setAnnouncement}
            />
          </li>
        ))}
      </ol>
      <p className="visuallyHidden" role="status">
        {announcement}
      </p>
    </>
  );
};

type PageActionsProps = Readonly<{
  albumId: string;
  page: PageListItem;
  isFirst: boolean;
  isLast: boolean;
  onAnnounce: (message: string) => void;
}>;

const PageActions = ({ albumId, page, isFirst, isLast, onAnnounce }: PageActionsProps) => {
  const [isPending, startTransition] = useTransition();
  const upRef = useRef<HTMLButtonElement>(null);
  const downRef = useRef<HTMLButtonElement>(null);

  const handleMove = (direction: MoveDirection) => {
    if (isPending) return;
    const isAtEdge = direction === "up" ? isFirst : isLast;
    if (isAtEdge) {
      onAnnounce(`“${page.title}” is already ${direction === "up" ? "first" : "last"}.`);
      return;
    }
    startTransition(async () => {
      const { message } = await movePageAction(albumId, page.id, page.title, direction);
      onAnnounce(message);
      // The list re-orders around the button; keep the keyboard on it
      (direction === "up" ? upRef : downRef).current?.focus();
    });
  };

  return (
    <div className={styles.itemActions}>
      {/* Goes where the title does: photos are added on the page's own
          screen, which a title alone doesn't tell */}
      {page.photoCount === 0 ? (
        <ButtonLink size="small" href={`/albums/${albumId}/pages/${page.id}`}>
          Add photos or videos<span className="visuallyHidden"> to “{page.title}”</span>
        </ButtonLink>
      ) : (
        <ButtonLink variant="secondary" size="small" href={`/albums/${albumId}/pages/${page.id}`}>
          Open page<span className="visuallyHidden"> “{page.title}”</span>
        </ButtonLink>
      )}
      <Button
        ref={upRef}
        variant="tonal"
        size="small"
        isBusy={isPending}
        aria-disabled={isFirst || undefined}
        onClick={() => handleMove("up")}
      >
        Move up<span className="visuallyHidden"> “{page.title}”</span>
      </Button>
      <Button
        ref={downRef}
        variant="tonal"
        size="small"
        isBusy={isPending}
        aria-disabled={isLast || undefined}
        onClick={() => handleMove("down")}
      >
        Move down<span className="visuallyHidden"> “{page.title}”</span>
      </Button>
      <Link className={styles.itemLink} href={`/albums/${albumId}/pages/${page.id}/edit`}>
        Edit<span className="visuallyHidden"> “{page.title}”</span>
      </Link>
      <Link className={styles.itemLink} href={`/albums/${albumId}/pages/${page.id}/delete`}>
        Delete<span className="visuallyHidden"> “{page.title}”</span>
      </Link>
    </div>
  );
};
