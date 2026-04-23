-- CreateEnum
CREATE TYPE "UserRoleEnum" AS ENUM ('Admin', 'Buyer', 'Staff');

-- CreateEnum
CREATE TYPE "SubscriptionStatusEnum" AS ENUM ('active', 'trialling', 'expired');

-- CreateEnum
CREATE TYPE "AppraisalStatusEnum" AS ENUM ('pending', 'reviewed', 'completed');

-- CreateTable
CREATE TABLE "Sector" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "base_price" DECIMAL(10,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Sector_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tenant" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "sector_id" UUID NOT NULL,
    "subscription_status" "SubscriptionStatusEnum" NOT NULL DEFAULT 'trialling',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "full_name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "role" "UserRoleEnum" NOT NULL DEFAULT 'Staff',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarAppraisal" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "assigned_buyer_id" UUID,
    "make" VARCHAR(100) NOT NULL,
    "model" VARCHAR(100) NOT NULL,
    "year" INTEGER NOT NULL,
    "vin" VARCHAR(17) NOT NULL,
    "engine_number" VARCHAR(100) NOT NULL,
    "color" VARCHAR(50) NOT NULL,
    "valuation_price" DECIMAL(10,2),
    "status" "AppraisalStatusEnum" NOT NULL DEFAULT 'pending',
    "pdf_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CarAppraisal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppraisalPhoto" (
    "id" UUID NOT NULL,
    "appraisal_id" UUID NOT NULL,
    "image_url" VARCHAR(2048) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppraisalPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Sector_name_idx" ON "Sector"("name");

-- CreateIndex
CREATE INDEX "Tenant_sector_id_idx" ON "Tenant"("sector_id");

-- CreateIndex
CREATE INDEX "User_tenant_id_idx" ON "User"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "User_tenant_id_email_key" ON "User"("tenant_id", "email");

-- CreateIndex
CREATE INDEX "CarAppraisal_tenant_id_idx" ON "CarAppraisal"("tenant_id");

-- CreateIndex
CREATE INDEX "CarAppraisal_created_by_idx" ON "CarAppraisal"("created_by");

-- CreateIndex
CREATE INDEX "CarAppraisal_assigned_buyer_id_idx" ON "CarAppraisal"("assigned_buyer_id");

-- CreateIndex
CREATE INDEX "CarAppraisal_status_idx" ON "CarAppraisal"("status");

-- CreateIndex
CREATE INDEX "AppraisalPhoto_appraisal_id_idx" ON "AppraisalPhoto"("appraisal_id");

-- AddForeignKey
ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "Sector"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarAppraisal" ADD CONSTRAINT "CarAppraisal_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarAppraisal" ADD CONSTRAINT "CarAppraisal_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarAppraisal" ADD CONSTRAINT "CarAppraisal_assigned_buyer_id_fkey" FOREIGN KEY ("assigned_buyer_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppraisalPhoto" ADD CONSTRAINT "AppraisalPhoto_appraisal_id_fkey" FOREIGN KEY ("appraisal_id") REFERENCES "CarAppraisal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
