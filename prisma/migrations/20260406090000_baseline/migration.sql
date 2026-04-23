-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "SubscriptionStatusEnum" AS ENUM ('active', 'trialling', 'expired');

-- CreateEnum
CREATE TYPE "AppraisalStatusEnum" AS ENUM ('DRAFT', 'SUBMITTED', 'EDIT_REQUESTED', 'FINALIZED');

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

-- CreateEnum
CREATE TYPE "LessonStatusEnum" AS ENUM ('not_started', 'in_progress', 'completed');

-- CreateEnum
CREATE TYPE "ParticipantTypeEnum" AS ENUM ('internal', 'external');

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
    "full_name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password" VARCHAR(255) NOT NULL,
    "phone_number" VARCHAR(50),
    "profile_image" VARCHAR(500),
    "sector_id" UUID,
    "subscription_status" "SubscriptionStatusEnum" NOT NULL DEFAULT 'trialling',
    "designated_buyer_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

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
    "tenant_id" UUID NOT NULL,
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
    "profile_image" VARCHAR(500),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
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
CREATE TABLE "CarAppraisal" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "created_by_staff_id" UUID,
    "created_by_tenant_id" UUID,
    "make" VARCHAR(100) NOT NULL,
    "model" VARCHAR(100) NOT NULL,
    "year" INTEGER NOT NULL,
    "vin" VARCHAR(17),
    "engine_number" VARCHAR(100) NOT NULL,
    "color" VARCHAR(50) NOT NULL,
    "odometer" INTEGER,
    "transmission" "TransmissionEnum",
    "condition" "ConditionEnum",
    "condition_notes" TEXT,
    "service_history" "ServiceHistoryEnum",
    "keys" INTEGER DEFAULT 1,
    "known_damage" TEXT,
    "offer_price" DECIMAL(10,2),
    "internal_notes" TEXT,
    "status" "AppraisalStatusEnum" NOT NULL DEFAULT 'DRAFT',
    "pdf_url" TEXT,
    "submitted_at" TIMESTAMP(3),
    "finalized_at" TIMESTAMP(3),
    "edit_request_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CarAppraisal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppraisalPhoto" (
    "id" UUID NOT NULL,
    "car_appraisal_id" UUID NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppraisalPhoto_pkey" PRIMARY KEY ("id")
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

-- CreateTable
CREATE TABLE "CourseCategory" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Course" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "category_id" UUID,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "has_certificate" BOOLEAN NOT NULL DEFAULT false,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "image_url" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseStaffAssignment" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourseStaffAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseSection" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lesson" (
    "id" UUID NOT NULL,
    "section_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "content" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "duration_minutes" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lesson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Material" (
    "id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "mimetype" VARCHAR(100),
    "size" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Material_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffCourseEnrollment" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "progress_percentage" INTEGER NOT NULL DEFAULT 0,
    "lessons_completed" INTEGER NOT NULL DEFAULT 0,
    "is_completed" BOOLEAN NOT NULL DEFAULT false,
    "completion_date" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffCourseEnrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonProgress" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "status" "LessonStatusEnum" NOT NULL DEFAULT 'not_started',
    "last_accessed" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LessonProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Quiz" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "time_limit" VARCHAR(20),
    "passing_percentage" INTEGER NOT NULL DEFAULT 80,
    "max_attempts" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Quiz_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Question" (
    "id" UUID NOT NULL,
    "quiz_id" UUID NOT NULL,
    "question_text" TEXT NOT NULL,
    "image_url" VARCHAR(500),
    "order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionOption" (
    "id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "option_text" VARCHAR(500) NOT NULL,
    "is_correct" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "QuestionOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuizAttempt" (
    "id" UUID NOT NULL,
    "quiz_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "score" INTEGER,
    "is_passed" BOOLEAN,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "QuizAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuizAnswer" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "option_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuizAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Certificate" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pdf_url" VARCHAR(500),

    CONSTRAINT "Certificate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Folder" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "parent_id" UUID,
    "name" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Folder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FolderFile" (
    "id" UUID NOT NULL,
    "folder_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "file_original_name" VARCHAR(255) NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "mimetype" VARCHAR(100),
    "size" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FolderFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FolderPermission" (
    "id" UUID NOT NULL,
    "folder_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FolderPermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FilePermission" (
    "id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FilePermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExternalShare" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "folder_id" UUID,
    "file_id" UUID,
    "email" VARCHAR(255) NOT NULL,
    "token" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExternalShare_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocSign" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "file_original_name" VARCHAR(255) NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "signed_url" VARCHAR(500),
    "mimetype" VARCHAR(100),
    "size" INTEGER,
    "fields" TEXT,
    "status" BOOLEAN NOT NULL DEFAULT false,
    "doc_type" VARCHAR(20) NOT NULL DEFAULT 'single',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocSign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocSignAssignment" (
    "id" UUID NOT NULL,
    "docsign_id" UUID NOT NULL,
    "staff_id" UUID,
    "email" VARCHAR(255),
    "token" VARCHAR(255),
    "my_doc_url" VARCHAR(500),
    "fields" TEXT,
    "is_signed" BOOLEAN NOT NULL DEFAULT false,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocSignAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ESignTemplate" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "group_id" UUID,
    "name" VARCHAR(255) NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "fields" TEXT,
    "mimetype" VARCHAR(100),
    "size" INTEGER,
    "is_private" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ESignTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TemplateGroup" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "is_private" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TemplateGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatGroup" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChatGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatGroupMember" (
    "id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" VARCHAR(20) NOT NULL DEFAULT 'member',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatGroupMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMessage" (
    "id" UUID NOT NULL,
    "from_id" UUID NOT NULL,
    "to_id" UUID NOT NULL,
    "message" TEXT,
    "file_url" VARCHAR(500),
    "file_type" VARCHAR(100),
    "file_name" VARCHAR(255),
    "file_size" INTEGER,
    "type" VARCHAR(20) NOT NULL DEFAULT 'text',
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupMessage" (
    "id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "from_id" UUID NOT NULL,
    "message" TEXT,
    "file_url" VARCHAR(500),
    "file_type" VARCHAR(100),
    "file_name" VARCHAR(255),
    "file_size" INTEGER,
    "type" VARCHAR(20) NOT NULL DEFAULT 'text',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupMessageRead" (
    "id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "read_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupMessageRead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Meeting" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "meeting_link" VARCHAR(500) NOT NULL,
    "room_name" VARCHAR(255) NOT NULL,
    "date" DATE NOT NULL,
    "start_time" TIMESTAMP(3) NOT NULL,
    "end_time" TIMESTAMP(3) NOT NULL,
    "timezone" VARCHAR(100) NOT NULL DEFAULT 'UTC',
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Meeting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeetingParticipant" (
    "id" UUID NOT NULL,
    "meeting_id" UUID NOT NULL,
    "user_id" UUID,
    "email" VARCHAR(255) NOT NULL,
    "type" "ParticipantTypeEnum" NOT NULL DEFAULT 'internal',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MeetingParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminNotification" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "message" TEXT NOT NULL,
    "notification_time" TIMESTAMP(3),
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminNotification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserNotification" (
    "id" UUID NOT NULL,
    "notification_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserNotification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plan" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "staff_limit" INTEGER NOT NULL DEFAULT 25,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordReset" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "otp" VARCHAR(10) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordReset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Sector_name_idx" ON "Sector"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_email_key" ON "Tenant"("email");

-- CreateIndex
CREATE INDEX "Tenant_sector_id_idx" ON "Tenant"("sector_id");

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
CREATE INDEX "Buyer_tenant_id_idx" ON "Buyer"("tenant_id");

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
CREATE INDEX "CarAppraisal_tenant_id_idx" ON "CarAppraisal"("tenant_id");

-- CreateIndex
CREATE INDEX "CarAppraisal_created_by_staff_id_idx" ON "CarAppraisal"("created_by_staff_id");

-- CreateIndex
CREATE INDEX "CarAppraisal_created_by_tenant_id_idx" ON "CarAppraisal"("created_by_tenant_id");

-- CreateIndex
CREATE INDEX "CarAppraisal_status_idx" ON "CarAppraisal"("status");

-- CreateIndex
CREATE INDEX "AppraisalPhoto_car_appraisal_id_idx" ON "AppraisalPhoto"("car_appraisal_id");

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
CREATE INDEX "CourseCategory_tenant_id_idx" ON "CourseCategory"("tenant_id");

-- CreateIndex
CREATE INDEX "Course_tenant_id_idx" ON "Course"("tenant_id");

-- CreateIndex
CREATE INDEX "Course_category_id_idx" ON "Course"("category_id");

-- CreateIndex
CREATE INDEX "CourseStaffAssignment_course_id_idx" ON "CourseStaffAssignment"("course_id");

-- CreateIndex
CREATE INDEX "CourseStaffAssignment_staff_id_idx" ON "CourseStaffAssignment"("staff_id");

-- CreateIndex
CREATE UNIQUE INDEX "CourseStaffAssignment_course_id_staff_id_key" ON "CourseStaffAssignment"("course_id", "staff_id");

-- CreateIndex
CREATE INDEX "CourseSection_course_id_idx" ON "CourseSection"("course_id");

-- CreateIndex
CREATE INDEX "Lesson_section_id_idx" ON "Lesson"("section_id");

-- CreateIndex
CREATE INDEX "Lesson_course_id_idx" ON "Lesson"("course_id");

-- CreateIndex
CREATE INDEX "Material_lesson_id_idx" ON "Material"("lesson_id");

-- CreateIndex
CREATE INDEX "StaffCourseEnrollment_staff_id_idx" ON "StaffCourseEnrollment"("staff_id");

-- CreateIndex
CREATE INDEX "StaffCourseEnrollment_course_id_idx" ON "StaffCourseEnrollment"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "StaffCourseEnrollment_staff_id_course_id_key" ON "StaffCourseEnrollment"("staff_id", "course_id");

-- CreateIndex
CREATE INDEX "LessonProgress_staff_id_idx" ON "LessonProgress"("staff_id");

-- CreateIndex
CREATE INDEX "LessonProgress_lesson_id_idx" ON "LessonProgress"("lesson_id");

-- CreateIndex
CREATE INDEX "LessonProgress_course_id_idx" ON "LessonProgress"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "LessonProgress_staff_id_lesson_id_key" ON "LessonProgress"("staff_id", "lesson_id");

-- CreateIndex
CREATE INDEX "Quiz_course_id_idx" ON "Quiz"("course_id");

-- CreateIndex
CREATE INDEX "Question_quiz_id_idx" ON "Question"("quiz_id");

-- CreateIndex
CREATE INDEX "QuestionOption_question_id_idx" ON "QuestionOption"("question_id");

-- CreateIndex
CREATE INDEX "QuizAttempt_quiz_id_idx" ON "QuizAttempt"("quiz_id");

-- CreateIndex
CREATE INDEX "QuizAttempt_staff_id_idx" ON "QuizAttempt"("staff_id");

-- CreateIndex
CREATE INDEX "QuizAnswer_attempt_id_idx" ON "QuizAnswer"("attempt_id");

-- CreateIndex
CREATE INDEX "QuizAnswer_question_id_idx" ON "QuizAnswer"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "QuizAnswer_attempt_id_question_id_key" ON "QuizAnswer"("attempt_id", "question_id");

-- CreateIndex
CREATE INDEX "Certificate_staff_id_idx" ON "Certificate"("staff_id");

-- CreateIndex
CREATE INDEX "Certificate_course_id_idx" ON "Certificate"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "Certificate_staff_id_course_id_key" ON "Certificate"("staff_id", "course_id");

-- CreateIndex
CREATE INDEX "Folder_tenant_id_idx" ON "Folder"("tenant_id");

-- CreateIndex
CREATE INDEX "Folder_parent_id_idx" ON "Folder"("parent_id");

-- CreateIndex
CREATE INDEX "FolderFile_folder_id_idx" ON "FolderFile"("folder_id");

-- CreateIndex
CREATE INDEX "FolderPermission_folder_id_idx" ON "FolderPermission"("folder_id");

-- CreateIndex
CREATE INDEX "FolderPermission_staff_id_idx" ON "FolderPermission"("staff_id");

-- CreateIndex
CREATE UNIQUE INDEX "FolderPermission_folder_id_staff_id_key" ON "FolderPermission"("folder_id", "staff_id");

-- CreateIndex
CREATE INDEX "FilePermission_file_id_idx" ON "FilePermission"("file_id");

-- CreateIndex
CREATE INDEX "FilePermission_staff_id_idx" ON "FilePermission"("staff_id");

-- CreateIndex
CREATE UNIQUE INDEX "FilePermission_file_id_staff_id_key" ON "FilePermission"("file_id", "staff_id");

-- CreateIndex
CREATE UNIQUE INDEX "ExternalShare_token_key" ON "ExternalShare"("token");

-- CreateIndex
CREATE INDEX "ExternalShare_tenant_id_idx" ON "ExternalShare"("tenant_id");

-- CreateIndex
CREATE INDEX "ExternalShare_folder_id_idx" ON "ExternalShare"("folder_id");

-- CreateIndex
CREATE INDEX "ExternalShare_file_id_idx" ON "ExternalShare"("file_id");

-- CreateIndex
CREATE INDEX "ExternalShare_email_idx" ON "ExternalShare"("email");

-- CreateIndex
CREATE INDEX "ExternalShare_token_idx" ON "ExternalShare"("token");

-- CreateIndex
CREATE INDEX "DocSign_tenant_id_idx" ON "DocSign"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "DocSignAssignment_token_key" ON "DocSignAssignment"("token");

-- CreateIndex
CREATE INDEX "DocSignAssignment_docsign_id_idx" ON "DocSignAssignment"("docsign_id");

-- CreateIndex
CREATE INDEX "DocSignAssignment_staff_id_idx" ON "DocSignAssignment"("staff_id");

-- CreateIndex
CREATE INDEX "DocSignAssignment_email_idx" ON "DocSignAssignment"("email");

-- CreateIndex
CREATE INDEX "ESignTemplate_tenant_id_idx" ON "ESignTemplate"("tenant_id");

-- CreateIndex
CREATE INDEX "ESignTemplate_group_id_idx" ON "ESignTemplate"("group_id");

-- CreateIndex
CREATE INDEX "TemplateGroup_tenant_id_idx" ON "TemplateGroup"("tenant_id");

-- CreateIndex
CREATE INDEX "ChatGroup_tenant_id_idx" ON "ChatGroup"("tenant_id");

-- CreateIndex
CREATE INDEX "ChatGroup_created_by_idx" ON "ChatGroup"("created_by");

-- CreateIndex
CREATE INDEX "ChatGroupMember_group_id_idx" ON "ChatGroupMember"("group_id");

-- CreateIndex
CREATE INDEX "ChatGroupMember_user_id_idx" ON "ChatGroupMember"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "ChatGroupMember_group_id_user_id_key" ON "ChatGroupMember"("group_id", "user_id");

-- CreateIndex
CREATE INDEX "ChatMessage_from_id_idx" ON "ChatMessage"("from_id");

-- CreateIndex
CREATE INDEX "ChatMessage_to_id_idx" ON "ChatMessage"("to_id");

-- CreateIndex
CREATE INDEX "ChatMessage_created_at_idx" ON "ChatMessage"("created_at");

-- CreateIndex
CREATE INDEX "GroupMessage_group_id_idx" ON "GroupMessage"("group_id");

-- CreateIndex
CREATE INDEX "GroupMessage_from_id_idx" ON "GroupMessage"("from_id");

-- CreateIndex
CREATE INDEX "GroupMessage_created_at_idx" ON "GroupMessage"("created_at");

-- CreateIndex
CREATE INDEX "GroupMessageRead_message_id_idx" ON "GroupMessageRead"("message_id");

-- CreateIndex
CREATE INDEX "GroupMessageRead_user_id_idx" ON "GroupMessageRead"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "GroupMessageRead_message_id_user_id_key" ON "GroupMessageRead"("message_id", "user_id");

-- CreateIndex
CREATE INDEX "Meeting_tenant_id_idx" ON "Meeting"("tenant_id");

-- CreateIndex
CREATE INDEX "Meeting_created_by_idx" ON "Meeting"("created_by");

-- CreateIndex
CREATE INDEX "Meeting_date_idx" ON "Meeting"("date");

-- CreateIndex
CREATE INDEX "MeetingParticipant_meeting_id_idx" ON "MeetingParticipant"("meeting_id");

-- CreateIndex
CREATE INDEX "MeetingParticipant_user_id_idx" ON "MeetingParticipant"("user_id");

-- CreateIndex
CREATE INDEX "AdminNotification_tenant_id_idx" ON "AdminNotification"("tenant_id");

-- CreateIndex
CREATE INDEX "AdminNotification_created_by_idx" ON "AdminNotification"("created_by");

-- CreateIndex
CREATE INDEX "UserNotification_notification_id_idx" ON "UserNotification"("notification_id");

-- CreateIndex
CREATE INDEX "UserNotification_user_id_idx" ON "UserNotification"("user_id");

-- CreateIndex
CREATE INDEX "UserNotification_is_read_idx" ON "UserNotification"("is_read");

-- CreateIndex
CREATE UNIQUE INDEX "UserNotification_notification_id_user_id_key" ON "UserNotification"("notification_id", "user_id");

-- CreateIndex
CREATE INDEX "PasswordReset_email_idx" ON "PasswordReset"("email");

-- AddForeignKey
ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "Sector"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_designated_buyer_id_fkey" FOREIGN KEY ("designated_buyer_id") REFERENCES "Buyer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerInvitation" ADD CONSTRAINT "BuyerInvitation_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerInvitation" ADD CONSTRAINT "BuyerInvitation_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "Sector"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Buyer" ADD CONSTRAINT "Buyer_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "Sector"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Buyer" ADD CONSTRAINT "Buyer_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Staff" ADD CONSTRAINT "Staff_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerStaffAssignment" ADD CONSTRAINT "BuyerStaffAssignment_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerStaffAssignment" ADD CONSTRAINT "BuyerStaffAssignment_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "Buyer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarAppraisal" ADD CONSTRAINT "CarAppraisal_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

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

-- AddForeignKey
ALTER TABLE "CourseCategory" ADD CONSTRAINT "CourseCategory_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "CourseCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseStaffAssignment" ADD CONSTRAINT "CourseStaffAssignment_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseStaffAssignment" ADD CONSTRAINT "CourseStaffAssignment_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseSection" ADD CONSTRAINT "CourseSection_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lesson" ADD CONSTRAINT "Lesson_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "CourseSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Material" ADD CONSTRAINT "Material_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffCourseEnrollment" ADD CONSTRAINT "StaffCourseEnrollment_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffCourseEnrollment" ADD CONSTRAINT "StaffCourseEnrollment_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonProgress" ADD CONSTRAINT "LessonProgress_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonProgress" ADD CONSTRAINT "LessonProgress_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quiz" ADD CONSTRAINT "Quiz_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "Quiz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionOption" ADD CONSTRAINT "QuestionOption_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "Quiz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizAnswer" ADD CONSTRAINT "QuizAnswer_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "QuizAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizAnswer" ADD CONSTRAINT "QuizAnswer_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizAnswer" ADD CONSTRAINT "QuizAnswer_option_id_fkey" FOREIGN KEY ("option_id") REFERENCES "QuestionOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Folder" ADD CONSTRAINT "Folder_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Folder" ADD CONSTRAINT "Folder_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "Folder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FolderFile" ADD CONSTRAINT "FolderFile_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "Folder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FolderPermission" ADD CONSTRAINT "FolderPermission_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "Folder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FolderPermission" ADD CONSTRAINT "FolderPermission_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FilePermission" ADD CONSTRAINT "FilePermission_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "FolderFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FilePermission" ADD CONSTRAINT "FilePermission_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalShare" ADD CONSTRAINT "ExternalShare_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalShare" ADD CONSTRAINT "ExternalShare_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "Folder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalShare" ADD CONSTRAINT "ExternalShare_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "FolderFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocSign" ADD CONSTRAINT "DocSign_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocSignAssignment" ADD CONSTRAINT "DocSignAssignment_docsign_id_fkey" FOREIGN KEY ("docsign_id") REFERENCES "DocSign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocSignAssignment" ADD CONSTRAINT "DocSignAssignment_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ESignTemplate" ADD CONSTRAINT "ESignTemplate_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ESignTemplate" ADD CONSTRAINT "ESignTemplate_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "TemplateGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TemplateGroup" ADD CONSTRAINT "TemplateGroup_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatGroup" ADD CONSTRAINT "ChatGroup_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatGroupMember" ADD CONSTRAINT "ChatGroupMember_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ChatGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupMessage" ADD CONSTRAINT "GroupMessage_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ChatGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupMessageRead" ADD CONSTRAINT "GroupMessageRead_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "GroupMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Meeting" ADD CONSTRAINT "Meeting_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingParticipant" ADD CONSTRAINT "MeetingParticipant_meeting_id_fkey" FOREIGN KEY ("meeting_id") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminNotification" ADD CONSTRAINT "AdminNotification_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserNotification" ADD CONSTRAINT "UserNotification_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "AdminNotification"("id") ON DELETE CASCADE ON UPDATE CASCADE;

