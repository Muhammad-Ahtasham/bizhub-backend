import { Router } from "express";
import { authenticate, requireRole, requireSubscription } from "../middleware/auth.middleware.js";
import * as tenantController from "../controllers/tenant.controller.js";
import * as staffController from "../controllers/staff.controller.js";
import * as invitationController from "../controllers/invitation.controller.js";
import * as workflowController from "../controllers/tenant-workflow.controller.js";
import { singleUpload } from "../middleware/upload.js";

const router = Router();

// --- Public: Tenant Registration (signup) ---
router.post("/", tenantController.createTenant);

// --- All below require: logged in as tenant + Active Subscription ---
router.use(authenticate, requireRole("tenant"), requireSubscription);

// Appraisal Workflow
router.get("/appraisals", workflowController.getSectorAppraisals);
router.get("/appraisals/:id", workflowController.getAppraisalById);
router.post("/appraisals/:id/offers", workflowController.createOffer);
router.post("/offers/:id/revisions", workflowController.reviseOffer);
router.post("/offers/:id/purchase", workflowController.createPurchase);
router.get("/offers", workflowController.getTenantOffers);
router.get("/offers/:id", workflowController.getTenantOfferById);
router.get("/purchases", workflowController.getTenantPurchases);
router.get("/purchases/:id", workflowController.getTenantPurchaseById);

// Invites
router.post("/invites", invitationController.createInvite);

// Staff Management
router.post("/staff", staffController.inviteStaff);
router.get("/staff", staffController.getTenantsStaff);
router.patch("/staff/:id", singleUpload, staffController.updateStaff);
router.delete("/staff/:id", staffController.deleteStaff);
router.delete("/staff/:id", staffController.deleteStaff);

// Designated Buyer
router.post("/designated-buyer", tenantController.setDesignatedBuyer);
router.get("/designated-buyer", tenantController.getDesignatedBuyer);

// Tenant self-manage
router.get("/me", tenantController.getTenantById);
router.patch("/me", singleUpload, tenantController.patchTenantMe);
router.patch("/:id/subscription", tenantController.updateTenantSubscription);
router.post("/:id/pay", tenantController.paySubscription);
router.delete("/me", tenantController.deleteTenant);

export default router;
