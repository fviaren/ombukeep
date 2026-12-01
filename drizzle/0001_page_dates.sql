ALTER TABLE "pages" ADD COLUMN "date_precision" text;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "date_year" integer;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "date_month" integer;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "date_day" integer;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "date_season" text;--> statement-breakpoint
ALTER TABLE "albums" ADD CONSTRAINT "albums_description_length" CHECK (char_length("albums"."description") <= 2000);--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_description_length" CHECK (char_length("pages"."description") <= 2000);--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_date_shape" CHECK (("pages"."date_precision" is null and "pages"."date_year" is null and "pages"."date_month" is null and "pages"."date_day" is null and "pages"."date_season" is null)
        or ("pages"."date_precision" = 'day' and "pages"."date_year" is not null and "pages"."date_month" between 1 and 12 and "pages"."date_day" between 1 and 31 and "pages"."date_season" is null)
        or ("pages"."date_precision" = 'month' and "pages"."date_year" is not null and "pages"."date_month" between 1 and 12 and "pages"."date_day" is null and "pages"."date_season" is null)
        or ("pages"."date_precision" = 'season' and "pages"."date_year" is not null and "pages"."date_season" is not null and "pages"."date_month" is null and "pages"."date_day" is null)
        or ("pages"."date_precision" = 'year' and "pages"."date_year" is not null and "pages"."date_month" is null and "pages"."date_day" is null and "pages"."date_season" is null));