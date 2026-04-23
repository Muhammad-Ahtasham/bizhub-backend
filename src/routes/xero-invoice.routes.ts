import { Router } from "express";
import { 
    authenticate, 
    requireSubscription, 
    requireRole 
} from "../middleware/auth.middleware.js";
import { requireFeature } from "../middleware/feature.middleware.js";
import { FeatureEnum } from "../generated/prisma/enums.js";
import * as invoiceController from "../controllers/xero-invoice.controller.js";

const router = Router();

// Applying common middleware to all routes in this file
router.use(authenticate);
router.use(requireSubscription);

// Contacts & Setup (Read/Write)
router.get("/contacts", requireFeature(FeatureEnum.INVOICING), invoiceController.listContacts);
router.post("/contacts", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), invoiceController.createContact);
router.get("/accounts", requireFeature(FeatureEnum.INVOICING), invoiceController.listAccounts);
router.get("/tracking", requireFeature(FeatureEnum.INVOICING), invoiceController.listTracking);

// Invoices
router.get("/invoices", requireFeature(FeatureEnum.INVOICING), invoiceController.listInvoices);
router.post("/invoices", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), invoiceController.createInvoice);
router.get("/invoices/:id", invoiceController.getInvoiceDetails); // Available to Buyers too if linked
router.patch("/invoices/:id", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), invoiceController.updateInvoice);
router.post("/invoices/:id/approve", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), invoiceController.approveInvoice);
router.post("/invoices/:id/void", requireFeature(FeatureEnum.INVOICING), requireRole("tenant"), invoiceController.voidInvoice);
router.post("/invoices/:id/email", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), invoiceController.sendInvoiceEmail);
router.get("/invoices/:id/pdf", invoiceController.getInvoicePdf); // Available to Buyers too

export default router;
