import { Router } from "express";
import { authenticate, requireRole, requireSubscription } from "../middleware/auth.middleware.js";
import { requireFeature } from "../middleware/feature.middleware.js";
import * as docSignController from "../controllers/docsign.controller.js";
import { singleUpload } from "../middleware/upload.js";

const router = Router();

// ---------------------------------------------------
// External Public Endpoints (Token-based)
// ---------------------------------------------------
// These remain public but are tied to a secure token
router.get("/external/:token", docSignController.handleGetExternalSignerDocSignById);
router.post("/external/:token", singleUpload, docSignController.handleUploadExternalSignedDocSign);

// Authenticated Routes
router.use(authenticate);
router.use(requireSubscription);

// Global Feature Check for authenticated DocSign routes
router.use(requireFeature("E_SIGN"));

// ---------------------------------------------------
// Tenant Administration (Prepare & Assign)
// ---------------------------------------------------
// ONLY the Tenant role can manage documents and templates
router.get("/tenant", requireRole("tenant"), docSignController.handleGetAllForTenant);
router.post("/tenant", requireRole("tenant"), singleUpload, docSignController.handleCreateDocSign);

// Templates & Groups (Admin Only) - MUST be defined before /tenant/:id
router.get("/tenant/templates", requireRole("tenant"), docSignController.handleGetAllTemplates);
router.post("/tenant/templates", requireRole("tenant"), singleUpload, docSignController.handleCreateTemplate);
router.delete("/tenant/templates/:id", requireRole("tenant"), docSignController.handleDeleteTemplate);

router.get("/tenant/groups", requireRole("tenant"), docSignController.handleGetAllGroups);
router.post("/tenant/groups", requireRole("tenant"), docSignController.handleCreateGroup);
router.delete("/tenant/groups/:id", requireRole("tenant"), docSignController.handleDeleteGroup);

// Parameterized Document Routes
router.get("/tenant/:id", requireRole("tenant"), docSignController.handleGetByIdForTenant);
router.delete("/tenant/:id", requireRole("tenant"), docSignController.handleDeleteDocSign);
router.put("/tenant/:id/assign", requireRole("tenant"), docSignController.handleAssignDocSign);

// ---------------------------------------------------
// Signer Endpoints (Staff & Buyers)
// ---------------------------------------------------
// Staff and Buyers can only see and sign documents assigned to them
router.get("/signer", requireRole("staff", "buyer"), docSignController.handleGetSignerDocSigns);
router.get("/signer/:id", requireRole("staff", "buyer"), docSignController.handleGetSignerDocSignById);
router.post("/signer/:id", requireRole("staff", "buyer"), singleUpload, docSignController.handleUploadSignedDocSign);

export default router;
