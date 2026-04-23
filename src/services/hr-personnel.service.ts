import { prisma } from "../prisma.js";
import type { Prisma } from "../generated/prisma/client.js";

const staffPersonnelInclude = {
  personnel_profile: true,
  emergency_contacts: true,
  leave_balance: true,
} as const;
import type {
  UpsertPersonnelProfileInput,
  PatchPersonnelProfileInput,
  StaffSelfUpdateInput,
} from "../validation/hr-operations.schema.js";
import * as leaveService from "./leave.service.js";

export async function assertStaffBelongsToTenant(staffId: string, tenantId: string) {
  const staff = await prisma.staff.findFirst({
    where: { id: staffId, tenant_id: tenantId },
  });
  if (!staff) throw new Error("Staff member not found");
  return staff;
}

export async function listPersonnel(
  tenantId: string,
  opts: { q?: string; department?: string }
) {
  const where: Prisma.StaffWhereInput = { tenant_id: tenantId };
  if (opts.q?.trim()) {
    const q = opts.q.trim();
    where.OR = [
      { full_name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
    ];
  }
  if (opts.department?.trim()) {
    where.personnel_profile = {
      is: { department: { contains: opts.department.trim(), mode: "insensitive" } },
    };
  }

  return prisma.staff.findMany({
    where,
    include: staffPersonnelInclude,
    orderBy: { full_name: "asc" },
  });
}

export async function getPersonnelDetail(tenantId: string, staffId: string) {
  const staff = await prisma.staff.findFirst({
    where: { id: staffId, tenant_id: tenantId },
    include: {
      ...staffPersonnelInclude,
      performance_reviews: { orderBy: { review_date: "desc" } },
    },
  });
  if (!staff) return null;
  const { password: _, ...rest } = staff as typeof staff & { password?: string };
  return rest;
}

export async function upsertPersonnelProfile(tenantId: string, data: UpsertPersonnelProfileInput) {
  await assertStaffBelongsToTenant(data.staff_id, tenantId);

  const profile = await prisma.staffPersonnelProfile.upsert({
    where: { staff_id: data.staff_id },
    create: {
      staff_id: data.staff_id,
      tenant_id: tenantId,
      job_title: data.job_title ?? null,
      department: data.department ?? null,
      home_address: data.home_address ?? null,
      base_salary_annual: data.base_salary_annual ?? null,
      hourly_rate: data.hourly_rate ?? null,
      employment_contract_file_id: data.employment_contract_file_id ?? null,
    },
    update: {
      job_title: data.job_title ?? null,
      department: data.department ?? null,
      home_address: data.home_address ?? null,
      base_salary_annual: data.base_salary_annual ?? null,
      hourly_rate: data.hourly_rate ?? null,
      employment_contract_file_id: data.employment_contract_file_id ?? null,
    },
  });

  await leaveService.ensureLeaveBalance(tenantId, data.staff_id);
  return profile;
}

export async function patchPersonnelProfile(
  tenantId: string,
  staffId: string,
  data: PatchPersonnelProfileInput
) {
  await assertStaffBelongsToTenant(staffId, tenantId);

  const existing = await prisma.staffPersonnelProfile.findUnique({
    where: { staff_id: staffId },
  });
  if (!existing) {
    return prisma.staffPersonnelProfile.create({
      data: {
        staff_id: staffId,
        tenant_id: tenantId,
        job_title: data.job_title ?? null,
        department: data.department ?? null,
        home_address: data.home_address ?? null,
        base_salary_annual: data.base_salary_annual ?? null,
        hourly_rate: data.hourly_rate ?? null,
        employment_contract_file_id: data.employment_contract_file_id ?? null,
      },
    });
  }

  return prisma.staffPersonnelProfile.update({
    where: { staff_id: staffId },
    data: {
      ...(data.job_title !== undefined && { job_title: data.job_title }),
      ...(data.department !== undefined && { department: data.department }),
      ...(data.home_address !== undefined && { home_address: data.home_address }),
      ...(data.base_salary_annual !== undefined && { base_salary_annual: data.base_salary_annual }),
      ...(data.hourly_rate !== undefined && { hourly_rate: data.hourly_rate }),
      ...(data.employment_contract_file_id !== undefined && {
        employment_contract_file_id: data.employment_contract_file_id,
      }),
    },
  });
}

export async function deletePersonnelProfile(tenantId: string, staffId: string) {
  await assertStaffBelongsToTenant(staffId, tenantId);
  await prisma.staffPerformanceReview.deleteMany({ where: { staff_id: staffId, tenant_id: tenantId } });
  await prisma.staffEmergencyContact.deleteMany({ where: { staff_id: staffId, tenant_id: tenantId } });
  await prisma.staffPersonnelProfile.deleteMany({ where: { staff_id: staffId, tenant_id: tenantId } });
}

export async function staffSelfUpdate(tenantId: string, staffId: string, data: StaffSelfUpdateInput) {
  await assertStaffBelongsToTenant(staffId, tenantId);

  await prisma.$transaction(async (tx) => {
    if (data.phone_number !== undefined) {
      await tx.staff.update({
        where: { id: staffId },
        data: { phone_number: data.phone_number || null },
      });
    }
    if (data.home_address !== undefined || data.emergency_contact) {
      await tx.staffPersonnelProfile.upsert({
        where: { staff_id: staffId },
        create: {
          staff_id: staffId,
          tenant_id: tenantId,
          home_address: data.home_address ?? null,
        },
        update: {
          ...(data.home_address !== undefined && { home_address: data.home_address }),
        },
      });
    }
    if (data.emergency_contact) {
      const ec = data.emergency_contact;
      const first = await tx.staffEmergencyContact.findFirst({
        where: { staff_id: staffId },
        orderBy: { created_at: "asc" },
      });
      if (first) {
        await tx.staffEmergencyContact.update({
          where: { id: first.id },
          data: {
            name: ec.name,
            relationship: ec.relationship ?? null,
            phone: ec.phone ?? null,
            email: ec.email ?? null,
            address: ec.address ?? null,
          },
        });
      } else {
        await tx.staffEmergencyContact.create({
          data: {
            staff_id: staffId,
            tenant_id: tenantId,
            name: ec.name,
            relationship: ec.relationship ?? null,
            phone: ec.phone ?? null,
            email: ec.email ?? null,
            address: ec.address ?? null,
          },
        });
      }
    }
  });

  return getPersonnelDetail(tenantId, staffId);
}

// Emergency contacts (tenant-managed)
export async function listEmergencyContacts(tenantId: string, staffId: string) {
  await assertStaffBelongsToTenant(staffId, tenantId);
  return prisma.staffEmergencyContact.findMany({
    where: { staff_id: staffId, tenant_id: tenantId },
    orderBy: { created_at: "asc" },
  });
}

export async function createEmergencyContact(
  tenantId: string,
  staffId: string,
  data: {
    name: string;
    relationship?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
  }
) {
  await assertStaffBelongsToTenant(staffId, tenantId);
  return prisma.staffEmergencyContact.create({
    data: {
      staff_id: staffId,
      tenant_id: tenantId,
      name: data.name,
      relationship: data.relationship ?? null,
      phone: data.phone ?? null,
      email: data.email ?? null,
      address: data.address ?? null,
    },
  });
}

export async function patchEmergencyContact(
  tenantId: string,
  staffId: string,
  contactId: string,
  data: Partial<{
    name: string;
    relationship: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
  }>
) {
  await assertStaffBelongsToTenant(staffId, tenantId);
  const row = await prisma.staffEmergencyContact.findFirst({
    where: { id: contactId, staff_id: staffId, tenant_id: tenantId },
  });
  if (!row) throw new Error("Emergency contact not found");
  return prisma.staffEmergencyContact.update({
    where: { id: contactId },
    data,
  });
}

export async function deleteEmergencyContact(tenantId: string, staffId: string, contactId: string) {
  await assertStaffBelongsToTenant(staffId, tenantId);
  const row = await prisma.staffEmergencyContact.findFirst({
    where: { id: contactId, staff_id: staffId, tenant_id: tenantId },
  });
  if (!row) throw new Error("Emergency contact not found");
  await prisma.staffEmergencyContact.delete({ where: { id: contactId } });
}

// Performance reviews
export async function listReviews(tenantId: string, staffId: string) {
  await assertStaffBelongsToTenant(staffId, tenantId);
  return prisma.staffPerformanceReview.findMany({
    where: { staff_id: staffId, tenant_id: tenantId },
    orderBy: { review_date: "desc" },
  });
}

export async function createReview(
  tenantId: string,
  staffId: string,
  data: { review_date: Date; summary?: string | null; rating?: number | null; reviewer_note?: string | null }
) {
  await assertStaffBelongsToTenant(staffId, tenantId);
  return prisma.staffPerformanceReview.create({
    data: {
      staff_id: staffId,
      tenant_id: tenantId,
      review_date: data.review_date,
      summary: data.summary ?? null,
      rating: data.rating ?? null,
      reviewer_note: data.reviewer_note ?? null,
    },
  });
}

export async function patchReview(
  tenantId: string,
  staffId: string,
  reviewId: string,
  data: Partial<{
    review_date: Date;
    summary: string | null;
    rating: number | null;
    reviewer_note: string | null;
  }>
) {
  await assertStaffBelongsToTenant(staffId, tenantId);
  const row = await prisma.staffPerformanceReview.findFirst({
    where: { id: reviewId, staff_id: staffId, tenant_id: tenantId },
  });
  if (!row) throw new Error("Performance review not found");
  return prisma.staffPerformanceReview.update({
    where: { id: reviewId },
    data,
  });
}

export async function deleteReview(tenantId: string, staffId: string, reviewId: string) {
  await assertStaffBelongsToTenant(staffId, tenantId);
  const row = await prisma.staffPerformanceReview.findFirst({
    where: { id: reviewId, staff_id: staffId, tenant_id: tenantId },
  });
  if (!row) throw new Error("Performance review not found");
  await prisma.staffPerformanceReview.delete({ where: { id: reviewId } });
}
