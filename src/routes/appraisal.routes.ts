import { Router } from "express";
import { authenticate, requireSubscription } from "../middleware/auth.middleware.js";
import { requireFeature } from "../middleware/feature.middleware.js";
import { FeatureEnum } from "../generated/prisma/enums.js";
import * as ctrl from "../controllers/appraisal.controller.js";
import { multiUpload, multiUploadAppraisalPhotos } from "../middleware/upload.js";

const router = Router();

// Auth + subscription; staff must have APPRAISAL_DASHBOARD in accessible_features (tenants bypass; buyers unchanged)
router.use(authenticate, requireSubscription);
router.use(requireFeature(FeatureEnum.APPRAISAL_DASHBOARD));

// CRUD
router.post("/", ctrl.createAppraisal);
router.get("/", ctrl.getAppraisals);
router.get("/:id", ctrl.getAppraisalById);
router.patch("/:id", ctrl.editAppraisal);
router.delete("/:id", ctrl.deleteAppraisal);

// Photos
router.post("/:id/photos", multiUploadAppraisalPhotos, ctrl.uploadPhotos);

// State transitions
router.post("/:id/submit", ctrl.submitAppraisal);
router.post("/:id/request-edits", ctrl.requestEdits);
router.post("/:id/finalize", ctrl.finalizeAppraisal);

// PDF download
router.get("/:id/pdf", ctrl.downloadPdf);

export default router;
