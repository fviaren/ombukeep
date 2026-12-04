CREATE TABLE "album_audiences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"album_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "album_audiences_name_shape" CHECK (("album_audiences"."kind" = 'everyone' and "album_audiences"."name" is null)
        or ("album_audiences"."kind" = 'named' and char_length("album_audiences"."name") between 1 and 40))
);
--> statement-breakpoint
CREATE TABLE "page_audiences" (
	"page_id" uuid NOT NULL,
	"audience_id" uuid NOT NULL,
	CONSTRAINT "page_audiences_page_id_audience_id_pk" PRIMARY KEY("page_id","audience_id")
);
--> statement-breakpoint
ALTER TABLE "access_grants" ADD COLUMN "audience_id" uuid;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "visibility" text DEFAULT 'everyone' NOT NULL;--> statement-breakpoint
ALTER TABLE "album_audiences" ADD CONSTRAINT "album_audiences_album_id_albums_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."albums"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_audiences" ADD CONSTRAINT "page_audiences_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_audiences" ADD CONSTRAINT "page_audiences_audience_id_album_audiences_id_fk" FOREIGN KEY ("audience_id") REFERENCES "public"."album_audiences"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "album_audiences_album_id_idx" ON "album_audiences" USING btree ("album_id");--> statement-breakpoint
CREATE UNIQUE INDEX "album_audiences_one_everyone" ON "album_audiences" USING btree ("album_id") WHERE "album_audiences"."kind" = 'everyone';--> statement-breakpoint
CREATE UNIQUE INDEX "album_audiences_name_unique" ON "album_audiences" USING btree ("album_id",lower("name"));--> statement-breakpoint
CREATE INDEX "page_audiences_audience_id_idx" ON "page_audiences" USING btree ("audience_id");--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_audience_id_album_audiences_id_fk" FOREIGN KEY ("audience_id") REFERENCES "public"."album_audiences"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Each album password becomes the album's "everyone" audience (ADR 0011)
INSERT INTO "album_audiences" ("album_id", "kind", "name", "password_hash")
SELECT "id", 'everyone', NULL, "password_hash" FROM "albums" WHERE "password_hash" IS NOT NULL;--> statement-breakpoint
-- Devices that opened an album with its password stay signed in
UPDATE "access_grants" SET "audience_id" = "album_audiences"."id"
FROM "album_audiences"
WHERE "album_audiences"."album_id" = "access_grants"."album_id" AND "album_audiences"."kind" = 'everyone';--> statement-breakpoint
-- Grants of albums whose password was removed could no longer be used
DELETE FROM "access_grants" WHERE "audience_id" IS NULL;
