import { Router } from "express";
import tenantRoutes from "./tenant.routes.js";
import sectorRoutes from "./sector.routes.js";
import authRoutes from "./auth.routes.js";
import appraisalRoutes from "./appraisal.routes.js";
import buyerRoutes from "./buyer.routes.js";
import offerRoutes from "./offer.routes.js";
import inviteRoutes from "./invitation.routes.js";
import trainingRoutes from "./training.routes.js";
import documentRoutes from "./document.routes.js";
import docSignRoutes from "./docsign.routes.js";
import chatRoutes from "./chat.routes.js";
import meetingRoutes from "./meeting.routes.js";
import xeroRoutes from "./xero.routes.js";
import invoiceRoutes from "./invoice.routes.js";
import stripeRoutes from "./stripe.routes.js";

const router = Router();

// Public routes
router.use("/auth", authRoutes);
router.use("/sectors", sectorRoutes);
router.use("/invites", inviteRoutes);

// Routes with mixed public/protected (handled internally)
router.use("/tenants", tenantRoutes);
router.use("/buyer", buyerRoutes);

// Fully protected routes (middleware applied in route files)
router.use("/appraisals", appraisalRoutes);
router.use("/offers", offerRoutes);
router.use("/training", trainingRoutes);
router.use("/documents", documentRoutes);
router.use("/docsign", docSignRoutes);
router.use("/chat", chatRoutes);
router.use("/meetings", meetingRoutes);
router.use("/xero", xeroRoutes);
router.use("/billing", invoiceRoutes);
router.use("/stripe", stripeRoutes);

export default router;

