ALTER TABLE "albums" DROP CONSTRAINT "albums_owner_id_users_id_fk";
--> statement-breakpoint
DROP INDEX "albums_owner_id_idx";--> statement-breakpoint
ALTER TABLE "albums" DROP COLUMN "owner_id";