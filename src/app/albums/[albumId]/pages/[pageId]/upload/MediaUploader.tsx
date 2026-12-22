"use client";

import { useRouter } from "next/navigation";
import type { DragEvent } from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/Button/Button";
import { uploadsCopy } from "@/content/uploads";
import type { MediaKind } from "@/lib/media";
import { maxItemsPerPage } from "@/lib/media";
import { acceptedPhotoTypes, maxConcurrentUploads, photoSizes } from "@/lib/photo";
import type { LeaveWarning } from "../(photos)/LeaveWarnings";
import { useLeaveWarning } from "../(photos)/LeaveWarnings";
import { finishPhotoUploadAction, startPhotoUploadAction } from "./actions";
import type { ProcessResult } from "./process-photo";
import { sendFile } from "./send-file";
import type { UploadItem } from "./UploadList";
import { isInProgress, UploadList } from "./UploadList";
import { uploadVideo } from "./upload-video";
import { useScreenAwake } from "./useScreenAwake";
import styles from "./MediaUploader.module.css";

// Each pick or drop gets a new id, so a repeated message is shown and
// announced again (ADR 0018)
type Notice = { id: number; text: string };

type QueuedFile = { id: number; kind: MediaKind; file: File };

type MediaUploaderProps = Readonly<{ albumId: string; pageId: string; itemCount: number }>;

const fewPlacesLeft = 20;

// Phones and cameras number their files in the order the photos were taken,
// so name order is the order people expect. A dropped selection comes in
// whatever order the system hands it over, so both are sorted the same way.
const byName = (a: File, b: File) =>
  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });

// Any video type is worth a try: the converter says when it can't read one
const kindOf = (file: File): MediaKind | null => {
  if ((acceptedPhotoTypes as readonly string[]).includes(file.type)) return "photo";
  return file.type.startsWith("video/") ? "video" : null;
};

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

// "2 photos", "1 video" or "2 photos and 1 video"
const countKinds = (items: readonly { kind: MediaKind }[]) => {
  const videos = items.filter(({ kind }) => kind === "video").length;
  const photos = items.length - videos;
  return [
    photos > 0 && plural(photos, "photo", "photos"),
    videos > 0 && plural(videos, "video", "videos"),
  ]
    .filter(Boolean)
    .join(" and ");
};

// "a.txt", "a.txt and b.pdf", "a.txt, b.pdf, c.doc and 2 more"
const listNames = (files: readonly File[]) => {
  const shown = files.slice(0, 3).map((file) => file.name);
  const rest = files.length - shown.length;
  if (rest > 0) return `${shown.join(", ")} and ${rest} more`;
  if (shown.length === 1) return shown[0] ?? "";
  return `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
};

// Each photo gets its own worker, so up to three are prepared at once.
// Browsers that can't draw in a worker (no OffscreenCanvas) prepare photos on
// the page instead: slower, but the same files.
const prepare = async (file: File): Promise<ProcessResult> => {
  if (typeof OffscreenCanvas === "undefined") {
    const { processPhoto } = await import("./process-photo");
    return processPhoto(file);
  }
  return new Promise((resolve) => {
    const worker = new Worker(new URL("./process-photo.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.addEventListener("message", (event: MessageEvent<ProcessResult>) => {
      resolve(event.data);
      worker.terminate();
    });
    worker.addEventListener("error", () => {
      resolve({ status: "unreadable" });
      worker.terminate();
    });
    worker.postMessage(file);
  });
};

// Null when nothing would be lost
const leaveWarningFor = (items: readonly UploadItem[], pageHref: string): LeaveWarning | null => {
  const unfinished = items.filter(isInProgress);
  if (unfinished.length === 0) return null;
  const isOne = unfinished.length === 1;
  return {
    title: unfinished.some(({ kind }) => kind === "video")
      ? "Videos are still being added"
      : "Photos are still uploading",
    message: `${countKinds(unfinished)} ${isOne ? "hasn't" : "haven't"} finished. If you leave now, ${isOne ? "it stops" : "they stop"} and you can add ${isOne ? "it" : "them"} again later. Anything that finished is already saved.`,
    stay: "Stay here",
    leave: "Leave anyway",
    allows: (url) => url.pathname === pageHref || url.pathname.startsWith(`${pageHref}/photos/`),
  };
};

export const MediaUploader = ({ albumId, pageId, itemCount }: MediaUploaderProps) => {
  const router = useRouter();
  const inputId = useId();
  const [items, setItems] = useState<UploadItem[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const queue = useRef<QueuedFile[]>([]);
  // Every file picked, to try one again
  const picked = useRef(new Map<number, QueuedFile>());
  const running = useRef<Record<MediaKind, number>>({ photo: 0, video: 0 });
  const cancels = useRef(new Map<number, AbortController>());
  const nextId = useRef(1);
  const startTurn = useRef<Promise<unknown>>(Promise.resolve());

  const update = (id: number, change: Partial<UploadItem>) =>
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)));

  const fail = (id: number, problem: UploadItem["problem"]) =>
    update(id, { status: "failed", problem });

  // Prepares a photo and asks the server for its place on the page. Photos
  // are prepared side by side, but each asks only after the one picked
  // before it has, so the page keeps the order they were picked in.
  const prepareAndStart = (file: File) => {
    const previous = startTurn.current;
    const result = (async () => {
      const prepared = await prepare(file);
      await previous;
      if (prepared.status !== "processed") return prepared;
      const { photo } = prepared;
      const started = await startPhotoUploadAction(albumId, pageId, {
        width: photo.width,
        height: photo.height,
        takenOn: photo.takenOn,
        bytes: {
          thumb: photo.files.thumb.size,
          medium: photo.files.medium.size,
          large: photo.files.large.size,
        },
      });
      return { status: "processed" as const, photo, started };
    })();
    // The next photo waits for this one either way, even if it fails
    startTurn.current = result.catch(() => undefined);
    return result;
  };

  const uploadPhoto = async ({ id, file }: QueuedFile) => {
    update(id, { status: "preparing" });
    const prepared = await prepareAndStart(file);
    if (prepared.status !== "processed") return fail(id, prepared.status);
    const { photo, started } = prepared;

    if (started.status === "page-full" || started.status === "over-quota") {
      return fail(id, started.status);
    }
    if (started.status !== "started") return fail(id, "failed");

    update(id, { status: "uploading", progress: 0 });
    const total = photoSizes.reduce((sum, size) => sum + photo.files[size].size, 0);
    const sent = { thumb: 0, medium: 0, large: 0 };
    const uploaded = await Promise.all(
      photoSizes.map((size) =>
        sendFile(started.uploads[size], photo.files[size], {
          onProgress: (bytes) => {
            sent[size] = bytes;
            const progress = Math.floor(((sent.thumb + sent.medium + sent.large) / total) * 100);
            update(id, { progress: Math.min(progress, 99) });
          },
        }),
      ),
    );
    if (!uploaded.every(Boolean)) return fail(id, "failed");

    // Sent; the server now checks the files, one photo at a time
    update(id, { status: "checking", progress: 100 });

    const finished = await finishPhotoUploadAction(albumId, pageId, started.photoId);
    if (finished.status !== "ready") return fail(id, "failed");
    update(id, { status: "done" });
  };

  const addVideo = async ({ id, file }: QueuedFile) => {
    const cancel = new AbortController();
    cancels.current.set(id, cancel);
    try {
      const result = await uploadVideo({
        albumId,
        pageId,
        file,
        signal: cancel.signal,
        onStep: (step) => update(id, { progress: undefined, ...step }),
      });
      if (result.status === "failed") fail(id, result.problem);
      else update(id, { status: result.status });
    } finally {
      cancels.current.delete(id);
    }
  };

  // Photos go first, three at a time, so none waits for a long conversion.
  // Videos follow one by one, because each keeps the whole device busy.
  const takeNext = () => {
    const { photo, video } = running.current;
    const nextPhoto = queue.current.findIndex(({ kind }) => kind === "photo");
    if (nextPhoto >= 0) {
      return photo < maxConcurrentUploads ? queue.current.splice(nextPhoto, 1)[0] : undefined;
    }
    return photo === 0 && video === 0 ? queue.current.shift() : undefined;
  };

  // Starts what may run now; each one that ends starts the next, and the page
  // is refreshed once nothing is left
  const pump = () => {
    for (let next = takeNext(); next; next = takeNext()) {
      const { id, kind } = next;
      running.current[kind] += 1;
      void (kind === "photo" ? uploadPhoto(next) : addVideo(next))
        .catch(() => fail(id, "failed"))
        .finally(() => {
          running.current[kind] -= 1;
          const { photo, video } = running.current;
          if (photo + video + queue.current.length === 0) router.refresh();
          pump();
        });
    }
  };

  const cancel = (id: number) => {
    const isWaiting = queue.current.some((queued) => queued.id === id);
    queue.current = queue.current.filter((queued) => queued.id !== id);
    if (isWaiting) update(id, { status: "cancelled" });
    else cancels.current.get(id)?.abort();
  };

  const retry = (id: number) => {
    const file = picked.current.get(id);
    if (!file) return;
    update(id, { status: "waiting", progress: undefined, problem: undefined });
    queue.current.push(file);
    pump();
  };

  const inProgress = items.filter(isInProgress);
  const added = items.filter((item) => item.status === "done");
  const placesLeft = Math.max(0, maxItemsPerPage - itemCount - inProgress.length);

  const addFiles = (files: readonly File[]) => {
    const accepted = files.filter((file) => kindOf(file) !== null).toSorted(byName);
    const leftOut = files.filter((file) => kindOf(file) === null);
    const fitting = accepted.slice(0, placesLeft);
    const notFitting = accepted.slice(placesLeft);
    const messages = [
      leftOut.length > 0 &&
        `${listNames(leftOut)} ${leftOut.length === 1 ? "was" : "were"} left out: only videos and JPEG, PNG or WebP photos can be added.`,
      notFitting.length > 0 &&
        `${listNames(notFitting)} ${notFitting.length === 1 ? "wasn't" : "weren't"} added: a page holds up to ${maxItemsPerPage} photos and videos.`,
    ].filter(Boolean);
    setNotice(messages.length > 0 ? { id: nextId.current++, text: messages.join(" ") } : null);
    if (fitting.length === 0) return;

    const queued = fitting.map((file): QueuedFile => ({
      id: nextId.current++,
      kind: kindOf(file) ?? "photo",
      file,
    }));
    // Nothing leaves the list while files are being added. Later, picking more
    // only clears what's already on the page: the rest can still be retried.
    const isIdle = inProgress.length === 0;
    setItems((current) => [
      ...current.filter((item) => !(isIdle && item.status === "done")),
      ...queued.map(({ id, kind, file }) => ({
        id,
        kind,
        name: file.name,
        status: "waiting" as const,
      })),
    ]);
    for (const file of queued) picked.current.set(file.id, file);
    queue.current.push(...queued);
    pump();
  };

  const isBusy = inProgress.length > 0;
  const hasVideosLeft = inProgress.some((item) => item.kind === "video");
  useScreenAwake(hasVideosLeft);

  // Leaving the page screen would stop the uploads still running (ADR 0015).
  // Moving between this page's photos doesn't: the uploader stays mounted.
  const pageHref = `/albums/${albumId}/pages/${pageId}`;
  const leaveWarning = useMemo(() => leaveWarningFor(items, pageHref), [items, pageHref]);
  useLeaveWarning(leaveWarning);

  // Highlights the drop area while files are dragged anywhere over the window
  // (ADR 0017)
  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: globalThis.DragEvent) =>
      event.dataTransfer?.types.includes("Files") ?? false;
    const enter = (event: globalThis.DragEvent) => {
      if (!hasFiles(event)) return;
      depth += 1;
      setIsDragging(true);
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (depth === 0) setIsDragging(false);
    };
    const end = () => {
      depth = 0;
      setIsDragging(false);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", end);
    window.addEventListener("dragend", end);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", end);
      window.removeEventListener("dragend", end);
    };
  }, []);

  const allowDrop = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const drop = (event: DragEvent) => {
    event.preventDefault();
    addFiles([...event.dataTransfer.files]);
  };

  const summary = isBusy
    ? {
        title: `Adding ${countKinds([...inProgress, ...added])}`,
        detail: hasVideosLeft
          ? `${added.length} done`
          : `${added.length} done · ${maxConcurrentUploads} at a time`,
      }
    : added.length > 0
      ? { title: `${countKinds(added)} added.`, detail: "" }
      : null;

  return (
    <div className={styles.uploader}>
      <div
        className={styles.dropArea}
        data-dragging={isDragging || undefined}
        onDragOver={allowDrop}
        onDrop={drop}
      >
        <p className={styles.prompt}>
          {isDragging ? "Drop photos and videos to add them" : "Drag photos and videos here, or"}
        </p>
        {/* The button opens this input, so there's one control to reach with a
            keyboard or screen reader, and it looks like every other button */}
        <input
          id={inputId}
          hidden
          type="file"
          accept={[...acceptedPhotoTypes, "video/*"].join(",")}
          multiple
          onChange={(event) => {
            addFiles([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
        <Button
          variant="primary"
          aria-disabled={placesLeft === 0 || undefined}
          onClick={() => {
            if (placesLeft > 0) document.getElementById(inputId)?.click();
          }}
        >
          Choose photos or videos
        </Button>
        <ul className={styles.hints}>
          <li>{uploadsCopy.hints.photos}</li>
          <li>{uploadsCopy.hints.videos}</li>
          <li>{uploadsCopy.hints.privacy}</li>
        </ul>
        {placesLeft < fewPlacesLeft && (
          <p className={styles.hint}>
            {placesLeft === 0
              ? `This page is full: it holds up to ${maxItemsPerPage} photos and videos.`
              : `${plural(placesLeft, "place", "places")} left on this page.`}
          </p>
        )}
      </div>

      {notice && (
        // A new key for every message, so a repeat is announced and
        // highlighted again instead of looking unchanged
        <div key={notice.id} className={styles.notice}>
          <p role="alert">{notice.text}</p>
          <Button variant="secondary" size="small" onClick={() => setNotice(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {/* One box for the whole batch, as in the design (ADR 0019). It stays
          in the page while empty, so its first update is announced. */}
      <section
        className={styles.batch}
        aria-label="Photos and videos being added"
        data-empty={items.length === 0 || undefined}
      >
        <div className={styles.batchHeader}>
          <p className={styles.summary} role="status">
            {summary && <strong>{summary.title}</strong>}
            {summary?.detail && <span> {summary.detail}</span>}
          </p>
          {/* One button for the whole list, once nothing is left to finish */}
          {!isBusy && items.length > 0 && (
            <Button variant="secondary" size="small" onClick={() => setItems([])}>
              Clear list
            </Button>
          )}
        </div>

        {hasVideosLeft && <p className={styles.hint}>{uploadsCopy.keepOpen}</p>}
        {items.length > 0 && <UploadList items={items} onCancel={cancel} onRetry={retry} />}
      </section>
    </div>
  );
};
