import type { Request, Response, NextFunction } from "express";
import { prisma } from "../prisma.js";
import type { FeatureEnum } from "../generated/prisma/enums.js";

/**
 * Middleware: Checks if the requesting user has the required feature enabled.
 * - Tenants always bypass (they own everything).
 * - Staff must have the feature in their `accessible_features` array.
 */
export const requireFeature = (feature: FeatureEnum) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required." });
    }

    // Tenants always have access to all features
    if (req.user.role === "tenant") {
      return next();
    }

    // Staff must have the required feature
    if (req.user.role === "staff") {
      try {
        const staff = await prisma.staff.findUnique({
          where: { id: req.user.id },
          select: { accessible_features: true, is_active: true },
        });

        if (!staff || !staff.is_active) {
          return res.status(403).json({ error: "Your account is disabled. Contact your administrator." });
        }

        const features = staff.accessible_features ?? [];
        if (!features.includes(feature)) {
          return res.status(403).json({
            error: `Access denied. Please contact your administrator to enable this feature.`,
            required_feature: feature,
            your_accessible_features: features,
            hint:
              "Tenant must PATCH /api/tenants/staff/:id with accessible_features including \"CHAT\", or use accessible_features_append: [\"CHAT\"]. Ensure the Bearer token is for that same staff user.",
          });
        }

        return next();
      } catch (error) {
        return res.status(500).json({ error: "Failed to verify feature access." });
      }
    }

    // Buyers are external participants interacting with Tenant resources.
    // Their access to a document/feature is structurally enforced by Assignments (in controllers)
    // rather than an accessible_features array toggle.
    if (req.user.role === "buyer") {
      return next();
    }

    // Other unrecognized roles fallback
    return res.status(403).json({ error: "Access denied. This feature is not available for your role." });
  };
};

/**
 * Helper: Resolves the tenant_id for the current user.
 * - If tenant → their own ID.
 * - If staff → their tenant_id from the DB.
 * - If buyer → their tenant_id from the DB.
 */
export const resolveTenantId = async (req: Request): Promise<string | null> => {
  if (!req.user) return null;

  if (req.user.role === "tenant") {
    return req.user.id;
  }

  if (req.user.role === "staff") {
    const staff = await prisma.staff.findUnique({
      where: { id: req.user.id },
      select: { tenant_id: true },
    });
    return staff?.tenant_id ?? null;
  }

  if (req.user.role === "buyer") {
    const buyer = await prisma.buyer.findUnique({
      where: { id: req.user.id },
      select: { tenant_id: true },
    });
    return buyer?.tenant_id ?? null;
  }

  return null;
};
