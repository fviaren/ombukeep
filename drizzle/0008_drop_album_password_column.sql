ALTER TABLE "access_grants" ALTER COLUMN "audience_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "albums" DROP COLUMN "password_hash";