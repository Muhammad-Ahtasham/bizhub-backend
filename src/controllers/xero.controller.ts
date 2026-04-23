import type { Request, Response } from "express";
import { 
    buildXeroAuthUrl, 
    handleCallback, 
    fetchInvoiceLiveDetails, 
    fetchOnlineInvoiceUrl 
} from "../services/xero.service.js";
import { prisma } from "../prisma.js";
import { syncAll, syncInvoices, syncBizHubInvoices } from "../services/xero-sync.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import crypto from "crypto";

/**
 * SPA / mobile: call with Authorization Bearer, then window.location.href = authUrl.
 * (Full-page navigations cannot send custom headers, so JSON + client redirect is required.)
 */
export const getXeroConnectUrl = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);

    if (!tenantId) {
      return res.status(401).json({ error: "Unauthorized: Tenant ID missing" });
    }

    const authUrl = buildXeroAuthUrl(tenantId);
    res.status(200).json({ authUrl });
  } catch (error: any) {
    res.status(500).json({ error: "Failed to generate Xero connection URL", details: error.message });
  }
};

/** Same as connect-url but responds with HTTP redirect (e.g. Postman, server-driven flows). */
export const connectXero = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);

    if (!tenantId) {
      return res.status(401).json({ error: "Unauthorized: Tenant ID missing" });
    }

    const authUrl = buildXeroAuthUrl(tenantId);
    res.redirect(authUrl);
  } catch (error: any) {
    res.status(500).json({ error: "Failed to generate Xero connection URL", details: error.message });
  }
};

export const xeroCallback = async (req: Request, res: Response) => {
  try {
    // The state parameter contains exactly the tenantId we sent above
    const tenantId = req.query.state as string;
    const code = req.query.code;

    if (!tenantId) {
      return res.status(400).send("State/Tenant ID missing from callback");
    }

    if (!code) {
      return res.status(400).send("Authorization code missing");
    }

    // Reconstruct the full callback URL requested by xero-node
    const host = req.get('host');
    const protocol = req.protocol || 'http';
    const reqUrl = `${protocol}://${host}${req.originalUrl}`;

    const { tokenSet, xeroTenantId, xeroUserProfile } = await handleCallback(reqUrl, tenantId);

    // Calculate expiry (xero tokens typically expire in 30 mins)
    const expiresAt = new Date(Date.now() + ((tokenSet.expires_in || 1800) * 1000));

    // Save tokens and profile against the Bizhub Tenant
    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        xero_access_token: tokenSet.access_token ?? null,
        xero_refresh_token: tokenSet.refresh_token ?? null,
        xero_tenant_id: xeroTenantId,
        xero_token_expiry: expiresAt,
        xero_user_name: xeroUserProfile?.name || null,
        xero_user_email: xeroUserProfile?.email || null,
      }
    });

    // TRIGGER AUTOMATIC INITIAL SYNC (Background)
    syncAll(tenantId).catch((err: any) => console.error("Initial Sync Trigger Failed:", err.message));


    // Log success for the backend developer (no frontend yet)
    console.log(`✅ Xero Connected Successfully for Tenant: ${tenantId}`);
    console.log(`Xero Tenant ID: ${xeroTenantId}`);
    console.log(`Token expires at: ${expiresAt.toISOString()}`);

    // Send the user back to the Bizhub settings or dashboard page
    res.redirect(`${process.env.FRONTEND_URL || "http://localhost:3000"}/dashboard/settings?xero_status=success`);
  } catch (error: any) {
    console.error("❌ Xero Callback Error:", error.message);
    res.redirect(`${process.env.FRONTEND_URL || "http://localhost:3000"}/dashboard/settings?xero_status=failed`);
  }
};

/**
 * TEST ENDPOINT: Fetch contacts to verify the connection works
 */
export const testGetContacts = async (req: Request, res: Response) => {
  try {
    const tenantId = req.query.tenant_id as string;
    if (!tenantId) return res.status(400).json({ error: "tenant_id query parameter is required" });

    // Fetch from our local synced table instead of live fetch for verification
    const contacts = await prisma.xeroContact.findMany({
      where: { tenant_id: tenantId },
      take: 5
    });

    res.status(200).json({
      message: "Successfully fetched contacts from local database (synced from Xero)!",
      count: contacts?.length || 0,
      contacts: contacts // Return first 5 for preview
    });
  } catch (error: any) {
    console.error("Test Fetch Contacts Error:", error.message);
    res.status(500).json({ error: "Failed to fetch contacts", details: error.message });
  }
};

/**
 * WEBHOOK ENDPOINT: Receives real-time updates from Xero
 */
export const xeroWebhook = async (req: Request, res: Response) => {
  try {
    const signatureHeader = req.headers["x-xero-signature"];
    const xeroSignature = Array.isArray(signatureHeader) ? signatureHeader[0] : (signatureHeader as string);
    const webhookKey = process.env.XERO_WEBHOOK_KEY;

    if (!webhookKey) {
      console.error("❌ XERO_WEBHOOK_KEY is missing in .env");
      return res.status(500).send("Webhook key missing");
    }

    // 1. Verify Signature
    const rawBody = (req as any).rawBody;
    
    if (!rawBody) {
      console.error("❌ Raw body missing - check express.json setup");
      return res.status(500).send("Internal server error");
    }

    const hash = crypto
      .createHmac("sha256", webhookKey)
      .update(rawBody)
      .digest("base64");

    if (hash !== xeroSignature) {
      console.warn("⚠️ Webhook Signature mismatch. This is EXPECTED if Xero is testing us!");
      return res.status(401).send("Invalid signature");
    }

    // 2. Process Events
    const events = req.body.events || [];
    console.log(`✅ Xero Webhook Verified & Received: ${events.length} events`);

    for (const event of events) {
      const xeroTenantId = event.tenantId;
      const resourceType = event.eventCategory; // e.g., "CONTACT" or "INVOICE"

      // Find the Bizhub tenant matching this Xero Tenant ID
      const payloadString = (event as any).parts?.[1];
      if (payloadString) {
        const decodedPayload = JSON.parse(Buffer.from(payloadString, "base64").toString());
        // Logic for handling decoded payload if needed
      }
      const tenant = await prisma.tenant.findFirst({
        where: { xero_tenant_id: xeroTenantId }
      });

      if (tenant) {
        console.log(`🔄 Auto-refreshing ${resourceType} for Tenant: ${tenant.name}`);
        
        // OPTIMIZATION: If it's an invoice, we only need to sync invoices
        if (resourceType === "INVOICE") {
            syncInvoices(tenant.id).catch((err: any) => console.error("Webhook Invoice Sync Error:", err.message));
            // Also sync our BizHub-specific invoices to update our status cache
            syncBizHubInvoices(tenant.id).catch((err: any) => console.error("Webhook BizHub Invoice Sync Error:", err.message));
        } else {
            syncAll(tenant.id).catch((err: any) => console.error("Webhook Sync Error:", err.message));
        }
      }
    }

    // 3. Always respond with 200 OK to Xero
    res.status(200).send();
  } catch (error: any) {
    console.error("Webhook Processing Error:", error.message);
    res.status(500).send();
  }
};

/**
 * GET LIVE INVOICE DETAILS (No DB storage as per strategy)
 */
export const getInvoiceDetails = async (req: Request, res: Response) => {
    try {
        const { id: xeroInvoiceId } = req.params;
        const tenantId = req.query.tenant_id as string;
        if (!tenantId || !xeroInvoiceId) return res.status(400).json({ error: "tenant_id and xeroInvoiceId required" });

        const details = await fetchInvoiceLiveDetails(tenantId, xeroInvoiceId as string);
        res.status(200).json(details);
    } catch (error: any) {
        res.status(500).json({ error: "Failed to fetch live invoice details", details: error.message });
    }
};

/**
 * GET ONLINE INVOICE URL (Live PDF link)
 */
export const getInvoicePdfUrl = async (req: Request, res: Response) => {
    try {
        const { id: xeroInvoiceId } = req.params;
        const tenantId = req.query.tenant_id as string;
        if (!tenantId || !xeroInvoiceId) return res.status(400).json({ error: "tenant_id and xeroInvoiceId required" });

        const url = await fetchOnlineInvoiceUrl(tenantId, xeroInvoiceId as string);
        res.status(200).json({ onlineInvoiceUrl: url });
    } catch (error: any) {
        res.status(500).json({ error: "Failed to fetch online invoice URL", details: error.message });
    }
};
