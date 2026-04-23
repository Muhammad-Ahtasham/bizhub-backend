import type { Request, Response } from "express";
import * as staffService from "../services/staff.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import { uploadToS3, deleteFromS3 } from "../utils/s3.js";
import { prisma } from "../prisma.js";
import { InviteStaffSchema, UpdateStaffSchema, type UpdateStaffInput } from "../validation/schemas.js";
import { sendStaffInviteEmail } from "../utils/mailer.js";

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

const isValidUUID = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-5][0-9a-f]{3}-[089ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);

const handleError = (error: any, res: Response) => {
  if (error.name === "ZodError") {
    return res.status(400).json({ error: error.errors });
  }
  if (
    error.message?.includes("not found") ||
    error.message?.includes("Access denied") ||
    error.code === "P2025"
  ) {
    const status = error.message?.includes("Access denied") ? 403 : 404;
    return res.status(status).json({ error: error.message || "Resource not found" });
  }
  if (error.code === "P2002") {
    return res.status(400).json({ error: "Staff with this email already exists for this tenant." });
  }

  console.error("[Staff Error]:", error);
  res.status(500).json({ error: "Internal server error" });
};

// ─────────────────────────────────────────────
// Handlers
// ─────────────────────────────────────────────

export const inviteStaff = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId || !isValidUUID(tenantId)) {
      return res.status(401).json({ error: "Invalid or missing tenant" });
    }

    const data = InviteStaffSchema.parse(req.body) as any;

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true }
    });

    const invite = await staffService.inviteStaff(tenantId, data);
    
    // Dispatch the email
    const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3001";
    const magicLink = `${FRONTEND_URL}/staff-signup?token=${invite.token}`;

    await sendStaffInviteEmail({
        to: invite.email,
        magicLink,
        tenantName: tenant?.name || "A BizHub Workspace"
    });

    res.status(201).json({ message: "Invitation sent successfully to staff member.", invite });
  } catch (error: any) {
    handleError(error, res);
  }
};

export const validateStaffInvite = async (req: Request, res: Response) => {
  try {
    const invite = await staffService.validateStaffInvite(req.params.token as string);
    res.status(200).json({
      email: invite.email,
      accessible_features: invite.accessible_features,
      tenant_name: invite.tenant.name,
      expires_at: invite.expires_at
    });
  } catch (error: any) {
    handleError(error, res);
  }
};

export const updateStaff = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId || !isValidUUID(tenantId)) {
      return res.status(401).json({ error: "Invalid or missing tenant" });
    }

    const staffId = req.params.id as string;
    if (!isValidUUID(staffId)) {
      return res.status(400).json({ error: "Invalid staff ID format" });
    }

    const existing = await prisma.staff.findUnique({ where: { id: staffId } });
    if (!existing || existing.tenant_id !== tenantId) {
      return res.status(404).json({ error: "Staff member not found" });
    }

    const data = UpdateStaffSchema.parse(req.body) as UpdateStaffInput & { profile_image?: string };

    if (req.file) {
      if (existing.profile_image) {
        await deleteFromS3(existing.profile_image);
      }
      data.profile_image = await uploadToS3({
        tenantId,
        module: "profiles",
        file: req.file,
      });
    }

    const staff = await staffService.updateStaff(tenantId, staffId, data);
    const { password: _, ...safe } = staff as any;
    res.status(200).json(safe);
  } catch (error: any) {
    handleError(error, res);
  }
};

export const getTenantsStaff = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId || !isValidUUID(tenantId)) {
      return res.status(401).json({ error: "Invalid or missing tenant" });
    }

    const staff = await staffService.getStaffByTenant(tenantId);
    
    // Remove passwords from list
    const staffWithoutPasswords = staff.map(s => {
      const { password: _, ...rest } = s as any;
      return rest;
    });
    
    res.status(200).json(staffWithoutPasswords);
  } catch (error: any) {
    handleError(error, res);
  }
};

export const deleteStaff = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId || !isValidUUID(tenantId)) {
      return res.status(401).json({ error: "Invalid or missing tenant" });
    }

    const staffId = req.params.id as string;
    if (!isValidUUID(staffId)) {
      return res.status(400).json({ error: "Invalid staff ID format" });
    }

    // Fetch staff to find profile image for S3 cleanup
    const staff = await prisma.staff.findUnique({
      where: { id: staffId },
    });

    if (staff && staff.tenant_id === tenantId) {
      if (staff.profile_image) {
        await deleteFromS3(staff.profile_image);
      }
      await staffService.deleteStaff(tenantId, staffId);
      res.status(200).json({ status: 1, message: "Staff member deleted and profile image removed" });
    } else {
      res.status(404).json({ error: "Staff member not found" });
    }
  } catch (error: any) {
    handleError(error, res);
  }
};
