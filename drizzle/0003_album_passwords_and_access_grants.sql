CREATE TABLE "access_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"album_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "access_grants_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "password_guesses" (
	"key" text PRIMARY KEY NOT NULL,
	"album_id" uuid NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL,
	"wrong_guesses" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "albums" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_album_id_albums_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."albums"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_guesses" ADD CONSTRAINT "password_guesses_album_id_albums_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."albums"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_grants_album_id_idx" ON "access_grants" USING btree ("album_id");--> statement-breakpoint
CREATE INDEX "password_guesses_album_id_idx" ON "password_guesses" USING btree ("album_id");