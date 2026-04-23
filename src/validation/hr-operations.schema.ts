import { z } from "zod";
import {
  TaskStatusEnum,
  LeaveTypeEnum,
  LeaveRequestStatusEnum,
} from "../generated/prisma/enums.js";

// ─── HR Personnel ─────────────────────────────────────────

export const UpsertPersonnelProfileSchema = z.object({
  staff_id: z.string().uuid(),
  job_title: z.string().max(255).optional().nullable(),
  department: z.string().max(255).optional().nullable(),
  home_address: z.string().max(5000).optional().nullable(),
  base_salary_annual: z.coerce.number().nonnegative().optional().nullable(),
  hourly_rate: z.coerce.number().nonnegative().optional().nullable(),
  employment_contract_file_id: z.string().uuid().optional().nullable(),
});

export type UpsertPersonnelProfileInput = z.infer<typeof UpsertPersonnelProfileSchema>;

export const PatchPersonnelProfileSchema = z.object({
  job_title: z.string().max(255).optional().nullable(),
  department: z.string().max(255).optional().nullable(),
  home_address: z.string().max(5000).optional().nullable(),
  base_salary_annual: z.coerce.number().nonnegative().optional().nullable(),
  hourly_rate: z.coerce.number().nonnegative().optional().nullable(),
  employment_contract_file_id: z.string().uuid().optional().nullable(),
});

export type PatchPersonnelProfileInput = z.infer<typeof PatchPersonnelProfileSchema>;

/** Staff self-service: phone on Staff row; contact + address on profile */
export const StaffSelfUpdateSchema = z.object({
  phone_number: z.string().max(50).optional().nullable(),
  home_address: z.string().max(5000).optional().nullable(),
  emergency_contact: z
    .object({
      name: z.string().min(1).max(255),
      relationship: z.string().max(100).optional().nullable(),
      phone: z.string().max(50).optional().nullable(),
      email: z.string().email().max(255).optional().nullable(),
      address: z.string().max(2000).optional().nullable(),
    })
    .optional(),
});

export type StaffSelfUpdateInput = z.infer<typeof StaffSelfUpdateSchema>;

export const CreateEmergencyContactSchema = z.object({
  name: z.string().min(1).max(255),
  relationship: z.string().max(100).optional().nullable(),
  phone: z.string().max(50).optional().nullable(),
  email: z.string().email().max(255).optional().nullable(),
  address: z.string().max(2000).optional().nullable(),
});

export const PatchEmergencyContactSchema = CreateEmergencyContactSchema.partial();

export const CreatePerformanceReviewSchema = z.object({
  review_date: z.coerce.date(),
  summary: z.string().max(10000).optional().nullable(),
  rating: z.coerce.number().int().min(1).max(5).optional().nullable(),
  reviewer_note: z.string().max(5000).optional().nullable(),
});

export const PatchPerformanceReviewSchema = CreatePerformanceReviewSchema.partial();

// ─── Roster & tasks ─────────────────────────────────────────

export const CreateRosterPeriodSchema = z.object({
  label: z.string().max(255).optional().nullable(),
  week_start: z.coerce.date(),
  week_end: z.coerce.date(),
});

export const CreateRosterShiftSchema = z.object({
  staff_id: z.string().uuid(),
  starts_at: z.coerce.date(),
  ends_at: z.coerce.date(),
  notes: z.string().max(2000).optional().nullable(),
});

export const PatchRosterShiftSchema = CreateRosterShiftSchema.partial();

export const CreateOperationalTaskSchema = z.object({
  title: z.string().min(1).max(500),
  description: z.string().max(10000).optional().nullable(),
  assigned_staff_id: z.string().uuid().optional().nullable(),
  department_tag: z.string().max(255).optional().nullable(),
  due_at: z.coerce.date().optional().nullable(),
});

export const PatchOperationalTaskSchema = z.object({
  title: z.string().min(1).max(500).optional().nullable(),
  description: z.string().max(10000).optional().nullable(),
  assigned_staff_id: z.string().uuid().optional().nullable(),
  department_tag: z.string().max(255).optional().nullable(),
  due_at: z.coerce.date().optional().nullable(),
  status: z.nativeEnum(TaskStatusEnum).optional(),
});

// ─── Time & attendance ────────────────────────────────────

export const PatchTimeEntrySchema = z.object({
  adjusted_clock_in_at: z.coerce.date().optional().nullable(),
  adjusted_clock_out_at: z.coerce.date().optional().nullable(),
  adjustment_note: z.string().max(2000).optional().nullable(),
});

// ─── Leave ─────────────────────────────────────────────────

export const CreateLeaveRequestSchema = z.object({
  start_date: z.coerce.date(),
  end_date: z.coerce.date(),
  leave_type: z.nativeEnum(LeaveTypeEnum),
  hours_requested: z.coerce.number().positive().optional().nullable(),
});

export const ReviewLeaveRequestSchema = z.object({
  action: z.enum(["approve", "reject"]),
  reject_reason: z.string().max(2000).optional().nullable(),
});

export const SetLeaveBalanceSchema = z.object({
  annual_leave_hours: z.coerce.number().nonnegative().optional(),
  sick_leave_hours: z.coerce.number().nonnegative().optional(),
});
