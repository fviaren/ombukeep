import { Button } from "@/components/Button/Button";
import type { UploadProblem } from "@/content/uploads";
import { uploadsCopy } from "@/content/uploads";
import type { MediaKind } from "@/lib/media";
import styles from "./MediaUploader.module.css";

export type UploadStatus =
  | "waiting"
  | "preparing"
  | "converting"
  | "uploading"
  | "checking"
  | "done"
  | "failed"
  | "cancelled";

// File names are shown only here, to the person who picked the files, and
// never sent to the server (ADR 0018)
export type UploadItem = {
  id: number;
  kind: MediaKind;
  name: string;
  status: UploadStatus;
  // Percent of the current step, while converting or uploading
  progress?: number;
  problem?: UploadProblem;
};

type UploadListProps = Readonly<{
  items: readonly UploadItem[];
  onCancel: (id: number) => void;
  onRetry: (id: number) => void;
}>;

const statusLabels: Record<UploadStatus, string> = {
  waiting: "Waiting",
  preparing: "Preparing…",
  converting: "Converting…",
  uploading: "Uploading…",
  checking: "Checking…",
  done: "Added",
  failed: "Not added",
  cancelled: "Cancelled",
};

export const isInProgress = ({ status }: UploadItem) =>
  status !== "done" && status !== "failed" && status !== "cancelled";

const statusText = ({ status, progress }: UploadItem) =>
  (status === "converting" || status === "uploading") && progress !== undefined
    ? `${statusLabels[status]} ${progress}%`
    : statusLabels[status];

// The rest would only fail the same way again
const canRetry = ({ status, problem }: UploadItem) =>
  status === "cancelled" || (status === "failed" && problem === "failed");

export const UploadList = ({ items, onCancel, onRetry }: UploadListProps) => (
  <ol className={styles.queue}>
    {items.map((item) => {
      // Photos are quick, so only videos can be stopped
      const canCancel = item.kind === "video" && isInProgress(item) && item.status !== "checking";
      const action = canCancel ? "Cancel" : canRetry(item) ? "Try again" : null;
      return (
        <li key={item.id} className={styles.item} data-status={item.status}>
          <span className={styles.name}>{item.name}</span>
          <span className={styles.status}>{statusText(item)}</span>
          {isInProgress(item) && (
            <progress
              className={styles.progress}
              max={100}
              value={item.progress ?? 0}
              aria-label={`Progress of ${item.name}`}
            />
          )}
          {item.problem && (
            <span className={styles.problem}>{uploadsCopy.problems[item.problem]}</span>
          )}
          {/* One button for both, so it keeps the focus when its job changes */}
          {action && (
            <Button
              variant="secondary"
              size="small"
              onClick={() => (canCancel ? onCancel(item.id) : onRetry(item.id))}
            >
              {action}
              <span className="visuallyHidden"> {item.name}</span>
            </Button>
          )}
        </li>
      );
    })}
  </ol>
);
