import type { Request, Response } from "express";
import * as appraisalService from "../services/appraisal.service.js";
import * as notifyService from "../services/appraisal-notification.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import { uploadToS3, deleteS3Folder, sanitizeS3Name, getPresignedDownloadUrl } from "../utils/s3.js";
import { prisma } from "../prisma.js";
import {
  StaffCreateAppraisalSchema,
  StaffEditAppraisalSchema,
  RequestEditsSchema,
  FinalizeAppraisalSchema,
} from "../validation/schemas.js";
import { generateAndUploadPdf } from "../services/pdf.service.js";
import { validatePagination } from "../utils/validation.js";
import { handleApiError } from "../utils/errors.js";

const vehicleSummary = (a: { make: string; model: string; year: number }) =>
  `${a.year} ${a.make} ${a.model}`;

/**
 * Strips offer_price from response for staff callers.
 */
const sanitizeForStaff = (appraisal: any, role: string) => {
  if (role === "staff") {
    const { offer_price, internal_notes, ...rest } = appraisal;
    return rest;
  }
  return appraisal;
};

// ─────────────────────────────────────────────
// POST /api/appraisals — Staff or Admin creates a DRAFT
// ─────────────────────────────────────────────
export const createAppraisal = async (req: Request, res: Response) => {
  try {
    const role = req.user!.role;
    if (role !== "staff" && role !== "tenant") {
      return res.status(403).json({ error: "Only staff or admin can create appraisals." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = StaffCreateAppraisalSchema.parse(req.body);
    const appraisal = await appraisalService.create(tenantId, req.user!.id, role as "staff" | "tenant", data);
    res.status(201).json(sanitizeForStaff(appraisal, role));
  } catch (error: any) {
    handleApiError(error, res);
  }
};

// ─────────────────────────────────────────────
// GET /api/appraisals — role-filtered list
// ─────────────────────────────────────────────
export const getAppraisals = async (req: Request, res: Response) => {
  try {
    const role = req.user!.role;
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const { limit, skip } = validatePagination(
      req.query.limit as string | undefined,
      req.query.skip as string | undefined
    );
    const where: Record<string, unknown> = { tenant_id: tenantId };

    if (role === "staff") {
      where.created_by_staff_id = req.user!.id;
    } else if (role === "buyer") {
      where.status = { not: "DRAFT" };
    }

    if (req.query.status) {
      where.status = req.query.status as string;
    }

    const appraisals = await appraisalService.findMany(where, { limit, skip });
    const result = appraisals.map((a) => sanitizeForStaff(a, role));
    res.status(200).json(result);
  } catch (error: any) {
    handleApiError(error, res, 500);
  }
};

// ─────────────────────────────────────────────
// GET /api/appraisals/:id — single appraisal
// ─────────────────────────────────────────────
export const getAppraisalById = async (req: Request, res: Response) => {
  try {
    const role = req.user!.role;
    const appraisal = await appraisalService.findById(req.params.id as string);
    if (!appraisal) return res.status(404).json({ error: "Appraisal not found" });

    if (role === "staff" && appraisal.created_by_staff_id !== req.user!.id) {
      return res.status(404).json({ error: "Appraisal not found" });
    }

    res.status(200).json(sanitizeForStaff(appraisal, role));
  } catch (error: any) {
    handleApiError(error, res, 500);
  }
};

// ─────────────────────────────────────────────
// PATCH /api/appraisals/:id — edit vehicle fields (DRAFT / EDIT_REQUESTED only)
// ─────────────────────────────────────────────
export const editAppraisal = async (req: Request, res: Response) => {
  try {
    const role = req.user!.role;
    const appraisal = await appraisalService.findById(req.params.id as string);
    if (!appraisal) return res.status(404).json({ error: "Appraisal not found" });

    if (appraisal.status !== "DRAFT" && appraisal.status !== "EDIT_REQUESTED") {
      return res.status(403).json({ error: "Appraisal can only be edited in DRAFT or EDIT_REQUESTED state." });
    }

    if (role === "staff" && appraisal.created_by_staff_id !== req.user!.id) {
      return res.status(403).json({ error: "You can only edit your own appraisals." });
    }

    if (role !== "staff" && role !== "tenant") {
      return res.status(403).json({ error: "Only staff or admin can edit appraisals." });
    }

    const data = StaffEditAppraisalSchema.parse(req.body);
    const updated = await appraisalService.editVehicleFields(appraisal.id, data);
    res.status(200).json(sanitizeForStaff(updated, role));
  } catch (error: any) {
    handleApiError(error, res);
  }
};

// ─────────────────────────────────────────────
// POST /api/appraisals/:id/photos — upload photos (DRAFT / EDIT_REQUESTED only)
// ─────────────────────────────────────────────
export const uploadPhotos = async (req: Request, res: Response) => {
  try {
    const role = req.user!.role;
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const appraisal = await appraisalService.findById(req.params.id as string);
    if (!appraisal || appraisal.tenant_id !== tenantId) {
      return res.status(404).json({ error: "Appraisal not found" });
    }

    if (appraisal.status !== "DRAFT" && appraisal.status !== "EDIT_REQUESTED") {
      return res.status(403).json({ error: "Photos can only be uploaded in DRAFT or EDIT_REQUESTED state." });
    }

    if (role === "staff" && appraisal.created_by_staff_id !== req.user!.id) {
      return res.status(403).json({ error: "You can only upload photos to your own appraisals." });
    }

    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) {
      return res.status(400).json({ error: "No photos uploaded" });
    }

    const appraisalName = `${appraisal.make}_${appraisal.model}_${appraisal.year}`;
    const uploadPromises = files.map((file) =>
      uploadToS3({ tenantId, folder: appraisalName, module: "appraisals", file })
    );
    const photoUrls = await Promise.all(uploadPromises);
    const photos = await appraisalService.addPhotos(appraisal.id, photoUrls);
    res.status(201).json(photos);
  } catch (error: any) {
    handleApiError(error, res);
  }
};

// ─────────────────────────────────────────────
// POST /api/appraisals/:id/submit — DRAFT/EDIT_REQUESTED → SUBMITTED
// ─────────────────────────────────────────────
export const submitAppraisal = async (req: Request, res: Response) => {
  try {
    const role = req.user!.role;
    const appraisal = await appraisalService.findById(req.params.id as string);
    if (!appraisal) return res.status(404).json({ error: "Appraisal not found" });

    if (appraisal.status !== "DRAFT" && appraisal.status !== "EDIT_REQUESTED") {
      return res.status(403).json({ error: "Appraisal can only be submitted from DRAFT or EDIT_REQUESTED state." });
    }

    if (role === "staff" && appraisal.created_by_staff_id !== req.user!.id) {
      return res.status(403).json({ error: "You can only submit your own appraisals." });
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: appraisal.tenant_id },
      select: { designated_buyer_id: true },
    });
    if (!tenant?.designated_buyer_id) {
      return res.status(400).json({ error: "No designated buyer assigned. Admin must set up a buyer before submitting." });
    }

    const isResubmission = appraisal.status === "EDIT_REQUESTED";
    const updated = await appraisalService.submit(appraisal.id);

    await notifyService.notifyAppraisalSubmitted(
      appraisal.tenant_id,
      appraisal.id,
      vehicleSummary(appraisal),
      isResubmission
    );

    res.status(200).json(sanitizeForStaff(updated, role));
  } catch (error: any) {
    handleApiError(error, res);
  }
};

// ─────────────────────────────────────────────
// POST /api/appraisals/:id/request-edits — SUBMITTED → EDIT_REQUESTED (Buyer/Admin)
// ─────────────────────────────────────────────
export const requestEdits = async (req: Request, res: Response) => {
  try {
    const role = req.user!.role;
    if (role !== "buyer" && role !== "tenant") {
      return res.status(403).json({ error: "Only buyer or admin can request edits." });
    }

    const appraisal = await appraisalService.findById(req.params.id as string);
    if (!appraisal) return res.status(404).json({ error: "Appraisal not found" });

    if (appraisal.status !== "SUBMITTED") {
      return res.status(403).json({ error: "Edit requests can only be sent for SUBMITTED appraisals." });
    }

    const { edit_request_note } = RequestEditsSchema.parse(req.body);
    const updated = await appraisalService.requestEdits(appraisal.id, edit_request_note);

    if (appraisal.created_by_staff_id) {
      await notifyService.notifyEditRequested(
        appraisal.created_by_staff_id,
        vehicleSummary(appraisal),
        edit_request_note
      );
    }

    res.status(200).json(updated);
  } catch (error: any) {
    handleApiError(error, res);
  }
};

// ─────────────────────────────────────────────
// POST /api/appraisals/:id/finalize — SUBMITTED → FINALIZED (Buyer/Admin)
// ─────────────────────────────────────────────
export const finalizeAppraisal = async (req: Request, res: Response) => {
  try {
    const role = req.user!.role;
    if (role !== "buyer" && role !== "tenant") {
      return res.status(403).json({ error: "Only buyer or admin can finalize appraisals." });
    }

    const appraisal = await appraisalService.findById(req.params.id as string);
    if (!appraisal) return res.status(404).json({ error: "Appraisal not found" });

    if (appraisal.status !== "SUBMITTED") {
      return res.status(403).json({ error: "Only SUBMITTED appraisals can be finalized." });
    }

    const { offer_price } = FinalizeAppraisalSchema.parse(req.body);

    let pdfUrl: string | null = null;
    try {
      pdfUrl = await generateAndUploadPdf({
        id: appraisal.id,
        tenantId: appraisal.tenant_id,
        tenantName: appraisal.tenant?.name ?? "Unknown",
        make: appraisal.make,
        model: appraisal.model,
        year: appraisal.year,
        vin: appraisal.vin,
        engine_number: appraisal.engine_number,
        color: appraisal.color,
        odometer: appraisal.odometer,
        transmission: appraisal.transmission,
        condition: appraisal.condition,
        condition_notes: appraisal.condition_notes,
        service_history: appraisal.service_history,
        keys: appraisal.keys,
        known_damage: appraisal.known_damage,
        offer_price,
        staffName: appraisal.createdByStaff?.full_name ?? null,
        finalizedAt: new Date(),
        photoUrls: appraisal.appraisal_photos?.map((p: any) => p.url) ?? [],
      });
    } catch (pdfErr) {
      console.error("PDF generation failed, finalizing without PDF:", pdfErr);
    }

    const updated = await appraisalService.finalize(appraisal.id, offer_price, pdfUrl);

    if (appraisal.created_by_staff_id) {
      await notifyService.notifyAppraisalFinalized(
        appraisal.created_by_staff_id,
        vehicleSummary(appraisal)
      );
    }

    res.status(200).json(updated);
  } catch (error: any) {
    handleApiError(error, res);
  }
};

// ─────────────────────────────────────────────
// GET /api/appraisals/:id/pdf — download PDF (FINALIZED only)
// ─────────────────────────────────────────────
export const downloadPdf = async (req: Request, res: Response) => {
  try {
    const role = req.user!.role;
    const appraisal = await appraisalService.findById(req.params.id as string);
    if (!appraisal) return res.status(404).json({ error: "Appraisal not found" });

    if (appraisal.status !== "FINALIZED") {
      return res.status(403).json({ error: "PDF is only available for finalized appraisals." });
    }

    if (role === "staff" && appraisal.created_by_staff_id !== req.user!.id) {
      return res.status(404).json({ error: "Appraisal not found" });
    }

    if (!appraisal.pdf_url) {
      return res.status(404).json({ error: "PDF not yet generated." });
    }

    const downloadFileName = sanitizeS3Name(
      `appraisal_${appraisal.make}_${appraisal.model}_${appraisal.year}.pdf`
    );
    const signed = await getPresignedDownloadUrl(appraisal.pdf_url, {
      downloadFileName: downloadFileName || "appraisal.pdf",
    });

    res.status(200).json({
      ...signed,
      // Stable canonical URL in your bucket (not directly usable if bucket is private)
      pdf_url: appraisal.pdf_url,
    });
  } catch (error: any) {
    handleApiError(error, res, 500);
  }
};

// ─────────────────────────────────────────────
// DELETE /api/appraisals/:id — Admin only
// ─────────────────────────────────────────────
export const deleteAppraisal = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Only admin can delete appraisals." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const appraisal = await appraisalService.findById(req.params.id as string);
    if (!appraisal || appraisal.tenant_id !== tenantId) {
      return res.status(404).json({ error: "Appraisal not found" });
    }

    const appraisalName = sanitizeS3Name(`${appraisal.make}_${appraisal.model}_${appraisal.year}`);
    await deleteS3Folder(`tenants/${tenantId}/appraisals/${appraisalName}`);
    await appraisalService.deleteAppraisal(tenantId, appraisal.id);

    res.status(200).json({ status: 1, message: "Appraisal deleted." });
  } catch (error: any) {
    handleApiError(error, res, 500);
  }
};
