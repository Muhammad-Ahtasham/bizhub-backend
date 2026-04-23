import { Router } from "express";
import { authenticate, requireSubscription, requireRole } from "../middleware/auth.middleware.js";
import * as stripeController from "../controllers/stripe.controller.js";

const router = Router();

// Stripe Connect onboarding — requires auth
router.get("/connect", authenticate, requireSubscription, requireRole("tenant"), stripeController.connectStripe);
router.get("/status", authenticate, requireSubscription, requireRole("tenant"), stripeController.stripeStatus);
router.get("/portal", authenticate, requireRole("tenant"), stripeController.getCustomerPortal);
router.post("/renew", authenticate, requireRole("tenant"), stripeController.renewSubscription);

// Payment redirects (public)
router.get("/payment-success", stripeController.paymentSuccess);
router.get("/payment-cancelled", stripeController.paymentCancelled);

// Stripe webhook — no auth (Stripe calls this directly)
router.post("/webhooks", stripeController.stripeWebhook);

export default router;
