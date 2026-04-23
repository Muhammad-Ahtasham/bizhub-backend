import { Router } from "express";
import { authenticate, requireRole, requireSubscription } from "../middleware/auth.middleware.js";
import * as buyerController from "../controllers/buyer.controller.js";
import * as invitationController from "../controllers/invitation.controller.js";

const router = Router();

// --- Public: Buyer Signup (via invite token) ---
router.post("/signup", invitationController.signupBuyer);

// --- All below require: logged in as buyer + Active Subscription ---
router.use(authenticate, requireRole("buyer"), requireSubscription);

// Appraisals
router.get("/appraisals", buyerController.getSectorAppraisals);
router.get("/appraisals/:id", buyerController.getAppraisalById);

// Placing Offers & Revisions
router.post("/appraisals/:id/offers", buyerController.createOffer);
router.post("/offers/:id/revisions", buyerController.reviseOffer);

// Purchases
router.post("/offers/:id/purchase", buyerController.createPurchase);

// Views
router.get("/offers", buyerController.getBuyerOffers);
router.get("/offers/:id", buyerController.getBuyerOfferById);
router.get("/purchases", buyerController.getBuyerPurchases);
router.get("/purchases/:id", buyerController.getBuyerPurchaseById);

export default router;
