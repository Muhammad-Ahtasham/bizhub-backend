import type { Request, Response } from "express";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import * as svc from "../services/roster-task.service.js";
import {
  CreateRosterPeriodSchema,
  CreateRosterShiftSchema,
  PatchRosterShiftSchema,
  CreateOperationalTaskSchema,
  PatchOperationalTaskSchema,
} from "../validation/hr-operations.schema.js";

const isValidUUID = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-5][0-9a-f]{3}-[089ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);

function sendErr(res: Response, err: unknown) {
  const msg = err instanceof Error ? err.message : "Request failed";
  const status =
    msg.includes("not found") || msg.includes("Not found") ? 404 : msg.includes("Access denied") ? 403 : 400;
  if (status >= 500) console.error("[Roster/Task]", err);
  return res.status(status).json({ error: msg });
}

// ─── Roster periods (tenant) ───────────────────────────────

export const createPeriod = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "tenant") return res.status(403).json({ error: "Tenant administrator only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const data = CreateRosterPeriodSchema.parse(req.body);
    const row = await svc.createRosterPeriod(tenantId, {
      label: data.label ?? null,
      week_start: data.week_start,
      week_end: data.week_end,
    });
    return res.status(201).json(row);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};

export const listPeriods = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const from = req.query["from"] ? new Date(String(req.query["from"])) : undefined;
    const to = req.query["to"] ? new Date(String(req.query["to"])) : undefined;
    if (from && Number.isNaN(from.getTime())) return res.status(400).json({ error: "Invalid from date" });
    if (to && Number.isNaN(to.getTime())) return res.status(400).json({ error: "Invalid to date" });

    const range: { from?: Date; to?: Date } = {};
    if (from !== undefined) range.from = from;
    if (to !== undefined) range.to = to;
    const rows = await svc.listRosterPeriods(tenantId, range);
    return res.status(200).json({ roster_periods: rows });
  } catch (err) {
    return sendErr(res, err);
  }
};

export const getPeriod = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const id = req.params["periodId"] as string;
    if (!isValidUUID(id)) return res.status(400).json({ error: "Invalid ID" });
    const row = await svc.getRosterPeriod(tenantId, id);
    if (!row) return res.status(404).json({ error: "Not found" });
    return res.status(200).json(row);
  } catch (err) {
    return sendErr(res, err);
  }
};

export const deletePeriod = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "tenant") return res.status(403).json({ error: "Tenant administrator only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const id = req.params["periodId"] as string;
    if (!isValidUUID(id)) return res.status(400).json({ error: "Invalid ID" });
    await svc.deleteRosterPeriod(tenantId, id);
    return res.status(200).json({ message: "Roster period deleted." });
  } catch (err) {
    return sendErr(res, err);
  }
};

export const addShift = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "tenant") return res.status(403).json({ error: "Tenant administrator only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const periodId = req.params["periodId"] as string;
    if (!isValidUUID(periodId)) return res.status(400).json({ error: "Invalid ID" });
    const data = CreateRosterShiftSchema.parse(req.body);
    const row = await svc.addShift(tenantId, periodId, {
      staff_id: data.staff_id,
      starts_at: data.starts_at,
      ends_at: data.ends_at,
      notes: data.notes ?? null,
    });
    return res.status(201).json(row);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};

export const patchShift = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "tenant") return res.status(403).json({ error: "Tenant administrator only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const shiftId = req.params["shiftId"] as string;
    if (!isValidUUID(shiftId)) return res.status(400).json({ error: "Invalid ID" });
    const data = PatchRosterShiftSchema.parse(req.body);
    const patch: Parameters<typeof svc.patchShift>[2] = {};
    if (data.staff_id !== undefined) patch.staff_id = data.staff_id;
    if (data.starts_at !== undefined) patch.starts_at = data.starts_at;
    if (data.ends_at !== undefined) patch.ends_at = data.ends_at;
    if (data.notes !== undefined) patch.notes = data.notes;
    const row = await svc.patchShift(tenantId, shiftId, patch);
    return res.status(200).json(row);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};

export const deleteShift = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "tenant") return res.status(403).json({ error: "Tenant administrator only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const shiftId = req.params["shiftId"] as string;
    if (!isValidUUID(shiftId)) return res.status(400).json({ error: "Invalid ID" });
    await svc.deleteShift(tenantId, shiftId);
    return res.status(200).json({ message: "Shift deleted." });
  } catch (err) {
    return sendErr(res, err);
  }
};

export const publishPeriod = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "tenant") return res.status(403).json({ error: "Tenant administrator only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const periodId = req.params["periodId"] as string;
    if (!isValidUUID(periodId)) return res.status(400).json({ error: "Invalid ID" });
    const row = await svc.publishRosterPeriod(tenantId, req.user!.id, periodId);
    return res.status(200).json(row);
  } catch (err) {
    return sendErr(res, err);
  }
};

export const myShifts = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "staff") return res.status(403).json({ error: "Staff access only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const from = req.query["from"] ? new Date(String(req.query["from"])) : new Date();
    const to = req.query["to"] ? new Date(String(req.query["to"])) : new Date(Date.now() + 14 * 86400000);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      return res.status(400).json({ error: "Invalid date range" });
    }
    const rows = await svc.listMyShifts(tenantId, req.user.id, from, to);
    return res.status(200).json({ shifts: rows });
  } catch (err) {
    return sendErr(res, err);
  }
};

// ─── Tasks ─────────────────────────────────────────────────

export const createTask = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "tenant") return res.status(403).json({ error: "Tenant administrator only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const data = CreateOperationalTaskSchema.parse(req.body);
    const row = await svc.createTask(tenantId, {
      title: data.title,
      description: data.description ?? null,
      assigned_staff_id: data.assigned_staff_id ?? null,
      department_tag: data.department_tag ?? null,
      due_at: data.due_at ?? null,
    });
    return res.status(201).json(row);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};

export const listTasks = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });

    const statusParam = req.query["status"] as string | undefined;
    const taskListOpts: { status?: "pending" | "completed" } = {};
    if (statusParam === "pending" || statusParam === "completed") {
      taskListOpts.status = statusParam;
    }

    const rows = await svc.listTasks(tenantId, req.user.role, req.user.id, taskListOpts);
    return res.status(200).json({ tasks: rows });
  } catch (err) {
    return sendErr(res, err);
  }
};

export const patchTask = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const taskId = req.params["taskId"] as string;
    if (!isValidUUID(taskId)) return res.status(400).json({ error: "Invalid ID" });
    const data = PatchOperationalTaskSchema.parse(req.body);
    const patch: Parameters<typeof svc.patchTask>[4] = {};
    if (data.title !== undefined) patch.title = data.title;
    if (data.description !== undefined) patch.description = data.description;
    if (data.assigned_staff_id !== undefined) patch.assigned_staff_id = data.assigned_staff_id;
    if (data.department_tag !== undefined) patch.department_tag = data.department_tag;
    if (data.due_at !== undefined) patch.due_at = data.due_at;
    if (data.status !== undefined) patch.status = data.status;
    const row = await svc.patchTask(tenantId, req.user.role, req.user.id, taskId, patch);
    return res.status(200).json(row);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};

export const deleteTask = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "tenant") return res.status(403).json({ error: "Tenant administrator only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const taskId = req.params["taskId"] as string;
    if (!isValidUUID(taskId)) return res.status(400).json({ error: "Invalid ID" });
    await svc.deleteTask(tenantId, taskId);
    return res.status(200).json({ message: "Task deleted." });
  } catch (err) {
    return sendErr(res, err);
  }
};
