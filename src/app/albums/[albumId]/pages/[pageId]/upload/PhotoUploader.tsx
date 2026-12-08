"use client";

import { useRouter } from "next/navigation";
import type { DragEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/Button/Button";
import {
  acceptedPhotoTypes,
  maxConcurrentUploads,
  maxPhotosPerPage,
  photoSizes,
} from "@/lib/photo";
import { finishPhotoUploadAction, startPhotoUploadAction } from "./actions";
import type { ProcessResult } from "./process-photo";
import styles from "./PhotoUploader.module.css";

type UploadStatus = "waiting" | "preparing" | "uploading" | "done" | "failed";

// File names are shown only here, to the person who picked the files, and
// never sent to the server (ADR 0018)
type UploadItem = { id: number; name: string; status: UploadStatus; problem?: string };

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

  const update = (id: number, change: Partial<UploadItem>) =>
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)));

  const fail = (id: number, problem: keyof typeof problems) =>
    update(id, { status: "failed", problem: problems[problem] });

  const upload = async ({ id, file }: QueuedFile) => {
    update(id, { status: "preparing" });
    const prepared = await prepare(file);
    if (prepared.status !== "processed") return fail(id, prepared.status);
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
    if (started.status === "page-full" || started.status === "over-quota") {
      return fail(id, started.status);
    }
    if (started.status !== "started") return fail(id, "failed");

    update(id, { status: "uploading" });
    const responses = await Promise.all(
      photoSizes.map((size) =>
        fetch(started.uploads[size].url, {
          method: "PUT",
          headers: started.uploads[size].headers,
          body: photo.files[size],
        }).catch(() => null),
      ),
    );
    if (responses.some((response) => !response?.ok)) return fail(id, "failed");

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
  const placesLeft = Math.max(0, maxPhotosPerPage - photoCount - inProgress.length);

  const addFiles = (files: readonly File[]) => {
    const photos = files.filter(isAccepted);
    const leftOut = files.filter((file) => !isAccepted(file));
    const fitting = photos.slice(0, placesLeft);
    const notFitting = photos.slice(placesLeft);
    const messages = [
      leftOut.length > 0 &&
        `${listNames(leftOut)} ${leftOut.length === 1 ? "was" : "were"} left out: only JPEG, PNG and WebP photos can be added.`,
      notFitting.length > 0 &&
        `${listNames(notFitting)} ${notFitting.length === 1 ? "wasn't" : "weren't"} added: a page holds up to ${maxPhotosPerPage} photos.`,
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

  // Leaving the page would stop the uploads still running (ADR 0015).
  // Finished photos are already saved.
  useEffect(() => {
    if (!isBusy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isBusy]);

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
    ? `Adding ${plural(inProgress.length, "photo", "photos")}…`
    : added > 0
      ? `${plural(added, "photo", "photos")} added.`
      : "";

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
        <p className={styles.hint}>JPEG, PNG or WebP, up to 25 MB each.</p>
        {placesLeft < fewPlacesLeft && (
          <p className={styles.hint}>
            {placesLeft === 0
              ? `This page is full: it holds up to ${maxPhotosPerPage} photos.`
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

      <p className={styles.summary} role="status">
        {summary}
      </p>

      {items.length > 0 && (
        <ol className={styles.queue} aria-label="Photos being added">
          {items.map((item) => (
            <li key={item.id} className={styles.item} data-status={item.status}>
              <span className={styles.name}>{item.name}</span>
              <span className={styles.status}>{statusLabels[item.status]}</span>
              {item.problem && <span className={styles.problem}>{item.problem}</span>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};
