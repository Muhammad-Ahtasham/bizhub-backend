import type { Request, Response } from "express";
import { createConnectAccountLink, createCustomerPortalSession, createSubscriptionRenewalSession, getStripeStatus, handleStripeWebhook, verifyCheckoutSession } from "../services/stripe.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";

export const connectStripe = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const url = await createConnectAccountLink(tenantId);
    res.status(200).json({ url });
  } catch (error: any) {
    res.status(500).json({ error: "Failed to create Stripe Connect link", details: error.message });
  }
};

export const stripeStatus = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const status = await getStripeStatus(tenantId);
    res.status(200).json(status);
  } catch (error: any) {
    res.status(500).json({ error: "Failed to get Stripe status", details: error.message });
  }
};

export const stripeWebhook = async (req: Request, res: Response) => {
  try {
    const signature = req.headers["stripe-signature"];
    if (!signature || typeof signature !== "string") {
      return res.status(400).json({ error: "Missing stripe-signature header" });
    }

    const rawBody = (req as any).rawBody as Buffer;
    if (!rawBody) {
      return res.status(400).json({ error: "Raw body missing" });
    }

    await handleStripeWebhook(rawBody, signature);
    res.status(200).json({ received: true });
  } catch (error: any) {
    console.error("Stripe Webhook Error:", error.message);
    res.status(400).json({ error: "Webhook processing failed", details: error.message });
  }
};

export const paymentSuccess = async (req: Request, res: Response) => {
  const sessionId = req.query.session_id as string;
  
  if (sessionId) {
    // Bulletproof check: Verify the session status with Stripe immediately
    await verifyCheckoutSession(sessionId);
  }

  res.status(200).send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Payment Successful | BizHub</title>
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
        <style>
            body { font-family: 'Inter', sans-serif; background: #f8fafc; margin: 0; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
            .card { background: white; padding: 3rem; border-radius: 20px; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04); text-align: center; max-width: 450px; width: 90%; }
            .icon { background: #dcfce7; color: #166534; width: 64px; height: 64px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 1.5rem; font-size: 32px; }
            h1 { color: #1e293b; margin: 0 0 1rem; font-size: 1.875rem; font-weight: 700; }
            p { color: #64748b; margin-bottom: 2rem; line-height: 1.5; }
            .btn { background: #2563eb; color: white; padding: 0.75rem 2rem; border-radius: 8px; text-decoration: none; font-weight: 600; transition: all 0.2s; display: inline-block; border: none; cursor: pointer; }
            .btn:hover { background: #1d4ed8; transform: translateY(-1px); box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.2); }
            .btn:active { transform: translateY(0); }
        </style>
    </head>
    <body>
        <div class="card">
            <div class="icon">✓</div>
            <h1>Payment Successful!</h1>
            <p>Your payment has been processed successfully. Your invoice has been marked as paid.</p>
            <button onclick="window.close()" class="btn">Close Window</button>
            <p style="margin-top: 1.5rem; font-size: 0.875rem; color: #94a3b8;">You can now return to your dashboard.</p>
        </div>
    </body>
    </html>
  `);
};

export const paymentCancelled = async (req: Request, res: Response) => {
  res.status(200).send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Payment Cancelled | BizHub</title>
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
        <style>
            body { font-family: 'Inter', sans-serif; background: #fcfcfc; margin: 0; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
            .card { background: white; padding: 3rem; border-radius: 20px; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1); text-align: center; max-width: 450px; width: 90%; border-top: 4px solid #ef4444; }
            h1 { color: #1e293b; margin: 0 0 1rem; font-size: 1.875rem; font-weight: 700; }
            p { color: #64748b; margin-bottom: 2rem; line-height: 1.5; }
            .btn { background: #64748b; color: white; padding: 0.75rem 2rem; border-radius: 8px; text-decoration: none; font-weight: 600; display: inline-block; }
        </style>
    </head>
    <body>
        <div class="card">
            <h1 style="color: #ef4444;">Payment Cancelled</h1>
            <p>No charges were made. If you had trouble paying, you can try again from the invoice link.</p>
            <button onclick="window.close()" class="btn">Close Window</button>
        </div>
    </body>
    </html>
  `);
};

export const getCustomerPortal = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const url = await createCustomerPortalSession(tenantId);
    res.status(200).json({ url });
  } catch (error: any) {
    res.status(500).json({ error: "Failed to generate billing portal link", details: error.message });
  }
};

export const renewSubscription = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const { sector_id, interval } = req.body;
    if (!sector_id || !interval) {
      return res.status(400).json({ error: "sector_id and interval are required." });
    }

    const session = await createSubscriptionRenewalSession(tenantId, sector_id, interval);
    res.status(200).json({ url: session.url });
  } catch (error: any) {
    res.status(500).json({ error: "Failed to generate renewal session", details: error.message });
  }
};
