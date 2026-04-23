import type { Request, Response } from "express";
import * as dashboardService from "../services/dashboard.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";

export const getTrainingStats = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can view dashboard stats." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const stats = await dashboardService.getTrainingStats(tenantId);
    res.status(200).json({ status: 1, data: stats });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getStaffProgressList = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can view staff progress list." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const progressList = await dashboardService.getStaffProgressList(tenantId);
    res.status(200).json({ status: 1, data: progressList });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getCourseStatistics = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can view course statistics." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const stats = await dashboardService.getCourseStatistics(tenantId, req.params.id as string);
    res.status(200).json({ status: 1, data: stats });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message });
  }
};
