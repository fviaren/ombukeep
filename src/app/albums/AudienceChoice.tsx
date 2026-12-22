"use client";

import { useState } from "react";
import type { PageVisibility } from "@/lib/audience";
import styles from "./forms.module.css";

export type AudienceOption = { id: string; name: string };

type AudienceChoiceProps = Readonly<{
  audiences: readonly AudienceOption[];
  defaultSeenBy: PageVisibility;
  defaultAudienceIds: readonly string[];
  error?: string | undefined;
}>;

// Who of the album's visitors may see a page (ADR 0011). The audience boxes
// only count when the page is limited, so they're disabled otherwise.
export const AudienceChoice = ({
  audiences,
  defaultSeenBy,
  defaultAudienceIds,
  error,
}: AudienceChoiceProps) => {
  const [seenBy, setSeenBy] = useState<PageVisibility>(defaultSeenBy);
  const errorId = error ? "seen-by-error" : undefined;

  return (
    <fieldset className={styles.fieldset} aria-describedby={errorId}>
      <legend>Who can see this page</legend>
      <label className={styles.choice}>
        <input
          type="radio"
          name="seenBy"
          value="everyone"
          checked={seenBy === "everyone"}
          onChange={() => setSeenBy("everyone")}
        />
        <span>
          Everyone with a password
          <span className={styles.choiceHint}>
            The general password and every group&apos;s password open it.
          </span>
        </span>
      </label>
      <label className={styles.choice}>
        <input
          type="radio"
          name="seenBy"
          value="audiences"
          checked={seenBy === "audiences"}
          onChange={() => setSeenBy("audiences")}
        />
        <span>
          Only certain groups
          <span className={styles.choiceHint}>The general password doesn&apos;t open it.</span>
        </span>
      </label>
      {audiences.length === 0 ? (
        <p className={styles.nested}>
          No groups yet. Owners create them on the album&apos;s Sharing screen. Until one is chosen,
          the page is hidden from every visitor.
        </p>
      ) : (
        <div className={styles.nested}>
          {audiences.map((audience) => (
            <label className={styles.choice} key={audience.id}>
              <input
                type="checkbox"
                name="audienceIds"
                value={audience.id}
                defaultChecked={defaultAudienceIds.includes(audience.id)}
                disabled={seenBy !== "audiences"}
              />
              <span>{audience.name}</span>
            </label>
          ))}
        </div>
      )}
      {error && (
        <p className={styles.error} id={errorId}>
          {error}
        </p>
      )}
    </fieldset>
  );
};
