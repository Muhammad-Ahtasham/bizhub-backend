-- CreateEnum
CREATE TYPE "BizHubInvoiceStatusEnum" AS ENUM ('DRAFT', 'SUBMITTED', 'AUTHORISED', 'SENT', 'PAID', 'OVERDUE', 'VOIDED', 'DELETED');

-- AlterTable
ALTER TABLE "DocSign" ADD COLUMN     "is_deleted" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "DocSignAssignment" ADD COLUMN     "buyer_id" UUID;

-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "invoice_counter" INTEGER NOT NULL DEFAULT 1000,
ADD COLUMN     "stripe_account_id" VARCHAR(255),
ADD COLUMN     "xero_access_token" TEXT,
ADD COLUMN     "xero_refresh_token" TEXT,
ADD COLUMN     "xero_tenant_id" VARCHAR(255),
ADD COLUMN     "xero_token_expiry" TIMESTAMP(3),
ADD COLUMN     "xero_user_email" VARCHAR(255),
ADD COLUMN     "xero_user_name" VARCHAR(255);

-- CreateTable
CREATE TABLE "StaffInvitation" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "token" VARCHAR(255) NOT NULL,
    "tenant_id" UUID NOT NULL,
    "status" "InvitationStatusEnum" NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "accessible_features" "FeatureEnum"[] DEFAULT ARRAY[]::"FeatureEnum"[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankDetails" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "bank_name" VARCHAR(255) NOT NULL,
    "bank_bsb" VARCHAR(20) NOT NULL,
    "bank_account_no" VARCHAR(50) NOT NULL,
    "bank_account_name" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BankDetails_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "XeroContact" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "xero_contact_id" VARCHAR(255) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255),
    "phone" VARCHAR(50),
    "is_customer" BOOLEAN NOT NULL DEFAULT true,
    "is_supplier" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "XeroContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "XeroAccount" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "xero_account_id" VARCHAR(255) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "type" VARCHAR(50) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "XeroAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "XeroInvoice" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "xero_invoice_id" VARCHAR(255) NOT NULL,
    "invoice_number" VARCHAR(100),
    "total" DECIMAL(10,2) NOT NULL,
    "amount_due" DECIMAL(10,2) NOT NULL,
    "status" VARCHAR(50) NOT NULL,
    "contact_name" VARCHAR(255),
    "date" TIMESTAMP(3),
    "due_date" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "XeroInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "XeroTrackingCategory" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "xero_tracking_id" VARCHAR(255) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "status" VARCHAR(50) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "XeroTrackingCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "XeroTrackingOption" (
    "id" UUID NOT NULL,
    "tracking_category_id" UUID NOT NULL,
    "xero_option_id" VARCHAR(255) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "status" VARCHAR(50) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "XeroTrackingOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BizHubInvoice" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "buyer_id" UUID,
    "xero_invoice_id" VARCHAR(255),
    "xero_contact_id" VARCHAR(255),
    "fulfillment_path" VARCHAR(10) NOT NULL DEFAULT 'xero',
    "created_by_id" UUID NOT NULL,
    "created_by_role" VARCHAR(20) NOT NULL DEFAULT 'tenant',
    "invoice_number" VARCHAR(100),
    "bizhub_invoice_no" VARCHAR(50),
    "contact_name" VARCHAR(255),
    "reference" VARCHAR(255),
    "status" "BizHubInvoiceStatusEnum" NOT NULL DEFAULT 'DRAFT',
    "currency_code" VARCHAR(10) NOT NULL DEFAULT 'AUD',
    "sub_total" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "total_tax" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "amount_due" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "date" TIMESTAMP(3),
    "due_date" TIMESTAMP(3),
    "external_name" VARCHAR(255),
    "external_email" VARCHAR(255),
    "line_items" JSONB,
    "stripe_session_id" VARCHAR(255),
    "stripe_payment_url" TEXT,
    "payment_method" VARCHAR(50),
    "paid_at" TIMESTAMP(3),
    "marked_paid_by" UUID,
    "pdf_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BizHubInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StaffInvitation_token_key" ON "StaffInvitation"("token");

-- CreateIndex
CREATE INDEX "StaffInvitation_token_idx" ON "StaffInvitation"("token");

-- CreateIndex
CREATE INDEX "StaffInvitation_email_idx" ON "StaffInvitation"("email");

-- CreateIndex
CREATE UNIQUE INDEX "StaffInvitation_email_tenant_id_key" ON "StaffInvitation"("email", "tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "BankDetails_tenant_id_key" ON "BankDetails"("tenant_id");

-- CreateIndex
CREATE INDEX "BankDetails_tenant_id_idx" ON "BankDetails"("tenant_id");

-- CreateIndex
CREATE INDEX "XeroContact_tenant_id_idx" ON "XeroContact"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "XeroContact_tenant_id_xero_contact_id_key" ON "XeroContact"("tenant_id", "xero_contact_id");

-- CreateIndex
CREATE INDEX "XeroAccount_tenant_id_idx" ON "XeroAccount"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "XeroAccount_tenant_id_xero_account_id_key" ON "XeroAccount"("tenant_id", "xero_account_id");

-- CreateIndex
CREATE INDEX "XeroInvoice_tenant_id_idx" ON "XeroInvoice"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "XeroInvoice_tenant_id_xero_invoice_id_key" ON "XeroInvoice"("tenant_id", "xero_invoice_id");

-- CreateIndex
CREATE INDEX "XeroTrackingCategory_tenant_id_idx" ON "XeroTrackingCategory"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "XeroTrackingCategory_tenant_id_xero_tracking_id_key" ON "XeroTrackingCategory"("tenant_id", "xero_tracking_id");

-- CreateIndex
CREATE UNIQUE INDEX "XeroTrackingOption_tracking_category_id_xero_option_id_key" ON "XeroTrackingOption"("tracking_category_id", "xero_option_id");

-- CreateIndex
CREATE UNIQUE INDEX "BizHubInvoice_bizhub_invoice_no_key" ON "BizHubInvoice"("bizhub_invoice_no");

-- CreateIndex
CREATE INDEX "BizHubInvoice_tenant_id_idx" ON "BizHubInvoice"("tenant_id");

-- CreateIndex
CREATE INDEX "BizHubInvoice_buyer_id_idx" ON "BizHubInvoice"("buyer_id");

-- CreateIndex
CREATE INDEX "BizHubInvoice_status_idx" ON "BizHubInvoice"("status");

-- CreateIndex
CREATE INDEX "BizHubInvoice_created_by_id_idx" ON "BizHubInvoice"("created_by_id");

-- CreateIndex
CREATE INDEX "BizHubInvoice_fulfillment_path_idx" ON "BizHubInvoice"("fulfillment_path");

-- CreateIndex
CREATE INDEX "BizHubInvoice_external_email_idx" ON "BizHubInvoice"("external_email");

-- CreateIndex
CREATE UNIQUE INDEX "BizHubInvoice_tenant_id_xero_invoice_id_key" ON "BizHubInvoice"("tenant_id", "xero_invoice_id");

-- CreateIndex
CREATE INDEX "DocSignAssignment_buyer_id_idx" ON "DocSignAssignment"("buyer_id");

-- AddForeignKey
ALTER TABLE "StaffInvitation" ADD CONSTRAINT "StaffInvitation_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankDetails" ADD CONSTRAINT "BankDetails_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XeroContact" ADD CONSTRAINT "XeroContact_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XeroAccount" ADD CONSTRAINT "XeroAccount_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XeroInvoice" ADD CONSTRAINT "XeroInvoice_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XeroTrackingCategory" ADD CONSTRAINT "XeroTrackingCategory_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XeroTrackingOption" ADD CONSTRAINT "XeroTrackingOption_tracking_category_id_fkey" FOREIGN KEY ("tracking_category_id") REFERENCES "XeroTrackingCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BizHubInvoice" ADD CONSTRAINT "BizHubInvoice_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BizHubInvoice" ADD CONSTRAINT "BizHubInvoice_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "Buyer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocSignAssignment" ADD CONSTRAINT "DocSignAssignment_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "Buyer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
