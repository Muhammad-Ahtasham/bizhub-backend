import { Router } from "express";
import { authenticate, requireSubscription } from "../middleware/auth.middleware.js";
import { requireFeature } from "../middleware/feature.middleware.js";
import * as ctrl from "../controllers/time-attendance.controller.js";

const router = Router();

router.use(authenticate, requireSubscription, requireFeature("SHIFT_CHECK_IN"));

router.post("/clock-in", ctrl.clockIn);
router.post("/clock-out", ctrl.clockOut);
router.get("/status", ctrl.status);
router.get("/entries", ctrl.listEntries);
router.get("/timesheets", ctrl.timesheetReport);
router.patch("/entries/:entryId", ctrl.patchEntry);

export default router;
