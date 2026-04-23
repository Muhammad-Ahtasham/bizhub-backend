import { Router } from "express";
import { authenticate, requireSubscription } from "../middleware/auth.middleware.js";
import { requireFeature } from "../middleware/feature.middleware.js";
import * as ctrl from "../controllers/hr-personnel.controller.js";

const router = Router();

router.use(authenticate, requireSubscription, requireFeature("HR_MODULE"));

router.get("/me", ctrl.getMyHrProfile);
router.patch("/me", ctrl.patchMyHrProfile);

router.get("/personnel", ctrl.listPersonnel);
router.post("/personnel", ctrl.upsertPersonnel);
router.get("/personnel/:staffId", ctrl.getPersonnel);
router.patch("/personnel/:staffId", ctrl.patchPersonnel);
router.delete("/personnel/:staffId", ctrl.deletePersonnelRecord);

router.get("/personnel/:staffId/emergency-contacts", ctrl.listEmergency);
router.post("/personnel/:staffId/emergency-contacts", ctrl.createEmergency);
router.patch("/personnel/:staffId/emergency-contacts/:contactId", ctrl.patchEmergency);
router.delete("/personnel/:staffId/emergency-contacts/:contactId", ctrl.deleteEmergency);

router.get("/personnel/:staffId/performance-reviews", ctrl.listReviews);
router.post("/personnel/:staffId/performance-reviews", ctrl.createReview);
router.patch("/personnel/:staffId/performance-reviews/:reviewId", ctrl.patchReview);
router.delete("/personnel/:staffId/performance-reviews/:reviewId", ctrl.deleteReview);

export default router;
