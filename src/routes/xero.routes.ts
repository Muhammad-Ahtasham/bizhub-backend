import { Router } from "express";
import type { Request, Response } from "express";
import { syncAll } from "../services/xero-sync.service.js";
import { authenticate, requireSubscription, requireRole } from "../middleware/auth.middleware.js";
import { requireFeature } from "../middleware/feature.middleware.js";
import { FeatureEnum } from "../generated/prisma/enums.js";
import { 
    connectXero,
    getXeroConnectUrl,
    xeroCallback, 
    testGetContacts, 
    xeroWebhook, 
    getInvoiceDetails, 
    getInvoicePdfUrl 
} from "../controllers/xero.controller.js";

const router = Router();

const xeroConnectGuards = [
  authenticate,
  requireSubscription,
  requireFeature(FeatureEnum.INVOICING),
  requireRole("tenant", "staff"),
];

router.get("/connect-url", ...xeroConnectGuards, getXeroConnectUrl);

router.get("/connect", ...xeroConnectGuards, connectXero);

// Endpoint hit by Xero after the user approves/denies access
router.get("/callback", xeroCallback);

// WEBHOOK ENDPOINT: Receives real-time updates from Xero
router.post("/webhooks", xeroWebhook);

// TEST ENDPOINT: Verify the connection by fetching real contacts
router.get("/test-contacts", testGetContacts);

// LIVE DETAILS: Fetch full invoice details without saving to DB
router.get("/invoices/:id", getInvoiceDetails);

// LIVE PDF: Fetch the online invoice link
router.get("/invoices/:id/pdf", getInvoicePdfUrl);

// MANUAL SYNC: Force a refresh of all data from Xero
router.get("/sync", async (req: Request, res: Response) => {
  try {
    const tenantId = req.query.tenant_id as string;
    if (!tenantId) return res.status(400).json({ error: "tenant_id required" });

    await syncAll(tenantId);

    res.status(200).json({ message: "Sync successful! Check your terminal for logs." });
  } catch (error: any) {
    res.status(500).json({ error: "Sync failed", details: error.message });
  }
});

export default router;
