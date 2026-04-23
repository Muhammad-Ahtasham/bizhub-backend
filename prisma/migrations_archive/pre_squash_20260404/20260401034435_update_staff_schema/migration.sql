/*
  Warnings:

  - You are about to drop the column `appraisal_id` on the `AppraisalPhoto` table. All the data in the column will be lost.
  - You are about to drop the column `created_at` on the `AppraisalPhoto` table. All the data in the column will be lost.
  - You are about to drop the column `image_url` on the `AppraisalPhoto` table. All the data in the column will be lost.
  - You are about to drop the column `updated_at` on the `AppraisalPhoto` table. All the data in the column will be lost.
  - You are about to drop the column `assigned_buyer_id` on the `CarAppraisal` table. All the data in the column will be lost.
  - You are about to drop the column `created_by` on the `CarAppraisal` table. All the data in the column will be lost.
  - You are about to drop the `User` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[email]` on the table `Tenant` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `car_appraisal_id` to the `AppraisalPhoto` table without a default value. This is not possible if the table is not empty.
  - Added the required column `url` to the `AppraisalPhoto` table without a default value. This is not possible if the table is not empty.
  - Added the required column `email` to the `Tenant` table without a default value. This is not possible if the table is not empty.
  - Added the required column `full_name` to the `Tenant` table without a default value. This is not possible if the table is not empty.
  - Added the required column `password` to the `Tenant` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "OfferStatusEnum" AS ENUM ('pending', 'accepted', 'declined');

-- CreateEnum
CREATE TYPE "InvitationStatusEnum" AS ENUM ('PENDING', 'ACCEPTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "TransmissionEnum" AS ENUM ('AUTOMATIC', 'MANUAL', 'CVT');

-- CreateEnum
CREATE TYPE "ConditionEnum" AS ENUM ('EXCELLENT', 'GOOD', 'FAIR', 'POOR');

-- CreateEnum
CREATE TYPE "ServiceHistoryEnum" AS ENUM ('FULL', 'PARTIAL', 'NONE');

-- CreateEnum
CREATE TYPE "FeatureEnum" AS ENUM ('TASK_MANAGEMENT', 'MEETING_CALENDAR', 'CHAT', 'TRAINING', 'DOCUMENT_CENTRE', 'E_SIGN', 'HR_MODULE', 'INVOICING', 'XERO', 'SHIFT_CHECK_IN', 'ANNUAL_LEAVE', 'APPRAISAL_DASHBOARD');

-- AlterEnum
ALTER TYPE "AppraisalStatusEnum" ADD VALUE 'distributed';

-- DropForeignKey
ALTER TABLE "AppraisalPhoto" DROP CONSTRAINT "AppraisalPhoto_appraisal_id_fkey";

-- DropForeignKey
ALTER TABLE "CarAppraisal" DROP CONSTRAINT "CarAppraisal_assigned_buyer_id_fkey";

-- DropForeignKey
ALTER TABLE "CarAppraisal" DROP CONSTRAINT "CarAppraisal_created_by_fkey";

-- DropForeignKey
ALTER TABLE "Tenant" DROP CONSTRAINT "Tenant_sector_id_fkey";

-- DropForeignKey
ALTER TABLE "User" DROP CONSTRAINT "User_tenant_id_fkey";

-- DropIndex
DROP INDEX "AppraisalPhoto_appraisal_id_idx";

-- DropIndex
DROP INDEX "CarAppraisal_assigned_buyer_id_idx";

-- DropIndex
DROP INDEX "CarAppraisal_created_by_idx";

-- AlterTable
ALTER TABLE "AppraisalPhoto" DROP COLUMN "appraisal_id",
DROP COLUMN "created_at",
DROP COLUMN "image_url",
DROP COLUMN "updated_at",
ADD COLUMN     "car_appraisal_id" UUID NOT NULL,
ADD COLUMN     "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "url" VARCHAR(500) NOT NULL;

-- AlterTable
ALTER TABLE "CarAppraisal" DROP COLUMN "assigned_buyer_id",
DROP COLUMN "created_by",
ADD COLUMN     "condition" "ConditionEnum",
ADD COLUMN     "created_by_staff_id" UUID,
ADD COLUMN     "created_by_tenant_id" UUID,
ADD COLUMN     "internal_notes" TEXT,
ADD COLUMN     "keys" INTEGER DEFAULT 1,
ADD COLUMN     "known_damage" TEXT,
ADD COLUMN     "odometer" INTEGER,
ADD COLUMN     "service_history" "ServiceHistoryEnum",
ADD COLUMN     "transmission" "TransmissionEnum",
ALTER COLUMN "vin" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "email" VARCHAR(255) NOT NULL,
ADD COLUMN     "full_name" VARCHAR(255) NOT NULL,
ADD COLUMN     "password" VARCHAR(255) NOT NULL,
ADD COLUMN     "phone_number" VARCHAR(50),
ALTER COLUMN "sector_id" DROP NOT NULL;

-- DropTable
DROP TABLE "User";

-- DropEnum
DROP TYPE "UserRoleEnum";

-- CreateTable
CREATE TABLE "BuyerInvitation" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "token" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "tenant_id" UUID NOT NULL,
    "sector_id" UUID NOT NULL,
    "status" "InvitationStatusEnum" NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BuyerInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Buyer" (
    "id" UUID NOT NULL,
    "sector_id" UUID NOT NULL,
    "full_name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password" VARCHAR(255) NOT NULL,
    "phone_number" VARCHAR(50),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Buyer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Staff" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "full_name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password" VARCHAR(255) NOT NULL,
    "phone_number" VARCHAR(50),
    "accessible_features" "FeatureEnum"[] DEFAULT ARRAY[]::"FeatureEnum"[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuyerStaffAssignment" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "buyer_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BuyerStaffAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppraisalOffer" (
    "id" UUID NOT NULL,
    "car_appraisal_id" UUID NOT NULL,
    "buyer_id" UUID,
    "tenant_id" UUID,
    "staff_id" UUID,
    "price_offered" DECIMAL(10,2) NOT NULL,
    "status" "OfferStatusEnum" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppraisalOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfferRevision" (
    "id" UUID NOT NULL,
    "offer_id" UUID NOT NULL,
    "price_offered" DECIMAL(10,2) NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfferRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarPurchase" (
    "id" UUID NOT NULL,
    "car_appraisal_id" UUID NOT NULL,
    "offer_id" UUID NOT NULL,
    "buyer_id" UUID,
    "tenant_id" UUID,
    "full_name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone_number" VARCHAR(50),
    "delivery_address" TEXT,
    "notes" TEXT,
    "final_price" DECIMAL(10,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CarPurchase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "buyer_id" UUID,
    "staff_id" UUID,
    "title" VARCHAR(255) NOT NULL,
    "body" TEXT NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BuyerInvitation_token_key" ON "BuyerInvitation"("token");

-- CreateIndex
CREATE INDEX "BuyerInvitation_token_idx" ON "BuyerInvitation"("token");

-- CreateIndex
CREATE INDEX "BuyerInvitation_email_idx" ON "BuyerInvitation"("email");

-- CreateIndex
CREATE UNIQUE INDEX "BuyerInvitation_email_sector_id_key" ON "BuyerInvitation"("email", "sector_id");

-- CreateIndex
CREATE UNIQUE INDEX "Buyer_email_key" ON "Buyer"("email");

-- CreateIndex
CREATE INDEX "Buyer_sector_id_idx" ON "Buyer"("sector_id");

-- CreateIndex
CREATE UNIQUE INDEX "Staff_email_key" ON "Staff"("email");

-- CreateIndex
CREATE INDEX "Staff_tenant_id_idx" ON "Staff"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "Staff_tenant_id_email_key" ON "Staff"("tenant_id", "email");

-- CreateIndex
CREATE INDEX "BuyerStaffAssignment_staff_id_idx" ON "BuyerStaffAssignment"("staff_id");

-- CreateIndex
CREATE INDEX "BuyerStaffAssignment_buyer_id_idx" ON "BuyerStaffAssignment"("buyer_id");

-- CreateIndex
CREATE UNIQUE INDEX "BuyerStaffAssignment_staff_id_buyer_id_key" ON "BuyerStaffAssignment"("staff_id", "buyer_id");

-- CreateIndex
CREATE INDEX "AppraisalOffer_car_appraisal_id_idx" ON "AppraisalOffer"("car_appraisal_id");

-- CreateIndex
CREATE INDEX "AppraisalOffer_buyer_id_idx" ON "AppraisalOffer"("buyer_id");

-- CreateIndex
CREATE INDEX "AppraisalOffer_tenant_id_idx" ON "AppraisalOffer"("tenant_id");

-- CreateIndex
CREATE INDEX "AppraisalOffer_staff_id_idx" ON "AppraisalOffer"("staff_id");

-- CreateIndex
CREATE INDEX "AppraisalOffer_status_idx" ON "AppraisalOffer"("status");

-- CreateIndex
CREATE INDEX "OfferRevision_offer_id_idx" ON "OfferRevision"("offer_id");

-- CreateIndex
CREATE UNIQUE INDEX "CarPurchase_car_appraisal_id_key" ON "CarPurchase"("car_appraisal_id");

-- CreateIndex
CREATE UNIQUE INDEX "CarPurchase_offer_id_key" ON "CarPurchase"("offer_id");

-- CreateIndex
CREATE INDEX "CarPurchase_buyer_id_idx" ON "CarPurchase"("buyer_id");

-- CreateIndex
CREATE INDEX "CarPurchase_tenant_id_idx" ON "CarPurchase"("tenant_id");

-- CreateIndex
CREATE INDEX "Notification_tenant_id_idx" ON "Notification"("tenant_id");

-- CreateIndex
CREATE INDEX "Notification_buyer_id_idx" ON "Notification"("buyer_id");

-- CreateIndex
CREATE INDEX "Notification_staff_id_idx" ON "Notification"("staff_id");

-- CreateIndex
CREATE INDEX "Notification_is_read_idx" ON "Notification"("is_read");

-- CreateIndex
CREATE INDEX "AppraisalPhoto_car_appraisal_id_idx" ON "AppraisalPhoto"("car_appraisal_id");

-- CreateIndex
CREATE INDEX "CarAppraisal_created_by_staff_id_idx" ON "CarAppraisal"("created_by_staff_id");

-- CreateIndex
CREATE INDEX "CarAppraisal_created_by_tenant_id_idx" ON "CarAppraisal"("created_by_tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_email_key" ON "Tenant"("email");

-- AddForeignKey
ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "Sector"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerInvitation" ADD CONSTRAINT "BuyerInvitation_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerInvitation" ADD CONSTRAINT "BuyerInvitation_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "Sector"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Buyer" ADD CONSTRAINT "Buyer_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "Sector"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Staff" ADD CONSTRAINT "Staff_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerStaffAssignment" ADD CONSTRAINT "BuyerStaffAssignment_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerStaffAssignment" ADD CONSTRAINT "BuyerStaffAssignment_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "Buyer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarAppraisal" ADD CONSTRAINT "CarAppraisal_created_by_staff_id_fkey" FOREIGN KEY ("created_by_staff_id") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarAppraisal" ADD CONSTRAINT "CarAppraisal_created_by_tenant_id_fkey" FOREIGN KEY ("created_by_tenant_id") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppraisalPhoto" ADD CONSTRAINT "AppraisalPhoto_car_appraisal_id_fkey" FOREIGN KEY ("car_appraisal_id") REFERENCES "CarAppraisal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppraisalOffer" ADD CONSTRAINT "AppraisalOffer_car_appraisal_id_fkey" FOREIGN KEY ("car_appraisal_id") REFERENCES "CarAppraisal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppraisalOffer" ADD CONSTRAINT "AppraisalOffer_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "Buyer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppraisalOffer" ADD CONSTRAINT "AppraisalOffer_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppraisalOffer" ADD CONSTRAINT "AppraisalOffer_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferRevision" ADD CONSTRAINT "OfferRevision_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "AppraisalOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarPurchase" ADD CONSTRAINT "CarPurchase_car_appraisal_id_fkey" FOREIGN KEY ("car_appraisal_id") REFERENCES "CarAppraisal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarPurchase" ADD CONSTRAINT "CarPurchase_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "AppraisalOffer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarPurchase" ADD CONSTRAINT "CarPurchase_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "Buyer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarPurchase" ADD CONSTRAINT "CarPurchase_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "Buyer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
