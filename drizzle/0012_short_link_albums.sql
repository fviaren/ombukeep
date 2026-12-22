ALTER TABLE "short_links" ADD COLUMN "album_id" uuid;--> statement-breakpoint
-- Existing codes take the album of their page (ADR 0024). Pages deleted
-- before this can't be traced back, so their codes stay without one.
UPDATE "short_links" SET "album_id" = "pages"."album_id"
FROM "pages"
WHERE "pages"."id" = "short_links"."page_id";
