import type { Request, Response } from "express";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import * as svc from "../services/leave.service.js";
import {
  CreateLeaveRequestSchema,
  ReviewLeaveRequestSchema,
  SetLeaveBalanceSchema,
} from "../validation/hr-operations.schema.js";
import { LeaveRequestStatusEnum } from "../generated/prisma/enums.js";

const isValidUUID = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-5][0-9a-f]{3}-[089ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);

function sendErr(res: Response, err: unknown) {
  const msg = err instanceof Error ? err.message : "Request failed";
  const status =
    msg.includes("not found") || msg.includes("Not found") ? 404 : msg.includes("Insufficient") ? 400 : 400;
  if (status >= 500) console.error("[Leave]", err);
  return res.status(status).json({ error: msg });
}

export const getBalance = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });

    let staffId = req.user.id;
    if (req.user.role === "tenant") {
      const q = req.query["staff_id"];
      if (typeof q !== "string" || !isValidUUID(q)) {
        return res.status(400).json({ error: "Query staff_id (uuid) is required for tenant." });
      }
      staffId = q;
    }

    const bal = await svc.getBalance(tenantId, staffId);
    return res.status(200).json(bal);
  } catch (err) {
    return sendErr(res, err);
  }
};

export const setBalance = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "tenant") return res.status(403).json({ error: "Tenant administrator only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const staffId = req.params["staffId"] as string;
    if (!isValidUUID(staffId)) return res.status(400).json({ error: "Invalid staff ID" });
    const data = SetLeaveBalanceSchema.parse(req.body);
    const payload: { annual_leave_hours?: number; sick_leave_hours?: number } = {};
    if (data.annual_leave_hours !== undefined) payload.annual_leave_hours = data.annual_leave_hours;
    if (data.sick_leave_hours !== undefined) payload.sick_leave_hours = data.sick_leave_hours;
    const bal = await svc.setBalance(tenantId, staffId, payload);
    return res.status(200).json(bal);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};

export const createRequest = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "staff") return res.status(403).json({ error: "Staff access only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const data = CreateLeaveRequestSchema.parse(req.body);
    const row = await svc.createLeaveRequest(tenantId, req.user.id, {
      start_date: data.start_date,
      end_date: data.end_date,
      leave_type: data.leave_type,
      hours_requested: data.hours_requested ?? null,
    });
    return res.status(201).json(row);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};

export const listRequests = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });

    const st = req.query["status"] as string | undefined;
    const listOpts: { status?: (typeof LeaveRequestStatusEnum)[keyof typeof LeaveRequestStatusEnum] } =
      {};
    if (st === "PENDING" || st === "APPROVED" || st === "REJECTED") {
      listOpts.status = st;
    }

    const rows = await svc.listLeaveRequests(tenantId, req.user.role, req.user.id, listOpts);
    return res.status(200).json({ leave_requests: rows });
  } catch (err) {
    return sendErr(res, err);
  }
};

export const reviewRequest = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "tenant") return res.status(403).json({ error: "Tenant administrator only." });
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    const requestId = req.params["requestId"] as string;
    if (!isValidUUID(requestId)) return res.status(400).json({ error: "Invalid ID" });
    const data = ReviewLeaveRequestSchema.parse(req.body);
    const row = await svc.reviewLeaveRequest(
      tenantId,
      req.user.id,
      requestId,
      data.action,
      data.reject_reason
    );
    return res.status(200).json(row);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};
