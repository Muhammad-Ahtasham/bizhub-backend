import { Router } from "express";
import * as invitationController from "../controllers/invitation.controller.js";
import * as staffController from "../controllers/staff.controller.js";

const router = Router();

// Used purely for validating the magic link when clicked from an email
router.get("/validate/:token", invitationController.validateInvite);
router.get("/validate-staff/:token", staffController.validateStaffInvite);

export default router;
