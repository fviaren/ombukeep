CREATE TABLE "photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"page_id" uuid NOT NULL,
	"uploaded_by" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"position" integer NOT NULL,
	"storage_key" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"bytes" bigint NOT NULL,
	"alt_text" text,
	"caption" text,
	"taken_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "photos_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "photos_position_not_negative" CHECK ("photos"."position" >= 0),
	CONSTRAINT "photos_size_positive" CHECK ("photos"."width" > 0 and "photos"."height" > 0),
	CONSTRAINT "photos_bytes_not_negative" CHECK ("photos"."bytes" >= 0),
	CONSTRAINT "photos_alt_text_length" CHECK (char_length("photos"."alt_text") between 1 and 500),
	CONSTRAINT "photos_caption_length" CHECK (char_length("photos"."caption") between 1 and 300)
);
--> statement-breakpoint
ALTER TABLE "albums" ADD COLUMN "cover_page_id" uuid;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "cover_photo_id" uuid;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "photos_page_id_position_idx" ON "photos" USING btree ("page_id","position");--> statement-breakpoint
CREATE INDEX "photos_uploaded_by_idx" ON "photos" USING btree ("uploaded_by");--> statement-breakpoint
CREATE INDEX "photos_status_created_at_idx" ON "photos" USING btree ("status","created_at");--> statement-breakpoint
ALTER TABLE "albums" ADD CONSTRAINT "albums_cover_page_id_pages_id_fk" FOREIGN KEY ("cover_page_id") REFERENCES "public"."pages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_cover_photo_id_photos_id_fk" FOREIGN KEY ("cover_photo_id") REFERENCES "public"."photos"("id") ON DELETE set null ON UPDATE no action;