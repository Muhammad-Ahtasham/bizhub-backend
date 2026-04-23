import { Router } from "express";
import { authenticate, requireSubscription } from "../middleware/auth.middleware.js";
import { requireFeature } from "../middleware/feature.middleware.js";
import * as ctrl from "../controllers/leave.controller.js";

const router = Router();

router.use(authenticate, requireSubscription, requireFeature("ANNUAL_LEAVE"));

router.get("/balance", ctrl.getBalance);
router.patch("/balance/:staffId", ctrl.setBalance);

router.post("/requests", ctrl.createRequest);
router.get("/requests", ctrl.listRequests);
router.patch("/requests/:requestId/review", ctrl.reviewRequest);

export default router;
