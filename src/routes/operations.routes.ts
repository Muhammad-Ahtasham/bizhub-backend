import { Router } from "express";
import { authenticate, requireSubscription } from "../middleware/auth.middleware.js";
import { requireFeature } from "../middleware/feature.middleware.js";
import * as ctrl from "../controllers/roster-task.controller.js";

const router = Router();

router.use(authenticate, requireSubscription, requireFeature("TASK_MANAGEMENT"));

router.post("/roster-periods", ctrl.createPeriod);
router.get("/roster-periods", ctrl.listPeriods);
router.get("/roster-periods/:periodId", ctrl.getPeriod);
router.delete("/roster-periods/:periodId", ctrl.deletePeriod);
router.post("/roster-periods/:periodId/publish", ctrl.publishPeriod);
router.post("/roster-periods/:periodId/shifts", ctrl.addShift);

router.patch("/roster-shifts/:shiftId", ctrl.patchShift);
router.delete("/roster-shifts/:shiftId", ctrl.deleteShift);

router.get("/my-shifts", ctrl.myShifts);

router.post("/tasks", ctrl.createTask);
router.get("/tasks", ctrl.listTasks);
router.patch("/tasks/:taskId", ctrl.patchTask);
router.delete("/tasks/:taskId", ctrl.deleteTask);

export default router;
