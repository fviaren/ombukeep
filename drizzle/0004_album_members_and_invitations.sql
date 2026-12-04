CREATE TABLE "album_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"album_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"token_hash" text NOT NULL,
	"invited_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "album_invitations_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "album_invitations_email_lowercase" CHECK ("album_invitations"."email" = lower("album_invitations"."email"))
);
--> statement-breakpoint
CREATE TABLE "album_members" (
	"album_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "album_members_album_id_user_id_pk" PRIMARY KEY("album_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "albums" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "album_invitations" ADD CONSTRAINT "album_invitations_album_id_albums_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."albums"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "album_invitations" ADD CONSTRAINT "album_invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "album_members" ADD CONSTRAINT "album_members_album_id_albums_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."albums"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "album_members" ADD CONSTRAINT "album_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "album_invitations_album_id_idx" ON "album_invitations" USING btree ("album_id");--> statement-breakpoint
CREATE INDEX "album_invitations_invited_by_idx" ON "album_invitations" USING btree ("invited_by","created_at");--> statement-breakpoint
CREATE INDEX "album_members_user_id_idx" ON "album_members" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "albums" ADD CONSTRAINT "albums_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Every existing album's creator becomes its owner (ADR 0010)
INSERT INTO "album_members" ("album_id", "user_id", "role") SELECT "id", "owner_id", 'owner' FROM "albums";--> statement-breakpoint
UPDATE "albums" SET "created_by" = "owner_id";
