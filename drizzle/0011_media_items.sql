-- Photos and videos become one list of media items (ADR 0021).
-- Renamed in place, so no row moves and every id, cover and order stays.
ALTER TABLE "photos" RENAME TO "media_items";--> statement-breakpoint
ALTER TABLE "media_items" RENAME CONSTRAINT "photos_pkey" TO "media_items_pkey";--> statement-breakpoint
ALTER TABLE "media_items" RENAME CONSTRAINT "photos_storage_key_unique" TO "media_items_storage_key_unique";--> statement-breakpoint
ALTER TABLE "media_items" RENAME CONSTRAINT "photos_page_id_pages_id_fk" TO "media_items_page_id_pages_id_fk";--> statement-breakpoint
ALTER TABLE "media_items" RENAME CONSTRAINT "photos_uploaded_by_users_id_fk" TO "media_items_uploaded_by_users_id_fk";--> statement-breakpoint
ALTER TABLE "media_items" RENAME CONSTRAINT "photos_position_not_negative" TO "media_items_position_not_negative";--> statement-breakpoint
ALTER TABLE "media_items" RENAME CONSTRAINT "photos_size_positive" TO "media_items_size_positive";--> statement-breakpoint
ALTER TABLE "media_items" RENAME CONSTRAINT "photos_bytes_not_negative" TO "media_items_bytes_not_negative";--> statement-breakpoint
ALTER TABLE "media_items" RENAME CONSTRAINT "photos_alt_text_length" TO "media_items_alt_text_length";--> statement-breakpoint
ALTER TABLE "media_items" RENAME CONSTRAINT "photos_caption_length" TO "media_items_caption_length";--> statement-breakpoint
ALTER INDEX "photos_page_id_position_idx" RENAME TO "media_items_page_id_position_idx";--> statement-breakpoint
ALTER INDEX "photos_uploaded_by_idx" RENAME TO "media_items_uploaded_by_idx";--> statement-breakpoint
ALTER INDEX "photos_status_created_at_idx" RENAME TO "media_items_status_created_at_idx";--> statement-breakpoint
ALTER TABLE "pages" RENAME CONSTRAINT "pages_cover_photo_id_photos_id_fk" TO "pages_cover_photo_id_media_items_id_fk";--> statement-breakpoint
ALTER TABLE "media_items" ADD COLUMN "kind" text DEFAULT 'photo' NOT NULL;--> statement-breakpoint
ALTER TABLE "media_items" ADD COLUMN "duration_ms" integer;--> statement-breakpoint
ALTER TABLE "media_items" ADD CONSTRAINT "media_items_duration_by_kind" CHECK (("media_items"."kind" = 'photo' and "media_items"."duration_ms" is null) or ("media_items"."kind" = 'video' and "media_items"."duration_ms" is not null and "media_items"."duration_ms" > 0));--> statement-breakpoint
-- The previous version still reads and writes "photos" while a deploy
-- switches over. This view keeps that name working, showing photos only;
-- a later migration drops it (ADR 0021, decision 10).
CREATE VIEW "photos" AS
  SELECT "id", "page_id", "uploaded_by", "status", "position", "storage_key",
    "width", "height", "bytes", "alt_text", "caption", "taken_on",
    "created_at", "updated_at"
  FROM "media_items"
  WHERE "kind" = 'photo';
