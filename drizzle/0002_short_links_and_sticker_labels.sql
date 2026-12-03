CREATE TABLE "short_links" (
	"code" text PRIMARY KEY NOT NULL,
	"page_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "short_links_page_id_unique" UNIQUE("page_id"),
	CONSTRAINT "short_links_code_shape" CHECK ("short_links"."code" ~ '^[23456789bcdfghjkmnpqrstvwxz]{8}$')
);
--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "sticker_label" text;--> statement-breakpoint
ALTER TABLE "short_links" ADD CONSTRAINT "short_links_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_sticker_label_length" CHECK (char_length("pages"."sticker_label") between 1 and 40);