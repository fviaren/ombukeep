"use client";

import { useRouter } from "next/navigation";
import type { DragEvent } from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/Button/Button";
import { maxItemsPerPage } from "@/lib/media";
import { acceptedPhotoTypes, maxConcurrentUploads, photoSizes } from "@/lib/photo";
import type { LeaveWarning } from "../(photos)/LeaveWarnings";
import { useLeaveWarning } from "../(photos)/LeaveWarnings";
import { finishPhotoUploadAction, startPhotoUploadAction } from "./actions";
import type { ProcessResult } from "./process-photo";
import styles from "./PhotoUploader.module.css";

type UploadStatus = "waiting" | "preparing" | "uploading" | "checking" | "done" | "failed";

// File names are shown only here, to the person who picked the files, and
// never sent to the server (ADR 0018)
type UploadItem = {
  id: number;
  name: string;
  status: UploadStatus;
  // Percent of the photo's three files sent, while uploading
  progress?: number;
  problem?: string;
};

// Each pick or drop gets a new id, so a repeated message is shown and
// announced again (ADR 0018)
type Notice = { id: number; text: string };

type QueuedFile = { id: number; file: File };

type PhotoUploaderProps = Readonly<{ albumId: string; pageId: string; photoCount: number }>;

const fewPlacesLeft = 20;

const statusLabels: Record<UploadStatus, string> = {
  waiting: "Waiting",
  preparing: "Preparing…",
  uploading: "Uploading…",
  checking: "Checking…",
  done: "Added",
  failed: "Not added",
};

const problems = {
  unsupported: "Only JPEG, PNG and WebP photos can be added.",
  "too-large": "This photo is over 25 MB or 60 megapixels.",
  unreadable:
    "This photo couldn't be read. If it's a HEIC photo, save it as JPEG (or share it from your phone's Photos app) and try again.",
  "page-full": "This page already has 200 photos.",
  "over-quota": "Your 1 GB of storage is full.",
  failed: "This photo couldn't be uploaded. Try again.",
} as const;

// Phones and cameras number their files in the order the photos were taken,
// so name order is the order people expect. A dropped selection comes in
// whatever order the system hands it over, so both are sorted the same way.
const byName = (a: File, b: File) =>
  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });

const isAccepted = (file: File) => (acceptedPhotoTypes as readonly string[]).includes(file.type);

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

// "a.txt", "a.txt and b.pdf", "a.txt, b.pdf, c.doc and 2 more"
const listNames = (files: readonly File[]) => {
  const shown = files.slice(0, 3).map((file) => file.name);
  const rest = files.length - shown.length;
  if (rest > 0) return `${shown.join(", ")} and ${rest} more`;
  if (shown.length === 1) return shown[0] ?? "";
  return `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
};

// XMLHttpRequest instead of fetch, because only it reports upload progress
const put = (
  url: string,
  headers: Record<string, string>,
  body: Blob,
  onProgress: (sent: number) => void,
) =>
  new Promise<boolean>((resolve) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
    request.upload.addEventListener("progress", (event) => onProgress(event.loaded));
    request.addEventListener("load", () => {
      onProgress(body.size);
      resolve(request.status >= 200 && request.status < 300);
    });
    request.addEventListener("error", () => resolve(false));
    request.addEventListener("abort", () => resolve(false));
    request.send(body);
  });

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

export const PhotoUploader = ({ albumId, pageId, photoCount }: PhotoUploaderProps) => {
  const router = useRouter();
  const inputId = useId();
  const [items, setItems] = useState<UploadItem[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const queue = useRef<QueuedFile[]>([]);
  const running = useRef(0);
  const nextId = useRef(1);
  const startTurn = useRef<Promise<unknown>>(Promise.resolve());

  const update = (id: number, change: Partial<UploadItem>) =>
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)));

  const fail = (id: number, problem: keyof typeof problems) =>
    update(id, { status: "failed", problem: problems[problem] });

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

  const upload = async ({ id, file }: QueuedFile) => {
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
        put(
          started.uploads[size].url,
          started.uploads[size].headers,
          photo.files[size],
          (bytes) => {
            sent[size] = bytes;
            const progress = Math.floor(((sent.thumb + sent.medium + sent.large) / total) * 100);
            update(id, { progress: Math.min(progress, 99) });
          },
        ),
      ),
    );
    if (!uploaded.every(Boolean)) return fail(id, "failed");

    // Sent; the server now checks the files, one photo at a time
    update(id, { status: "checking", progress: 100 });

    const finished = await finishPhotoUploadAction(albumId, pageId, started.photoId);
    if (finished.status !== "ready") return fail(id, "failed");
    update(id, { status: "done" });
  };

  // Starts queued photos until three are running; each one that ends starts
  // the next, and the photo list is refreshed once the queue is empty
  const pump = () => {
    while (running.current < maxConcurrentUploads && queue.current.length > 0) {
      const next = queue.current.shift()!;
      running.current += 1;
      void upload(next)
        .catch(() => fail(next.id, "failed"))
        .finally(() => {
          running.current -= 1;
          if (running.current === 0 && queue.current.length === 0) router.refresh();
          pump();
        });
    }
  };

  const inProgress = items.filter((item) => item.status !== "done" && item.status !== "failed");
  const added = items.filter((item) => item.status === "done").length;
  const placesLeft = Math.max(0, maxItemsPerPage - photoCount - inProgress.length);

  const addFiles = (files: readonly File[]) => {
    const photos = files.filter(isAccepted).toSorted(byName);
    const leftOut = files.filter((file) => !isAccepted(file));
    const fitting = photos.slice(0, placesLeft);
    const notFitting = photos.slice(placesLeft);
    const messages = [
      leftOut.length > 0 &&
        `${listNames(leftOut)} ${leftOut.length === 1 ? "was" : "were"} left out: only JPEG, PNG and WebP photos can be added.`,
      notFitting.length > 0 &&
        `${listNames(notFitting)} ${notFitting.length === 1 ? "wasn't" : "weren't"} added: a page holds up to ${maxItemsPerPage} photos.`,
    ].filter(Boolean);
    setNotice(messages.length > 0 ? { id: nextId.current++, text: messages.join(" ") } : null);
    if (fitting.length === 0) return;

    const queued = fitting.map((file) => ({ id: nextId.current++, file }));
    setItems((current) => [
      ...current.filter((item) => item.status !== "done"),
      ...queued.map(({ id, file }) => ({ id, name: file.name, status: "waiting" as const })),
    ]);
    queue.current.push(...queued);
    pump();
  };

  const isBusy = inProgress.length > 0;

  // Leaving the page screen would stop the uploads still running (ADR 0015).
  // Moving between this page's photos doesn't: the uploader stays mounted.
  const pageHref = `/albums/${albumId}/pages/${pageId}`;
  const unfinished = inProgress.length;
  const leaveWarning = useMemo<LeaveWarning | null>(
    () =>
      unfinished === 0
        ? null
        : {
            title: "Photos are still uploading",
            message: `${unfinished === 1 ? "1 photo hasn't" : `${unfinished} photos haven't`} finished. If you leave now, ${unfinished === 1 ? "it stops" : "they stop"} and you can add ${unfinished === 1 ? "it" : "them"} again later. Photos that finished are already saved.`,
            stay: "Stay here",
            leave: "Leave anyway",
            allows: (url) =>
              url.pathname === pageHref || url.pathname.startsWith(`${pageHref}/photos/`),
          },
    [unfinished, pageHref],
  );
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
        title: `Adding ${plural(items.filter((item) => item.status !== "failed").length, "photo", "photos")}`,
        detail: `${added} done · ${maxConcurrentUploads} at a time`,
      }
    : added > 0
      ? { title: `${plural(added, "photo", "photos")} added.`, detail: "" }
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
          {isDragging ? "Drop photos to add them" : "Drag photos here, or"}
        </p>
        {/* The button opens this input, so there's one control to reach with a
            keyboard or screen reader, and it looks like every other button */}
        <input
          id={inputId}
          hidden
          type="file"
          accept={acceptedPhotoTypes.join(",")}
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
          Choose photos
        </Button>
        <p className={styles.hint}>
          JPEG, PNG or WebP, up to 25 MB each. Location is removed before upload.
        </p>
        {placesLeft < fewPlacesLeft && (
          <p className={styles.hint}>
            {placesLeft === 0
              ? `This page is full: it holds up to ${maxItemsPerPage} photos.`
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
        aria-label="Photos being added"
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

        {items.length > 0 && (
          <ol className={styles.queue}>
            {items.map((item) => (
              <li key={item.id} className={styles.item} data-status={item.status}>
                <span className={styles.name}>{item.name}</span>
                <span className={styles.status}>
                  {item.status === "uploading"
                    ? `Uploading, ${item.progress ?? 0}%`
                    : statusLabels[item.status]}
                </span>
                {item.status !== "done" && item.status !== "failed" && (
                  <progress
                    className={styles.progress}
                    max={100}
                    value={item.progress ?? 0}
                    aria-label={`Progress of ${item.name}`}
                  />
                )}
                {item.problem && <span className={styles.problem}>{item.problem}</span>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
};
