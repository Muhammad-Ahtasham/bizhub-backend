import { prisma } from "../prisma.js";
import { LeaveTypeEnum, LeaveRequestStatusEnum } from "../generated/prisma/enums.js";

export async function ensureLeaveBalance(tenantId: string, staffId: string) {
  const existing = await prisma.staffLeaveBalance.findUnique({ where: { staff_id: staffId } });
  if (existing) return existing;
  return prisma.staffLeaveBalance.create({
    data: { staff_id: staffId, tenant_id: tenantId },
  });
}

function daysInclusive(start: Date, end: Date): number {
  const s = new Date(Date.UTC(start.getFullYear(), start.getMonth(), start.getDate()));
  const e = new Date(Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()));
  let n = 0;
  const cur = new Date(s);
  while (cur <= e) {
    n++;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return n;
}

const DEFAULT_HOURS_PER_DAY = 8;

export function resolveRequestedHours(start: Date, end: Date, hoursRequested?: number | null): number {
  if (hoursRequested != null && hoursRequested > 0) return Number(hoursRequested);
  return daysInclusive(start, end) * DEFAULT_HOURS_PER_DAY;
}

async function assertStaffInTenant(staffId: string, tenantId: string) {
  const s = await prisma.staff.findFirst({ where: { id: staffId, tenant_id: tenantId } });
  if (!s) throw new Error("Staff member not found");
  return s;
}

export async function getBalance(tenantId: string, staffId: string) {
  await assertStaffInTenant(staffId, tenantId);
  return ensureLeaveBalance(tenantId, staffId);
}

export async function setBalance(
  tenantId: string,
  staffId: string,
  data: { annual_leave_hours?: number; sick_leave_hours?: number }
) {
  await assertStaffInTenant(staffId, tenantId);
  const bal = await ensureLeaveBalance(tenantId, staffId);
  return prisma.staffLeaveBalance.update({
    where: { id: bal.id },
    data: {
      ...(data.annual_leave_hours !== undefined && { annual_leave_hours: data.annual_leave_hours }),
      ...(data.sick_leave_hours !== undefined && { sick_leave_hours: data.sick_leave_hours }),
    },
  });
}

async function hasOverlappingLeave(
  staffId: string,
  start: Date,
  end: Date,
  excludeId?: string
) {
  const overlapping = await prisma.leaveRequest.findFirst({
    where: {
      staff_id: staffId,
      status: { in: [LeaveRequestStatusEnum.PENDING, LeaveRequestStatusEnum.APPROVED] },
      ...(excludeId ? { id: { not: excludeId } } : {}),
      AND: [{ start_date: { lte: end } }, { end_date: { gte: start } }],
    },
  });
  return !!overlapping;
}

export async function createLeaveRequest(
  tenantId: string,
  staffId: string,
  data: { start_date: Date; end_date: Date; leave_type: (typeof LeaveTypeEnum)[keyof typeof LeaveTypeEnum]; hours_requested?: number | null }
) {
  await assertStaffInTenant(staffId, tenantId);
  if (data.end_date < data.start_date) throw new Error("End date must be on or after start date");

  if (await hasOverlappingLeave(staffId, data.start_date, data.end_date)) {
    throw new Error("You already have leave in this date range.");
  }

  const req = await prisma.leaveRequest.create({
    data: {
      tenant_id: tenantId,
      staff_id: staffId,
      start_date: data.start_date,
      end_date: data.end_date,
      leave_type: data.leave_type,
      hours_requested: data.hours_requested != null ? data.hours_requested : null,
      status: LeaveRequestStatusEnum.PENDING,
    },
    include: { staff: { select: { full_name: true } } },
  });

  await prisma.notification.create({
    data: {
      tenant_id: tenantId,
      title: "New leave request",
      body: `${req.staff?.full_name ?? "A staff member"} submitted a leave request (${data.leave_type}).`,
    },
  });

  return req;
}

export async function listLeaveRequests(
  tenantId: string,
  role: string,
  userId: string,
  opts: { status?: (typeof LeaveRequestStatusEnum)[keyof typeof LeaveRequestStatusEnum] }
) {
  const where: { tenant_id: string; staff_id?: string; status?: typeof opts.status } = {
    tenant_id: tenantId,
  };
  if (role === "staff") where.staff_id = userId;
  if (opts.status) where.status = opts.status;

  return prisma.leaveRequest.findMany({
    where,
    include: {
      staff: { select: { id: true, full_name: true, email: true } },
    },
    orderBy: { created_at: "desc" },
  });
}

export async function reviewLeaveRequest(
  tenantId: string,
  tenantUserId: string,
  requestId: string,
  action: "approve" | "reject",
  rejectReason?: string | null
) {
  const req = await prisma.leaveRequest.findFirst({
    where: { id: requestId, tenant_id: tenantId },
    include: { staff: true },
  });
  if (!req) throw new Error("Leave request not found");
  if (req.status !== LeaveRequestStatusEnum.PENDING) {
    throw new Error("This request has already been processed.");
  }

  if (action === "reject") {
    const updated = await prisma.leaveRequest.update({
      where: { id: requestId },
      data: {
        status: LeaveRequestStatusEnum.REJECTED,
        reviewed_at: new Date(),
        reviewed_by_tenant_id: tenantUserId,
        reject_reason: rejectReason ?? null,
      },
    });

    await prisma.notification.create({
      data: {
        staff_id: req.staff_id,
        tenant_id: tenantId,
        title: "Leave request rejected",
        body: `Your leave request was rejected.${rejectReason ? ` Reason: ${rejectReason}` : ""}`,
      },
    });

    return updated;
  }

  const hours = resolveRequestedHours(
    req.start_date,
    req.end_date,
    req.hours_requested != null ? Number(req.hours_requested) : null
  );

  const updated = await prisma.$transaction(async (tx) => {
    let bal = await tx.staffLeaveBalance.findUnique({ where: { staff_id: req.staff_id } });
    if (!bal) {
      bal = await tx.staffLeaveBalance.create({
        data: { staff_id: req.staff_id, tenant_id: tenantId },
      });
    }

    if (req.leave_type === LeaveTypeEnum.ANNUAL || req.leave_type === LeaveTypeEnum.SICK) {
      const field =
        req.leave_type === LeaveTypeEnum.ANNUAL ? "annual_leave_hours" : "sick_leave_hours";
      const current = Number(bal[field]);
      if (current + 1e-9 < hours) {
        throw new Error(`Insufficient ${req.leave_type.toLowerCase()} leave balance.`);
      }
      await tx.staffLeaveBalance.update({
        where: { id: bal.id },
        data: { [field]: { decrement: hours } },
      });
    }

    return tx.leaveRequest.update({
      where: { id: requestId },
      data: {
        status: LeaveRequestStatusEnum.APPROVED,
        reviewed_at: new Date(),
        reviewed_by_tenant_id: tenantUserId,
        reject_reason: null,
      },
    });
  });

  await prisma.notification.create({
    data: {
      staff_id: req.staff_id,
      tenant_id: tenantId,
      title: "Leave request approved",
      body: `Your leave request from ${req.start_date.toISOString().slice(0, 10)} to ${req.end_date.toISOString().slice(0, 10)} was approved.`,
    },
  });

  return updated;
}
