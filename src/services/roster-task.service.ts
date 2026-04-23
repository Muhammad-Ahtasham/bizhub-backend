import { prisma } from "../prisma.js";
import { TaskStatusEnum } from "../generated/prisma/enums.js";

async function assertStaffInTenant(staffId: string, tenantId: string) {
  const s = await prisma.staff.findFirst({ where: { id: staffId, tenant_id: tenantId } });
  if (!s) throw new Error("Staff member not found");
  return s;
}

// ─── Roster periods & shifts ───────────────────────────────

export async function createRosterPeriod(
  tenantId: string,
  data: { label?: string | null; week_start: Date; week_end: Date }
) {
  if (data.week_end < data.week_start) throw new Error("week_end must be on or after week_start");
  return prisma.rosterPeriod.create({
    data: {
      tenant_id: tenantId,
      label: data.label ?? null,
      week_start: data.week_start,
      week_end: data.week_end,
    },
  });
}

export async function listRosterPeriods(
  tenantId: string,
  opts: { from?: Date; to?: Date }
) {
  const where: { tenant_id: string; AND?: object[] } = { tenant_id: tenantId };
  const and: object[] = [];
  if (opts.from) and.push({ week_end: { gte: opts.from } });
  if (opts.to) and.push({ week_start: { lte: opts.to } });
  if (and.length) where.AND = and;

  return prisma.rosterPeriod.findMany({
    where,
    include: {
      shifts: {
        include: {
          staff: { select: { id: true, full_name: true, email: true } },
        },
      },
    },
    orderBy: { week_start: "desc" },
  });
}

export async function getRosterPeriod(tenantId: string, periodId: string) {
  return prisma.rosterPeriod.findFirst({
    where: { id: periodId, tenant_id: tenantId },
    include: {
      shifts: {
        include: {
          staff: { select: { id: true, full_name: true, email: true } },
        },
      },
    },
  });
}

export async function deleteRosterPeriod(tenantId: string, periodId: string) {
  const p = await prisma.rosterPeriod.findFirst({ where: { id: periodId, tenant_id: tenantId } });
  if (!p) throw new Error("Roster period not found");
  await prisma.rosterPeriod.delete({ where: { id: periodId } });
}

export async function addShift(
  tenantId: string,
  rosterPeriodId: string,
  data: { staff_id: string; starts_at: Date; ends_at: Date; notes?: string | null }
) {
  const period = await prisma.rosterPeriod.findFirst({
    where: { id: rosterPeriodId, tenant_id: tenantId },
  });
  if (!period) throw new Error("Roster period not found");
  await assertStaffInTenant(data.staff_id, tenantId);
  if (data.ends_at <= data.starts_at) throw new Error("ends_at must be after starts_at");

  return prisma.rosterShift.create({
    data: {
      tenant_id: tenantId,
      roster_period_id: rosterPeriodId,
      staff_id: data.staff_id,
      starts_at: data.starts_at,
      ends_at: data.ends_at,
      notes: data.notes ?? null,
    },
  });
}

export async function patchShift(
  tenantId: string,
  shiftId: string,
  data: Partial<{ staff_id: string; starts_at: Date; ends_at: Date; notes: string | null }>
) {
  const shift = await prisma.rosterShift.findFirst({
    where: { id: shiftId, tenant_id: tenantId },
  });
  if (!shift) throw new Error("Shift not found");
  if (data.staff_id) await assertStaffInTenant(data.staff_id, tenantId);
  const starts = data.starts_at ?? shift.starts_at;
  const ends = data.ends_at ?? shift.ends_at;
  if (ends <= starts) throw new Error("ends_at must be after starts_at");

  return prisma.rosterShift.update({
    where: { id: shiftId },
    data: {
      ...(data.staff_id && { staff_id: data.staff_id }),
      ...(data.starts_at && { starts_at: data.starts_at }),
      ...(data.ends_at && { ends_at: data.ends_at }),
      ...(data.notes !== undefined && { notes: data.notes }),
    },
  });
}

export async function deleteShift(tenantId: string, shiftId: string) {
  const shift = await prisma.rosterShift.findFirst({ where: { id: shiftId, tenant_id: tenantId } });
  if (!shift) throw new Error("Shift not found");
  await prisma.rosterShift.delete({ where: { id: shiftId } });
}

export async function publishRosterPeriod(tenantId: string, tenantUserId: string, periodId: string) {
  const period = await prisma.rosterPeriod.findFirst({
    where: { id: periodId, tenant_id: tenantId },
    include: { shifts: true },
  });
  if (!period) throw new Error("Roster period not found");

  const updated = await prisma.rosterPeriod.update({
    where: { id: periodId },
    data: {
      published_at: new Date(),
      published_by: tenantUserId,
    },
  });

  const staffIds = [...new Set(period.shifts.map((s) => s.staff_id))];
  const label = period.label || `Week of ${period.week_start.toISOString().slice(0, 10)}`;

  if (staffIds.length > 0) {
    await prisma.$transaction(
      staffIds.map((staff_id) =>
        prisma.notification.create({
          data: {
            staff_id,
            tenant_id: tenantId,
            title: "Roster published",
            body: `Your schedule for ${label} is now available.`,
          },
        })
      )
    );
  }

  return updated;
}

/** Staff: upcoming shifts in a date range */
export async function listMyShifts(tenantId: string, staffId: string, from: Date, to: Date) {
  await assertStaffInTenant(staffId, tenantId);
  return prisma.rosterShift.findMany({
    where: {
      tenant_id: tenantId,
      staff_id: staffId,
      starts_at: { lte: to },
      ends_at: { gte: from },
    },
    include: { roster_period: true },
    orderBy: { starts_at: "asc" },
  });
}

// ─── Operational tasks ─────────────────────────────────────

export async function createTask(
  tenantId: string,
  data: {
    title: string;
    description?: string | null;
    assigned_staff_id?: string | null;
    department_tag?: string | null;
    due_at?: Date | null;
  }
) {
  if (data.assigned_staff_id) await assertStaffInTenant(data.assigned_staff_id, tenantId);
  return prisma.operationalTask.create({
    data: {
      tenant_id: tenantId,
      title: data.title,
      description: data.description ?? null,
      assigned_staff_id: data.assigned_staff_id ?? null,
      department_tag: data.department_tag ?? null,
      due_at: data.due_at ?? null,
      status: TaskStatusEnum.pending,
    },
  });
}

export async function listTasks(
  tenantId: string,
  role: string,
  userId: string,
  opts: { status?: (typeof TaskStatusEnum)[keyof typeof TaskStatusEnum] }
) {
  const where: {
    tenant_id: string;
    assigned_staff_id?: string;
    status?: typeof opts.status;
  } = { tenant_id: tenantId };
  if (role === "staff") where.assigned_staff_id = userId;
  if (opts.status) where.status = opts.status;

  return prisma.operationalTask.findMany({
    where,
    include: {
      assigned_staff: { select: { id: true, full_name: true, email: true } },
    },
    orderBy: { due_at: "asc" },
  });
}

export async function patchTask(
  tenantId: string,
  role: string,
  userId: string,
  taskId: string,
  data: {
    title?: string | null;
    description?: string | null;
    assigned_staff_id?: string | null;
    department_tag?: string | null;
    due_at?: Date | null;
    status?: (typeof TaskStatusEnum)[keyof typeof TaskStatusEnum];
  }
) {
  const task = await prisma.operationalTask.findFirst({
    where: { id: taskId, tenant_id: tenantId },
  });
  if (!task) throw new Error("Task not found");

  if (role === "staff") {
    if (task.assigned_staff_id !== userId) throw new Error("Access denied");
    if (data.status === TaskStatusEnum.completed) {
      return prisma.operationalTask.update({
        where: { id: taskId },
        data: {
          status: TaskStatusEnum.completed,
          completed_at: new Date(),
          completed_by_staff_id: userId,
        },
      });
    }
    throw new Error("Staff may only mark tasks as completed.");
  }

  if (data.assigned_staff_id) await assertStaffInTenant(data.assigned_staff_id, tenantId);

  const statusPatch: Record<string, unknown> = {};
  if (data.status !== undefined) {
    statusPatch.status = data.status;
    if (data.status === TaskStatusEnum.completed) {
      statusPatch.completed_at = new Date();
      statusPatch.completed_by_staff_id = task.assigned_staff_id;
    } else if (data.status === TaskStatusEnum.pending) {
      statusPatch.completed_at = null;
      statusPatch.completed_by_staff_id = null;
    }
  }

  const fieldPatch: Record<string, unknown> = {};
  if (data.title !== undefined && data.title !== null) fieldPatch.title = data.title;
  if (data.description !== undefined) fieldPatch.description = data.description;
  if (data.assigned_staff_id !== undefined) fieldPatch.assigned_staff_id = data.assigned_staff_id;
  if (data.department_tag !== undefined) fieldPatch.department_tag = data.department_tag;
  if (data.due_at !== undefined) fieldPatch.due_at = data.due_at;

  return prisma.operationalTask.update({
    where: { id: taskId },
    data: {
      ...fieldPatch,
      ...statusPatch,
    },
  });
}

export async function deleteTask(tenantId: string, taskId: string) {
  const task = await prisma.operationalTask.findFirst({ where: { id: taskId, tenant_id: tenantId } });
  if (!task) throw new Error("Task not found");
  await prisma.operationalTask.delete({ where: { id: taskId } });
}
