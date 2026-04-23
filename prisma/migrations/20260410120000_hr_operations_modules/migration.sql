-- HR, roster, time & attendance, leave (Operations & HR modules)

CREATE TYPE "TaskStatusEnum" AS ENUM ('pending', 'completed');
CREATE TYPE "LeaveTypeEnum" AS ENUM ('ANNUAL', 'SICK', 'UNPAID');
CREATE TYPE "LeaveRequestStatusEnum" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "StaffPersonnelProfile" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "job_title" VARCHAR(255),
    "department" VARCHAR(255),
    "home_address" TEXT,
    "base_salary_annual" DECIMAL(12,2),
    "hourly_rate" DECIMAL(12,2),
    "employment_contract_file_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffPersonnelProfile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StaffPersonnelProfile_staff_id_key" ON "StaffPersonnelProfile"("staff_id");
CREATE INDEX "StaffPersonnelProfile_tenant_id_idx" ON "StaffPersonnelProfile"("tenant_id");

ALTER TABLE "StaffPersonnelProfile" ADD CONSTRAINT "StaffPersonnelProfile_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffPersonnelProfile" ADD CONSTRAINT "StaffPersonnelProfile_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffPersonnelProfile" ADD CONSTRAINT "StaffPersonnelProfile_employment_contract_file_id_fkey" FOREIGN KEY ("employment_contract_file_id") REFERENCES "FolderFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "StaffEmergencyContact" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "relationship" VARCHAR(100),
    "phone" VARCHAR(50),
    "email" VARCHAR(255),
    "address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffEmergencyContact_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StaffEmergencyContact_staff_id_idx" ON "StaffEmergencyContact"("staff_id");
CREATE INDEX "StaffEmergencyContact_tenant_id_idx" ON "StaffEmergencyContact"("tenant_id");

ALTER TABLE "StaffEmergencyContact" ADD CONSTRAINT "StaffEmergencyContact_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "StaffPerformanceReview" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "review_date" DATE NOT NULL,
    "summary" TEXT,
    "rating" INTEGER,
    "reviewer_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffPerformanceReview_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StaffPerformanceReview_staff_id_idx" ON "StaffPerformanceReview"("staff_id");
CREATE INDEX "StaffPerformanceReview_tenant_id_idx" ON "StaffPerformanceReview"("tenant_id");

ALTER TABLE "StaffPerformanceReview" ADD CONSTRAINT "StaffPerformanceReview_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "RosterPeriod" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "label" VARCHAR(255),
    "week_start" DATE NOT NULL,
    "week_end" DATE NOT NULL,
    "published_at" TIMESTAMP(3),
    "published_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RosterPeriod_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RosterPeriod_tenant_id_idx" ON "RosterPeriod"("tenant_id");
CREATE INDEX "RosterPeriod_week_start_idx" ON "RosterPeriod"("week_start");

ALTER TABLE "RosterPeriod" ADD CONSTRAINT "RosterPeriod_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "RosterShift" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "roster_period_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RosterShift_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RosterShift_tenant_id_idx" ON "RosterShift"("tenant_id");
CREATE INDEX "RosterShift_roster_period_id_idx" ON "RosterShift"("roster_period_id");
CREATE INDEX "RosterShift_staff_id_idx" ON "RosterShift"("staff_id");
CREATE INDEX "RosterShift_starts_at_idx" ON "RosterShift"("starts_at");

ALTER TABLE "RosterShift" ADD CONSTRAINT "RosterShift_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RosterShift" ADD CONSTRAINT "RosterShift_roster_period_id_fkey" FOREIGN KEY ("roster_period_id") REFERENCES "RosterPeriod"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RosterShift" ADD CONSTRAINT "RosterShift_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "OperationalTask" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "description" TEXT,
    "assigned_staff_id" UUID,
    "department_tag" VARCHAR(255),
    "due_at" TIMESTAMP(3),
    "status" "TaskStatusEnum" NOT NULL DEFAULT 'pending',
    "completed_at" TIMESTAMP(3),
    "completed_by_staff_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OperationalTask_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OperationalTask_tenant_id_idx" ON "OperationalTask"("tenant_id");
CREATE INDEX "OperationalTask_assigned_staff_id_idx" ON "OperationalTask"("assigned_staff_id");
CREATE INDEX "OperationalTask_status_idx" ON "OperationalTask"("status");

ALTER TABLE "OperationalTask" ADD CONSTRAINT "OperationalTask_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OperationalTask" ADD CONSTRAINT "OperationalTask_assigned_staff_id_fkey" FOREIGN KEY ("assigned_staff_id") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OperationalTask" ADD CONSTRAINT "OperationalTask_completed_by_staff_id_fkey" FOREIGN KEY ("completed_by_staff_id") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "TimeClockEntry" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "roster_shift_id" UUID,
    "clock_in_at" TIMESTAMP(3) NOT NULL,
    "clock_out_at" TIMESTAMP(3),
    "is_open" BOOLEAN NOT NULL DEFAULT true,
    "adjusted_clock_in_at" TIMESTAMP(3),
    "adjusted_clock_out_at" TIMESTAMP(3),
    "adjustment_note" TEXT,
    "adjusted_by_tenant_id" UUID,
    "adjusted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TimeClockEntry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TimeClockEntry_tenant_id_idx" ON "TimeClockEntry"("tenant_id");
CREATE INDEX "TimeClockEntry_staff_id_idx" ON "TimeClockEntry"("staff_id");
CREATE INDEX "TimeClockEntry_is_open_idx" ON "TimeClockEntry"("is_open");
CREATE INDEX "TimeClockEntry_clock_in_at_idx" ON "TimeClockEntry"("clock_in_at");

ALTER TABLE "TimeClockEntry" ADD CONSTRAINT "TimeClockEntry_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TimeClockEntry" ADD CONSTRAINT "TimeClockEntry_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TimeClockEntry" ADD CONSTRAINT "TimeClockEntry_roster_shift_id_fkey" FOREIGN KEY ("roster_shift_id") REFERENCES "RosterShift"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "StaffLeaveBalance" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "annual_leave_hours" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "sick_leave_hours" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffLeaveBalance_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StaffLeaveBalance_staff_id_key" ON "StaffLeaveBalance"("staff_id");
CREATE INDEX "StaffLeaveBalance_tenant_id_idx" ON "StaffLeaveBalance"("tenant_id");

ALTER TABLE "StaffLeaveBalance" ADD CONSTRAINT "StaffLeaveBalance_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffLeaveBalance" ADD CONSTRAINT "StaffLeaveBalance_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "LeaveRequest" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "leave_type" "LeaveTypeEnum" NOT NULL,
    "status" "LeaveRequestStatusEnum" NOT NULL DEFAULT 'PENDING',
    "hours_requested" DECIMAL(10,2),
    "reviewed_at" TIMESTAMP(3),
    "reviewed_by_tenant_id" UUID,
    "reject_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaveRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LeaveRequest_tenant_id_idx" ON "LeaveRequest"("tenant_id");
CREATE INDEX "LeaveRequest_staff_id_idx" ON "LeaveRequest"("staff_id");
CREATE INDEX "LeaveRequest_status_idx" ON "LeaveRequest"("status");

ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
