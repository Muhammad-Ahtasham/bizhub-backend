import type { Request, Response } from "express";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import * as hrService from "../services/hr-personnel.service.js";
import {
  UpsertPersonnelProfileSchema,
  PatchPersonnelProfileSchema,
  StaffSelfUpdateSchema,
  CreateEmergencyContactSchema,
  PatchEmergencyContactSchema,
  CreatePerformanceReviewSchema,
  PatchPerformanceReviewSchema,
} from "../validation/hr-operations.schema.js";

const isValidUUID = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-5][0-9a-f]{3}-[089ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);

function sendErr(res: Response, err: unknown, fallback = "Request failed") {
  const msg = err instanceof Error ? err.message : fallback;
  const status =
    msg.includes("not found") || msg.includes("Not found") ? 404 : msg.includes("Access denied") ? 403 : 400;
  if (status >= 500) console.error("[HR Personnel]", err);
  return res.status(status).json({ error: msg });
}

/** GET /me — staff consolidated HR profile */
export const getMyHrProfile = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "staff") {
      return res.status(403).json({ error: "Staff access only." });
    }
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });

    const detail = await hrService.getPersonnelDetail(tenantId, req.user.id);
    if (!detail) return res.status(404).json({ error: "Profile not found" });
    return res.status(200).json(detail);
  } catch (err) {
    return sendErr(res, err);
  }
};

export const patchMyHrProfile = async (req: Request, res: Response) => {
  try {
    if (req.user?.role !== "staff") {
      return res.status(403).json({ error: "Staff access only." });
    }
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });

    const data = StaffSelfUpdateSchema.parse(req.body);
    const updated = await hrService.staffSelfUpdate(tenantId, req.user.id, data);
    return res.status(200).json(updated);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};

/** GET /personnel — tenant list */
export const listPersonnel = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (req.user?.role !== "tenant") {
      return res.status(403).json({ error: "Tenant administrator access required." });
    }

    const q = typeof req.query["q"] === "string" ? req.query["q"] : undefined;
    const department = typeof req.query["department"] === "string" ? req.query["department"] : undefined;

    const listOpts: { q?: string; department?: string } = {};
    if (q !== undefined) listOpts.q = q;
    if (department !== undefined) listOpts.department = department;

    const rows = await hrService.listPersonnel(tenantId, listOpts);
    const safe = rows.map((s) => {
      const { password: _, ...rest } = s as typeof s & { password?: string };
      return rest;
    });
    return res.status(200).json({ personnel: safe });
  } catch (err) {
    return sendErr(res, err);
  }
};

/** GET /personnel/:staffId */
export const getPersonnel = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });

    const staffId = req.params["staffId"] as string;
    if (!isValidUUID(staffId)) return res.status(400).json({ error: "Invalid staff ID" });

    if (req.user?.role === "staff" && req.user.id !== staffId) {
      return res.status(403).json({ error: "You can only view your own personnel record." });
    }

    const detail = await hrService.getPersonnelDetail(tenantId, staffId);
    if (!detail) return res.status(404).json({ error: "Staff not found" });
    return res.status(200).json(detail);
  } catch (err) {
    return sendErr(res, err);
  }
};

export const upsertPersonnel = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (req.user?.role !== "tenant") {
      return res.status(403).json({ error: "Tenant administrator access required." });
    }

    const data = UpsertPersonnelProfileSchema.parse(req.body);
    const profile = await hrService.upsertPersonnelProfile(tenantId, data);
    return res.status(201).json(profile);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};

export const patchPersonnel = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });

    const staffId = req.params["staffId"] as string;
    if (!isValidUUID(staffId)) return res.status(400).json({ error: "Invalid staff ID" });

    if (req.user?.role === "staff") {
      if (req.user.id !== staffId) {
        return res.status(403).json({ error: "You can only update your own record." });
      }
      const data = StaffSelfUpdateSchema.parse(req.body);
      const updated = await hrService.staffSelfUpdate(tenantId, staffId, data);
      return res.status(200).json(updated);
    }

    if (req.user?.role !== "tenant") {
      return res.status(403).json({ error: "Access denied." });
    }

    const data = PatchPersonnelProfileSchema.parse(req.body);
    const profile = await hrService.patchPersonnelProfile(tenantId, staffId, data);
    return res.status(200).json(profile);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};

export const deletePersonnelRecord = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (req.user?.role !== "tenant") {
      return res.status(403).json({ error: "Tenant administrator access required." });
    }

    const staffId = req.params["staffId"] as string;
    if (!isValidUUID(staffId)) return res.status(400).json({ error: "Invalid staff ID" });

    await hrService.deletePersonnelProfile(tenantId, staffId);
    return res.status(200).json({ message: "Personnel HR data removed (staff login unchanged)." });
  } catch (err) {
    return sendErr(res, err);
  }
};

// Emergency contacts
export const listEmergency = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (req.user?.role !== "tenant") {
      return res.status(403).json({ error: "Tenant administrator access required." });
    }
    const staffId = req.params["staffId"] as string;
    if (!isValidUUID(staffId)) return res.status(400).json({ error: "Invalid staff ID" });
    const rows = await hrService.listEmergencyContacts(tenantId, staffId);
    return res.status(200).json({ emergency_contacts: rows });
  } catch (err) {
    return sendErr(res, err);
  }
};

export const createEmergency = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (req.user?.role !== "tenant") {
      return res.status(403).json({ error: "Tenant administrator access required." });
    }
    const staffId = req.params["staffId"] as string;
    if (!isValidUUID(staffId)) return res.status(400).json({ error: "Invalid staff ID" });
    const data = CreateEmergencyContactSchema.parse(req.body);
    const row = await hrService.createEmergencyContact(tenantId, staffId, {
      name: data.name,
      relationship: data.relationship ?? null,
      phone: data.phone ?? null,
      email: data.email ?? null,
      address: data.address ?? null,
    });
    return res.status(201).json(row);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};

export const patchEmergency = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (req.user?.role !== "tenant") {
      return res.status(403).json({ error: "Tenant administrator access required." });
    }
    const staffId = req.params["staffId"] as string;
    const contactId = req.params["contactId"] as string;
    if (!isValidUUID(staffId) || !isValidUUID(contactId)) {
      return res.status(400).json({ error: "Invalid ID" });
    }
    const data = PatchEmergencyContactSchema.parse(req.body);
    const patch: Parameters<typeof hrService.patchEmergencyContact>[3] = {};
    if (data.name !== undefined) patch.name = data.name;
    if (data.relationship !== undefined) patch.relationship = data.relationship;
    if (data.phone !== undefined) patch.phone = data.phone;
    if (data.email !== undefined) patch.email = data.email;
    if (data.address !== undefined) patch.address = data.address;
    const row = await hrService.patchEmergencyContact(tenantId, staffId, contactId, patch);
    return res.status(200).json(row);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};

export const deleteEmergency = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (req.user?.role !== "tenant") {
      return res.status(403).json({ error: "Tenant administrator access required." });
    }
    const staffId = req.params["staffId"] as string;
    const contactId = req.params["contactId"] as string;
    if (!isValidUUID(staffId) || !isValidUUID(contactId)) {
      return res.status(400).json({ error: "Invalid ID" });
    }
    await hrService.deleteEmergencyContact(tenantId, staffId, contactId);
    return res.status(200).json({ message: "Emergency contact deleted." });
  } catch (err) {
    return sendErr(res, err);
  }
};

// Performance reviews
export const listReviews = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (req.user?.role !== "tenant") {
      return res.status(403).json({ error: "Tenant administrator access required." });
    }
    const staffId = req.params["staffId"] as string;
    if (!isValidUUID(staffId)) return res.status(400).json({ error: "Invalid staff ID" });
    const rows = await hrService.listReviews(tenantId, staffId);
    return res.status(200).json({ performance_reviews: rows });
  } catch (err) {
    return sendErr(res, err);
  }
};

export const createReview = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (req.user?.role !== "tenant") {
      return res.status(403).json({ error: "Tenant administrator access required." });
    }
    const staffId = req.params["staffId"] as string;
    if (!isValidUUID(staffId)) return res.status(400).json({ error: "Invalid staff ID" });
    const data = CreatePerformanceReviewSchema.parse(req.body);
    const row = await hrService.createReview(tenantId, staffId, {
      review_date: data.review_date,
      summary: data.summary ?? null,
      rating: data.rating ?? null,
      reviewer_note: data.reviewer_note ?? null,
    });
    return res.status(201).json(row);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};

export const patchReview = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (req.user?.role !== "tenant") {
      return res.status(403).json({ error: "Tenant administrator access required." });
    }
    const staffId = req.params["staffId"] as string;
    const reviewId = req.params["reviewId"] as string;
    if (!isValidUUID(staffId) || !isValidUUID(reviewId)) {
      return res.status(400).json({ error: "Invalid ID" });
    }
    const data = PatchPerformanceReviewSchema.parse(req.body);
    const patch: Parameters<typeof hrService.patchReview>[3] = {};
    if (data.review_date !== undefined) patch.review_date = data.review_date;
    if (data.summary !== undefined) patch.summary = data.summary;
    if (data.rating !== undefined) patch.rating = data.rating;
    if (data.reviewer_note !== undefined) patch.reviewer_note = data.reviewer_note;
    const row = await hrService.patchReview(tenantId, staffId, reviewId, patch);
    return res.status(200).json(row);
  } catch (err: any) {
    if (err.name === "ZodError") return res.status(400).json({ error: err.errors });
    return sendErr(res, err);
  }
};

export const deleteReview = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });
    if (req.user?.role !== "tenant") {
      return res.status(403).json({ error: "Tenant administrator access required." });
    }
    const staffId = req.params["staffId"] as string;
    const reviewId = req.params["reviewId"] as string;
    if (!isValidUUID(staffId) || !isValidUUID(reviewId)) {
      return res.status(400).json({ error: "Invalid ID" });
    }
    await hrService.deleteReview(tenantId, staffId, reviewId);
    return res.status(200).json({ message: "Performance review deleted." });
  } catch (err) {
    return sendErr(res, err);
  }
};
