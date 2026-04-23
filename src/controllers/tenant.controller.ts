import type { Request, Response } from "express";
import * as tenantService from "../services/tenant.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import { CreateSubscriptionSignupSchema, PatchTenantMeSchema, SetDesignatedBuyerSchema } from "../validation/schemas.js";
import { createSubscriptionSignupSession } from "../services/stripe.service.js";
import { uploadToS3, deleteFromS3 } from "../utils/s3.js";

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
    error.code === "P2025" ||
    error.code === "P2003"
  ) {
    const status = error.message?.includes("Access denied") ? 403 : 404;
    return res.status(status).json({ error: error.message || "Resource not found" });
  }

  // Handle specific business errors (like duplicate email)
  if (error instanceof Error && !error.name.includes("Prisma")) {
    return res.status(400).json({ error: error.message });
  }

  if (error.code === "P2002") {
    return res.status(400).json({ error: "Record already exists with this unique value." });
  }

  console.error("[Tenant Error]:", error);
  res.status(500).json({ error: "Internal server error" });
};

// ─────────────────────────────────────────────
// Handlers
// ─────────────────────────────────────────────

export const createTenant = async (req: Request, res: Response) => {
  try {
    const data = CreateSubscriptionSignupSchema.parse(req.body);
    const session = await createSubscriptionSignupSession(data);
    res.status(200).json({ 
      message: "Subscription session created. Please complete payment to activate your account.",
      url: session.url 
    });
  } catch (error: any) {
    handleError(error, res);
  }
};

export const getTenants = async (req: Request, res: Response) => {
  try {
    const tenants = await tenantService.getTenants();
    // Strip passwords from all tenants
    const safeTenants = tenants.map(t => {
      const { password: _, ...rest } = t as any;
      return rest;
    });
    res.status(200).json(safeTenants);
  } catch (error: any) {
    handleError(error, res);
  }
};

export const getTenantById = async (req: Request, res: Response) => {
  try {
    const id = (req.params.id as string) || req.user?.id;
    if (!id || !isValidUUID(id)) {
      return res.status(400).json({ error: "Invalid or missing tenant ID" });
    }
    const tenant = await tenantService.getTenantById(id);
    if (!tenant) {
      return res.status(404).json({ error: "Tenant not found" });
    }
    const { password: _, ...safeTenant } = tenant as any;
    res.status(200).json(safeTenant);
  } catch (error: any) {
    handleError(error, res);
  }
};

export const patchTenantMe = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId || !isValidUUID(tenantId)) {
      return res.status(401).json({ error: "Unable to resolve tenant" });
    }

    const data = PatchTenantMeSchema.parse(req.body);

    const existing = await tenantService.getTenantById(tenantId);
    if (!existing) return res.status(404).json({ error: "Tenant not found" });

    let profile_image = existing.profile_image;
    if (req.file) {
      if (existing.profile_image) {
        await deleteFromS3(existing.profile_image);
      }
      profile_image = await uploadToS3({
        tenantId,
        module: "profiles",
        file: req.file,
      });
    }

    const tenant = await tenantService.updateTenantProfile(tenantId, {
      ...data,
      ...(profile_image !== existing.profile_image ? { profile_image } : {}),
    });
    const { password: _, ...safeTenant } = tenant as any;
    res.status(200).json(safeTenant);
  } catch (error: any) {
    handleError(error, res);
  }
};

export const updateTenantSubscription = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    if (!id || !isValidUUID(id)) {
      return res.status(400).json({ error: "Invalid tenant ID format" });
    }

    const { status } = req.body;
    if (!["active", "trialling", "expired"].includes(status)) {
      return res.status(400).json({ error: "Invalid subscription status" });
    }
    
    const tenant = await tenantService.updateTenantSubscription(id, status as any);
    const { password: _, ...safeTenant } = tenant as any;
    res.status(200).json(safeTenant);
  } catch (error: any) {
    handleError(error, res);
  }
};

export const paySubscription = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    if (!id || !isValidUUID(id)) {
      return res.status(400).json({ error: "Invalid tenant ID format" });
    }

    const { amount } = req.body;
    if (typeof amount !== 'number' || amount <= 0) {
      return res.status(400).json({ error: "Invalid amount. Must be a positive number." });
    }
    
    const tenant = await tenantService.paySubscription(id, amount);
    const { password: _, ...safeTenant } = tenant as any;
    res.status(200).json({
      message: "Payment successful. Subscription is now active.",
      tenant: safeTenant
    });
  } catch (error: any) {
    handleError(error, res);
  }
};

// ─────────────────────────────────────────────
// Designated Buyer
// ─────────────────────────────────────────────

export const setDesignatedBuyer = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const { buyer_id } = SetDesignatedBuyerSchema.parse(req.body);
    const tenant = await tenantService.setDesignatedBuyer(tenantId, buyer_id);
    const { password: _, ...safeTenant } = tenant as any;
    res.status(200).json(safeTenant);
  } catch (error: any) {
    handleError(error, res);
  }
};

export const getDesignatedBuyer = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const buyer = await tenantService.getDesignatedBuyer(tenantId);
    if (!buyer) return res.status(404).json({ error: "No designated buyer set." });
    res.status(200).json(buyer);
  } catch (error: any) {
    handleError(error, res);
  }
};

export const deleteTenant = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId || !isValidUUID(tenantId)) {
      return res.status(401).json({ error: "Unable to resolve tenant" });
    }

    await tenantService.deleteTenant(tenantId);
    res.status(200).json({ status: 1, message: "Subscriber account and all data deleted successfully" });
  } catch (error: any) {
    handleError(error, res);
  }
};
