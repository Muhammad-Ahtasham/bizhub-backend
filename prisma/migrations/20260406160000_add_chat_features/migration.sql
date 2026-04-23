-- CreateEnum
CREATE TYPE "GroupRequestStatusEnum" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "ChatGroup" ADD COLUMN     "created_by_role" VARCHAR(20) NOT NULL DEFAULT 'tenant',
ADD COLUMN     "is_approved" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "ChatGroupMember" ADD COLUMN     "user_role" VARCHAR(20) NOT NULL DEFAULT 'staff';

-- AlterTable
ALTER TABLE "ChatMessage" ADD COLUMN     "from_role" VARCHAR(20) NOT NULL DEFAULT 'staff',
ADD COLUMN     "tenant_id" UUID NOT NULL,
ADD COLUMN     "to_role" VARCHAR(20) NOT NULL DEFAULT 'staff';

-- AlterTable
ALTER TABLE "GroupMessage" ADD COLUMN     "from_role" VARCHAR(20) NOT NULL DEFAULT 'staff';

-- CreateTable
CREATE TABLE "GroupRequest" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "requested_by" UUID NOT NULL,
    "proposed_name" VARCHAR(255) NOT NULL,
    "purpose" TEXT,
    "requested_members" UUID[],
    "status" "GroupRequestStatusEnum" NOT NULL DEFAULT 'PENDING',
    "reviewed_by" UUID,
    "review_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GroupRequest_tenant_id_idx" ON "GroupRequest"("tenant_id");

-- CreateIndex
CREATE INDEX "GroupRequest_requested_by_idx" ON "GroupRequest"("requested_by");

-- CreateIndex
CREATE INDEX "GroupRequest_status_idx" ON "GroupRequest"("status");

-- CreateIndex
CREATE INDEX "ChatMessage_tenant_id_idx" ON "ChatMessage"("tenant_id");
