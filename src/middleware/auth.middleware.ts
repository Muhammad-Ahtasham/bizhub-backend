import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { validateJWTSecret } from "../utils/validation.js";
import { resolveTenantId } from "./feature.middleware.js";
import { prisma } from "../prisma.js";

let JWT_SECRET: string;

// Validate JWT_SECRET at module load time
try {
  JWT_SECRET = validateJWTSecret();
} catch (error: any) {
  console.error(error.message);
  process.exit(1);
}

// Extend Express Request to include user
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: "tenant" | "staff" | "buyer";
        email: string;
      };
    }
  }
}

/**
 * Generates a JWT token for a given user.
 */
export const generateToken = (payload: { id: string; role: string; email: string }): string => {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "7d" });
};

/**
 * Middleware: Verifies JWT token from Authorization header.
 * Attaches user info to req.user
 */
export const authenticate = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentication required. Please provide a valid Bearer token." });
  }

  const token = authHeader.split(" ")[1];
  if (!token) {
    return res.status(401).json({ error: "Authentication required. Please provide a valid Bearer token." });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as unknown as { id: string; role: string; email: string };
    req.user = {
      id: decoded.id,
      role: decoded.role as "tenant" | "staff" | "buyer",
      email: decoded.email,
    };
    next();
  } catch (error) {
    return res.status(401).json({ error: "Invalid or expired token." });
  }
};

/**
 * Middleware: Requires an active subscription.
 * - Tenants: Blocked from POST/PUT/PATCH/DELETE if NOT active. GET is allowed.
 * - Staff & Buyers: FULLY BLOCKED if Tenant is NOT active.
 */
export const requireSubscription = async (req: Request, res: Response, next: NextFunction) => {
  if (!req.user) {
    return res.status(401).json({ error: "Authentication required." });
  }

  const tenantId = await resolveTenantId(req);
  if (!tenantId) {
    return res.status(401).json({ error: "No associated tenant found." });
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { subscription_status: true },
  });

  if (!tenant) {
    return res.status(404).json({ error: "Tenant not found." });
  }

  // If status is restricted (expired or trialling), we restrict access
  if (tenant.subscription_status === "expired" || tenant.subscription_status === "trialling") {
    // Tenants can still perform GET requests (to see billing etc)
    if (req.user.role === "tenant" && req.method === "GET") {
      return next();
    }
    
    // Everyone else is fully blocked
    const message = tenant.subscription_status === "expired" 
      ? "Subscription expired. Please renew your plan to continue."
      : "Trial period restricted. Please select a plan to continue using this platform.";

    return res.status(403).json({
      error: message,
      status: tenant.subscription_status
    });
  }

  // Active or trialling proceeds
  next();
};

/**
 * Middleware: Requires specific role(s).
 * Must be used AFTER authenticate middleware.
 */
export const requireRole = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required." });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        error: `Access denied. This action requires one of these roles: ${roles.join(", ")}` 
      });
    }
    next();
  };
};
