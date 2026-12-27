-- AlterTable
ALTER TABLE "public"."oauth_tokens" ALTER COLUMN "access_token_hash" DROP NOT NULL,
ALTER COLUMN "access_token_expires_at" DROP NOT NULL;

-- CreateTable
CREATE TABLE "public"."oauth_access_tokens" (
    "id" TEXT NOT NULL,
    "grant_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_access_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "oauth_access_tokens_token_hash_key" ON "public"."oauth_access_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "oauth_access_tokens_grant_id_idx" ON "public"."oauth_access_tokens"("grant_id");

-- AddForeignKey
ALTER TABLE "public"."oauth_access_tokens" ADD CONSTRAINT "oauth_access_tokens_grant_id_fkey" FOREIGN KEY ("grant_id") REFERENCES "public"."oauth_tokens"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Carry over the access tokens that are still live, so connected clients keep
-- working across the deploy instead of taking one 401 and refreshing.
INSERT INTO "public"."oauth_access_tokens" ("id", "grant_id", "token_hash", "expires_at")
SELECT gen_random_uuid()::text, "id", "access_token_hash", "access_token_expires_at"
FROM "public"."oauth_tokens"
WHERE "revoked_at" IS NULL AND "access_token_expires_at" > CURRENT_TIMESTAMP;
