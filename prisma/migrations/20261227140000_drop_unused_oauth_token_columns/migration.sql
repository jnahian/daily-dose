-- DropIndex
DROP INDEX "public"."oauth_tokens_access_token_hash_key";

-- DropIndex
DROP INDEX "public"."oauth_tokens_access_token_hash_idx";

-- AlterTable
ALTER TABLE "public"."oauth_tokens" DROP COLUMN "access_token_expires_at",
DROP COLUMN "access_token_hash";

