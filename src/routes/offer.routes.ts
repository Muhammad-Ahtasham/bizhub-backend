import { Router } from "express";
import { authenticate, requireRole } from "../middleware/auth.middleware.js";
import * as offerController from "../controllers/offer.controller.js";

const router = Router();

// Only tenant (admin) can accept/decline offers
router.use(authenticate, requireRole("tenant"));

// PATCH /offers/:id/status  -> admin accepts or declines
router.patch("/:id/status", offerController.updateOfferStatus);

export default router;
