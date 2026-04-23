import type { Request, Response } from "express";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import * as svc from "../services/time-attendance.service.js";
import { PatchTimeEntrySchema } from "../validation/hr-operations.schema.js";

const isValidUUID = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-5][0-9a-f]{3}-[089ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);

function sendErr(res: Response, err: unknown) {
  const msg = err instanceof Error ? err.message : "Request failed";
  const status =
    msg.includes("not found") || msg.includes("Not found") ? 404 : msg.includes("Access denied") ? 403 : 400;
  if (status >= 500) console.error("[TimeAttendance]", err);
  return res.status(status).json({ error: msg });
}

export const clockIn = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "staff") return res.status(403).json({ error: "Staff access only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const rosterShiftId =
      typeof req.body?.roster_shift_id === "string" ? req.body.roster_shift_id : undefined;
    if (rosterShiftId && !isValidUUID(rosterShiftId)) {
      return res.status(400).json({ error: "Invalid roster_shift_id" });
    }
    const row = await svc.clockIn(tenantId, req.user.id, rosterShiftId ?? null);
    return res.status(201).json(row);
  } catch (err) {
    return sendErr(res, err);
  }
};

export const clockOut = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "staff") return res.status(403).json({ error: "Staff access only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const row = await svc.clockOut(tenantId, req.user.id);
    return res.status(200).json(row);
  } catch (err) {
    return sendErr(res, err);
  }
};

export const status = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "staff") return res.status(403).json({ error: "Staff access only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const open = await svc.getOpenEntry(tenantId, req.user.id);
    return res.status(200).json({
      is_clocked_in: !!open,
      open_entry: open,
    });
  } catch (err) {
    return sendErr(res, err);
  }
};

export const listEntries = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });

    let staff_id: string | undefined;
    if (req.user.role === "tenant") {
      const q = req.query["staff_id"];
      if (typeof q === "string" && isValidUUID(q)) staff_id = q;
    }

    const from = req.query["from"] ? new Date(String(req.query["from"])) : undefined;
    const to = req.query["to"] ? new Date(String(req.query["to"])) : undefined;

    const entryOpts: { staff_id?: string; from?: Date; to?: Date } = {};
    if (staff_id !== undefined) entryOpts.staff_id = staff_id;
    if (from !== undefined) entryOpts.from = from;
    if (to !== undefined) entryOpts.to = to;

    const rows = await svc.listEntries(tenantId, req.user.role, req.user.id, entryOpts);
    return res.status(200).json({ entries: rows });
  } catch (err) {
    return sendErr(res, err);
  }
};

export const timesheetReport = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "tenant") return res.status(403).json({ error: "Tenant administrator only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });

    const from = req.query["from"] ? new Date(String(req.query["from"])) : undefined;
    const to = req.query["to"] ? new Date(String(req.query["to"])) : undefined;
    if (!from || !to || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      return res.status(400).json({ error: "Query params from and to (ISO dates) are required." });
    }

    const staff_id =
      typeof req.query["staff_id"] === "string" && isValidUUID(req.query["staff_id"])
        ? req.query["staff_id"]
        : undefined;

    const summaryOpts: { staff_id?: string; from: Date; to: Date } = { from, to };
    if (staff_id !== undefined) summaryOpts.staff_id = staff_id;

    const report = await svc.timesheetSummary(tenantId, summaryOpts);
    return res.status(200).json({ timesheets: report });
  } catch (err) {
    return sendErr(res, err);
  }
};

export const patchEntry = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "tenant") return res.status(403).json({ error: "Tenant administrator only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const entryId = req.params["entryId"] as string;
    if (!isValidUUID(entryId)) return res.status(400).json({ error: "Invalid ID" });
    const data = PatchTimeEntrySchema.parse(req.body);
    const patch: Parameters<typeof svc.patchEntry>[3] = {};
    if (data.adjusted_clock_in_at !== undefined) patch.adjusted_clock_in_at = data.adjusted_clock_in_at;
    if (data.adjusted_clock_out_at !== undefined) patch.adjusted_clock_out_at = data.adjusted_clock_out_at;
    if (data.adjustment_note !== undefined) patch.adjustment_note = data.adjustment_note;
    const row = await svc.patchEntry(tenantId, entryId, req.user!.id, patch);
    return res.status(200).json(row);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};
