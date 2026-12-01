"use client";

import { useId, useState } from "react";
import type { DateFieldValues, Precision } from "@/lib/partial-date";
import { maxYear, minYear, seasons } from "@/lib/partial-date";
import fieldStyles from "@/components/TextField/TextField.module.css";
import styles from "./forms.module.css";

const precisionOptions: readonly { value: Precision | ""; label: string }[] = [
  { value: "", label: "No date" },
  { value: "day", label: "Exact day" },
  { value: "month", label: "Month" },
  { value: "season", label: "Season" },
  { value: "year", label: "Year only" },
];

const monthNames = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(
    Date.UTC(2000, index, 1),
  ),
);

const seasonLabels: Record<(typeof seasons)[number], string> = {
  summer: "Summer (Dec–Feb)",
  autumn: "Autumn (Mar–May)",
  winter: "Winter (Jun–Aug)",
  spring: "Spring (Sep–Nov)",
};

type DateFieldsProps = Readonly<{ defaultValues: DateFieldValues; error?: string | undefined }>;

// Only the fields for the chosen precision are shown, so nobody has to
// invent a day for a photo from "Summer 1987"
export const DateFields = ({ defaultValues, error }: DateFieldsProps) => {
  const id = useId();
  const [precision, setPrecision] = useState(defaultValues.datePrecision);
  const errorId = error ? `${id}-error` : undefined;

  return (
    <fieldset className={styles.fieldset} aria-describedby={errorId}>
      <legend>Date (optional)</legend>
      {error && (
        <p className={styles.error} id={errorId}>
          {error}
        </p>
      )}
      <div className={fieldStyles.field}>
        <label className={fieldStyles.label} htmlFor={`${id}-precision`}>
          How exact is it?
        </label>
        {/* Uncontrolled on purpose: when React resets the form after an
            error, the browser restores defaultValue, which matches the state */}
        <select
          className={fieldStyles.input}
          id={`${id}-precision`}
          name="datePrecision"
          defaultValue={defaultValues.datePrecision}
          onChange={(event) => setPrecision(event.target.value as Precision | "")}
        >
          {precisionOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {precision === "day" && (
        <div className={fieldStyles.field}>
          <label className={fieldStyles.label} htmlFor={`${id}-day`}>
            Day
          </label>
          <input
            className={fieldStyles.input}
            id={`${id}-day`}
            name="dateDay"
            type="date"
            min={`${minYear}-01-01`}
            max={`${maxYear}-12-31`}
            defaultValue={defaultValues.dateDay}
            aria-invalid={error ? true : undefined}
          />
        </div>
      )}

      {(precision === "month" || precision === "season" || precision === "year") && (
        <div className={styles.row}>
          {precision === "month" && (
            <div className={fieldStyles.field}>
              <label className={fieldStyles.label} htmlFor={`${id}-month`}>
                Month
              </label>
              <select
                className={fieldStyles.input}
                id={`${id}-month`}
                name="dateMonth"
                defaultValue={defaultValues.dateMonth}
              >
                <option value="">Choose a month</option>
                {monthNames.map((name, index) => (
                  <option key={name} value={String(index + 1)}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {precision === "season" && (
            <div className={fieldStyles.field}>
              <label className={fieldStyles.label} htmlFor={`${id}-season`}>
                Season
              </label>
              <select
                className={fieldStyles.input}
                id={`${id}-season`}
                name="dateSeason"
                defaultValue={defaultValues.dateSeason}
              >
                <option value="">Choose a season</option>
                {seasons.map((season) => (
                  <option key={season} value={season}>
                    {seasonLabels[season]}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className={fieldStyles.field}>
            <label className={fieldStyles.label} htmlFor={`${id}-year`}>
              Year
            </label>
            <input
              className={fieldStyles.input}
              id={`${id}-year`}
              name="dateYear"
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              defaultValue={defaultValues.dateYear}
              aria-invalid={error ? true : undefined}
            />
          </div>
        </div>
      )}
    </fieldset>
  );
};
