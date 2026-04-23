import type { Request, Response } from "express";
import * as certificateService from "../services/certificate.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import { IssueCertificateSchema } from "../validation/schemas.js";

export const issueCertificate = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can issue certificates." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = IssueCertificateSchema.parse(req.body);
    const certificate = await certificateService.issueCertificate(tenantId, data.staff_id, data.course_id);
    res.status(201).json({ status: 1, message: "Certificate issued", data: certificate });
  } catch (error: any) {
    const status = error.message?.includes("Access denied")
      ? 403
      : error.message?.includes("not found")
        ? 404
        : 400;
    res.status(status).json({ error: error.message || error.errors });
  }
};

export const getCertificates = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can view all certificates." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const certificates = await certificateService.getAllCertificates(tenantId);
    res.status(200).json({ status: 1, data: certificates });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getMyCertificates = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "staff") {
      return res.status(403).json({ error: "Only staff members can view their certificates." });
    }

    const certificates = await certificateService.getCertificatesForStaff(req.user!.id);
    res.status(200).json({ status: 1, data: certificates });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
