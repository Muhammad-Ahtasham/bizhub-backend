import { Router } from "express";
import {
  authenticate,
  requireSubscription,
  requireRole,
} from "../middleware/auth.middleware.js";
import { requireFeature } from "../middleware/feature.middleware.js";
import { FeatureEnum } from "../generated/prisma/enums.js";
import * as invoiceController from "../controllers/invoice.controller.js";
import { singleUpload } from "../middleware/upload.js";
import * as invoiceAttachmentController from "../controllers/invoice-attachment.controller.js";

const router = Router();

router.use(authenticate);
router.use(requireSubscription);

// ─── Contacts & Setup ───
router.get("/contacts", requireFeature(FeatureEnum.INVOICING), invoiceController.listContacts);
router.post("/contacts/sync", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), invoiceController.syncContacts);
router.post("/contacts", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), invoiceController.createContact);
router.delete(
  "/contacts/:contactId",
  requireFeature(FeatureEnum.INVOICING),
  requireRole("tenant", "staff"),
  invoiceController.deleteContact
);
router.get("/accounts", requireFeature(FeatureEnum.INVOICING), invoiceController.listAccounts);
router.get("/tracking", requireFeature(FeatureEnum.INVOICING), invoiceController.listTracking);
router.get("/currencies", requireFeature(FeatureEnum.INVOICING), invoiceController.listXeroCurrencies);
router.post("/currencies", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), invoiceController.addXeroCurrency);
router.post("/xero/disconnect", requireFeature(FeatureEnum.INVOICING), requireRole("tenant"), invoiceController.disconnectXero);

// ─── Bank Details ───
router.get("/bank-details", requireFeature(FeatureEnum.INVOICING), requireRole("tenant"), invoiceController.getBankDetails);
router.post("/bank-details", requireFeature(FeatureEnum.INVOICING), requireRole("tenant"), invoiceController.updateBankDetails);
router.patch("/bank-details", requireFeature(FeatureEnum.INVOICING), requireRole("tenant"), invoiceController.updateBankDetails);
router.delete("/bank-details", requireFeature(FeatureEnum.INVOICING), requireRole("tenant"), invoiceController.deleteBankDetails);

// ─── Buyer's own invoices ───
router.get("/invoices/my", invoiceController.listMyInvoices);

// ─── Invoices ───
router.get("/invoices", requireFeature(FeatureEnum.INVOICING), invoiceController.listInvoices);
router.post("/invoices", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), invoiceController.createInvoice);
router.get("/invoices/:id", invoiceController.getInvoiceDetails);
router.patch(
  "/invoices/:id/status",
  requireFeature(FeatureEnum.INVOICING),
  requireRole("tenant", "staff"),
  invoiceController.patchInvoiceStatus
);
router.patch("/invoices/:id", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), invoiceController.updateInvoice);
router.delete(
  "/invoices/:id",
  requireFeature(FeatureEnum.INVOICING),
  requireRole("tenant", "staff"),
  invoiceController.deleteInvoice
);
router.post("/invoices/:id/approve", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), invoiceController.approveInvoice);
router.post("/invoices/:id/void", requireFeature(FeatureEnum.INVOICING), requireRole("tenant"), invoiceController.voidInvoice);
router.post("/invoices/:id/send", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), invoiceController.sendInvoiceEmail);
router.post("/invoices/:id/mark-paid", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), invoiceController.markAsPaid);
router.get("/invoices/:id/pdf", invoiceController.getInvoicePdf);

// ─── Attachments ───
router.post("/invoices/:id/attachments", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), singleUpload, invoiceAttachmentController.uploadAttachment);
router.get("/invoices/:id/attachments", requireFeature(FeatureEnum.INVOICING), requireRole("tenant", "staff"), invoiceAttachmentController.listAttachments);
router.delete("/invoices/:id/attachments/:attachmentId", requireFeature(FeatureEnum.INVOICING), requireRole("tenant"), invoiceAttachmentController.deleteAttachment);

export default router;
