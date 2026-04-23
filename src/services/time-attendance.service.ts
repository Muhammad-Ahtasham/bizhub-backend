import { prisma } from "../prisma.js";

async function assertStaffInTenant(staffId: string, tenantId: string) {
  const s = await prisma.staff.findFirst({ where: { id: staffId, tenant_id: tenantId } });
  if (!s) throw new Error("Staff member not found");
  return s;
}

export async function clockIn(tenantId: string, staffId: string, rosterShiftId?: string | null) {
  await assertStaffInTenant(staffId, tenantId);

  const open = await prisma.timeClockEntry.findFirst({
    where: { staff_id: staffId, tenant_id: tenantId, is_open: true },
  });
  if (open) throw new Error("You are already clocked in. Clock out first.");

  let roster_shift_id: string | null = null;
  if (rosterShiftId) {
    const shift = await prisma.rosterShift.findFirst({
      where: { id: rosterShiftId, staff_id: staffId, tenant_id: tenantId },
    });
    if (!shift) throw new Error("Roster shift not found for this staff member.");
    roster_shift_id = shift.id;
  }

  return prisma.timeClockEntry.create({
    data: {
      tenant_id: tenantId,
      staff_id: staffId,
      roster_shift_id,
      clock_in_at: new Date(),
      is_open: true,
    },
  });
}

export async function clockOut(tenantId: string, staffId: string) {
  await assertStaffInTenant(staffId, tenantId);

  const open = await prisma.timeClockEntry.findFirst({
    where: { staff_id: staffId, tenant_id: tenantId, is_open: true },
    orderBy: { clock_in_at: "desc" },
  });
  if (!open) throw new Error("No open clock-in found. Clock in first.");

  return prisma.timeClockEntry.update({
    where: { id: open.id },
    data: {
      clock_out_at: new Date(),
      is_open: false,
    },
  });
}

export async function getOpenEntry(tenantId: string, staffId: string) {
  await assertStaffInTenant(staffId, tenantId);
  return prisma.timeClockEntry.findFirst({
    where: { staff_id: staffId, tenant_id: tenantId, is_open: true },
    orderBy: { clock_in_at: "desc" },
  });
}

export async function listEntries(
  tenantId: string,
  role: string,
  userId: string,
  opts: { staff_id?: string; from?: Date; to?: Date }
) {
  const where: {
    tenant_id: string;
    staff_id?: string;
    clock_in_at?: { gte?: Date; lte?: Date };
  } = { tenant_id: tenantId };

  if (role === "staff") where.staff_id = userId;
  else if (opts.staff_id) where.staff_id = opts.staff_id;

  if (opts.from || opts.to) {
    where.clock_in_at = {};
    if (opts.from) where.clock_in_at.gte = opts.from;
    if (opts.to) where.clock_in_at.lte = opts.to;
  }

  return prisma.timeClockEntry.findMany({
    where,
    include: {
      staff: { select: { id: true, full_name: true, email: true } },
      roster_shift: true,
    },
    orderBy: { clock_in_at: "desc" },
  });
}

/** Compare rostered vs actual hours for admin timesheet view */
export async function timesheetSummary(
  tenantId: string,
  opts: { staff_id?: string; from: Date; to: Date }
) {
  const staffFilter = opts.staff_id
    ? { id: opts.staff_id, tenant_id: tenantId }
    : { tenant_id: tenantId };

  const staffList = await prisma.staff.findMany({
    where: staffFilter,
    select: { id: true, full_name: true, email: true },
  });

  const entries = await prisma.timeClockEntry.findMany({
    where: {
      tenant_id: tenantId,
      ...(opts.staff_id && { staff_id: opts.staff_id }),
      clock_in_at: { gte: opts.from, lte: opts.to },
    },
  });

  const shifts = await prisma.rosterShift.findMany({
    where: {
      tenant_id: tenantId,
      ...(opts.staff_id && { staff_id: opts.staff_id }),
      starts_at: { lte: opts.to },
      ends_at: { gte: opts.from },
    },
  });

  function hoursBetween(a: Date, b: Date) {
    return Math.max(0, (b.getTime() - a.getTime()) / 3_600_000);
  }

  const byStaff: Record<string, { rostered_hours: number; actual_hours: number }> = {};

  for (const s of staffList) {
    byStaff[s.id] = { rostered_hours: 0, actual_hours: 0 };
  }

  for (const sh of shifts) {
    const rosterBucket = byStaff[sh.staff_id];
    if (!rosterBucket) continue;
    const overlapStart = sh.starts_at > opts.from ? sh.starts_at : opts.from;
    const overlapEnd = sh.ends_at < opts.to ? sh.ends_at : opts.to;
    if (overlapEnd > overlapStart) {
      rosterBucket.rostered_hours += hoursBetween(overlapStart, overlapEnd);
    }
  }

  for (const e of entries) {
    const entryBucket = byStaff[e.staff_id];
    if (!entryBucket) continue;
    const cin = e.adjusted_clock_in_at ?? e.clock_in_at;
    const cout = e.adjusted_clock_out_at ?? e.clock_out_at;
    if (cout) {
      entryBucket.actual_hours += hoursBetween(cin, cout);
    }
  }

  return staffList.map((s) => {
    const agg = byStaff[s.id]!;
    return {
      staff: s,
      rostered_hours: Math.round(agg.rostered_hours * 100) / 100,
      actual_hours: Math.round(agg.actual_hours * 100) / 100,
      entries: entries.filter((e) => e.staff_id === s.id),
    };
  });
}

export async function patchEntry(
  tenantId: string,
  entryId: string,
  tenantUserId: string,
  data: {
    adjusted_clock_in_at?: Date | null;
    adjusted_clock_out_at?: Date | null;
    adjustment_note?: string | null;
  }
) {
  const entry = await prisma.timeClockEntry.findFirst({
    where: { id: entryId, tenant_id: tenantId },
  });
  if (!entry) throw new Error("Time entry not found");

  return prisma.timeClockEntry.update({
    where: { id: entryId },
    data: {
      ...(data.adjusted_clock_in_at !== undefined && { adjusted_clock_in_at: data.adjusted_clock_in_at }),
      ...(data.adjusted_clock_out_at !== undefined && { adjusted_clock_out_at: data.adjusted_clock_out_at }),
      ...(data.adjustment_note !== undefined && { adjustment_note: data.adjustment_note }),
      adjusted_by_tenant_id: tenantUserId,
      adjusted_at: new Date(),
    },
  });
}
