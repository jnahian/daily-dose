-- Retires the Zoho People sync. Drops its three tables and their enums.
-- Leaves and holidays the sync already created stay as they are: the
-- "source" and "external_id" columns and the 'ZOHO' enum values on
-- LeaveSource / HolidaySource are kept so those rows remain valid.

-- DropForeignKey
ALTER TABLE "public"."zoho_credentials" DROP CONSTRAINT "zoho_credentials_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "public"."zoho_sync_runs" DROP CONSTRAINT "zoho_sync_runs_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "public"."zoho_user_mappings" DROP CONSTRAINT "zoho_user_mappings_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "public"."zoho_user_mappings" DROP CONSTRAINT "zoho_user_mappings_user_id_fkey";

-- DropTable
DROP TABLE "public"."zoho_credentials";

-- DropTable
DROP TABLE "public"."zoho_sync_runs";

-- DropTable
DROP TABLE "public"."zoho_user_mappings";

-- DropEnum
DROP TYPE "public"."ZohoSyncStatus";

-- DropEnum
DROP TYPE "public"."ZohoSyncType";
