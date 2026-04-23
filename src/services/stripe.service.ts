import Stripe from "stripe";
import { prisma } from "../prisma.js";
import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import type { CreateSubscriptionSignupInput } from "../validation/schemas.js";

const LOG_FILE = path.join(process.cwd(), "stripe_debug.log");

function logDebug(message: string, data?: any) {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] ${message} ${data ? JSON.stringify(data, null, 2) : ""}\n`;
  try {
    fs.appendFileSync(LOG_FILE, logMessage);
  } catch (err) {
    console.error("Failed to write to log file:", err);
  }
  console.log(message, data || "");
}

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

const getStripeClient = (): Stripe => {
  if (!stripeSecretKey) throw new Error("STRIPE_SECRET_KEY is not configured.");
  return new Stripe(stripeSecretKey);
};

interface CheckoutParams {
  amount: number;
  currency: string;
  invoiceId: string;
  invoiceNumber: string;
  customerEmail?: string | undefined;
  stripeAccountId: string;
}

/**
 * Creates a Stripe Checkout Session for an invoice payment.
 * Uses Stripe Connect so payments go to the dealership's account.
 */
export const createCheckoutSession = async (params: CheckoutParams) => {
  const stripe = getStripeClient();

  const sessionParams: Stripe.Checkout.SessionCreateParams = {
    payment_method_types: ["card"],
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: params.currency,
          product_data: {
            name: `Invoice ${params.invoiceNumber}`,
            description: `Payment for invoice ${params.invoiceNumber}`,
          },
          unit_amount: Math.round(params.amount * 100),
        },
        quantity: 1,
      },
    ],
    metadata: {
      bizhub_invoice_id: params.invoiceId,
      invoice_number: params.invoiceNumber,
    },
    success_url: `${process.env.FRONTEND_URL || "http://localhost:3000"}/api/stripe/payment-success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.FRONTEND_URL || "http://localhost:3000"}/api/stripe/payment-cancelled`,
  };
  if (params.customerEmail) sessionParams.customer_email = params.customerEmail;

  const session = await stripe.checkout.sessions.create(
    sessionParams,
    { stripeAccount: params.stripeAccountId }
  );

  return session;
};

/**
 * Creates a Stripe Checkout Session for a new tenant subscription.
 * Stores signup info in metadata for account creation after payment.
 */
export const createSubscriptionSignupSession = async (data: CreateSubscriptionSignupInput) => {
  const stripe = getStripeClient();

  // 1. Check if tenant already exists
  const existingTenant = await prisma.tenant.findUnique({ where: { email: data.email } });
  
  // If they exist and are already ACTIVE, block them (don't buy twice)
  if (existingTenant && existingTenant.subscription_status === "active") {
    throw new Error("You already have an active subscription for this account.");
  }

  // 2. Fetch Sector for Price IDs
  const sector = await prisma.sector.findUnique({ where: { id: data.sector_id } });
  if (!sector) throw new Error("Sector not found.");

  const priceId = data.interval === "monthly" ? sector.stripe_monthly_price_id : sector.stripe_yearly_price_id;
  if (!priceId) throw new Error(`Stripe price ID for ${data.interval} plan not configured in sector.`);

  // 3. Hash password (only used if this is a new tenant signup)
  const hashedPassword = bcrypt.hashSync(data.password, 10);

  // 4. Create Checkout Session
  const sessionParams: any = {
    payment_method_types: ["card"],
    mode: "subscription",
    line_items: [{ price: priceId, quantity: 1 }],
    metadata: {
      type: "tenant_signup",
      name: data.name,
      full_name: data.full_name,
      email: data.email,
      password: hashedPassword,
      phone_number: data.phone_number || "",
      sector_id: data.sector_id,
      is_renewal: existingTenant ? "true" : "false"
    },
    success_url: `${process.env.FRONTEND_URL || "http://localhost:3000"}/api/stripe/payment-success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.FRONTEND_URL || "http://localhost:3000"}/api/stripe/payment-cancelled`,
  };

  // If they already have a Customer ID, use it. Otherwise, collect email.
  if (existingTenant?.stripe_customer_id) {
    sessionParams.customer = existingTenant.stripe_customer_id;
  } else {
    sessionParams.customer_email = data.email;
  }

  return await stripe.checkout.sessions.create(sessionParams);
};

/**
 * Creates a Stripe Checkout Session for an existing tenant (Renewal).
 * Pulls name/email/customer_id from the database to simplify the process.
 */
export const createSubscriptionRenewalSession = async (tenantId: string, sectorId: string, interval: "monthly" | "yearly") => {
  const stripe = getStripeClient();

  // 1. Fetch Tenant & Sector
  const [tenant, sector] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: tenantId } }),
    prisma.sector.findUnique({ where: { id: sectorId } }),
  ]);

  if (!tenant) throw new Error("Tenant not found.");
  if (!sector) throw new Error("Sector not found.");

  // 2. Identify Price ID
  const priceId = interval === "monthly" ? sector.stripe_monthly_price_id : sector.stripe_yearly_price_id;
  if (!priceId) throw new Error(`Stripe price ID for ${interval} plan not configured in sector.`);

  // 3. Create Checkout Session linked to their existing Customer ID
  const sessionParams: any = {
    payment_method_types: ["card"],
    mode: "subscription",
    line_items: [{ price: priceId, quantity: 1 }],
    metadata: {
      type: "tenant_signup", // Uses the same provisioning logic
      is_renewal: "true",
      email: tenant.email,
      sector_id: sectorId,
    },
    success_url: `${process.env.FRONTEND_URL || "http://localhost:3000"}/api/stripe/payment-success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.FRONTEND_URL || "http://localhost:3000"}/api/stripe/payment-cancelled`,
  };

  if (tenant.stripe_customer_id) {
    sessionParams.customer = tenant.stripe_customer_id;
  } else {
    sessionParams.customer_email = tenant.email;
  }

  return await stripe.checkout.sessions.create(sessionParams);
};

/**
 * Verifies and processes a Stripe webhook event.
 * On successful payment, marks the BizHub invoice as PAID.
 */
export const handleStripeWebhook = async (rawBody: Buffer, signature: string): Promise<void> => {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) throw new Error("STRIPE_WEBHOOK_SECRET is not configured.");

  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    logDebug(`[Stripe Webhook] Signature verified successfully. Event: ${event.type}`);
  } catch (err: any) {
    logDebug(`[Stripe Webhook] Signature verification failed: ${err.message}`);
    throw err;
  }

  const eventType = event.type;
  const session = (event.data?.object || event) as Stripe.Checkout.Session;
  logDebug(`[Stripe Webhook] Processing event type: ${eventType}`);

  if (eventType === "checkout.session.completed") {
    const invoiceId = session.metadata?.bizhub_invoice_id;
    logDebug(`[Stripe Webhook] Checkout Session completed. ID: ${session.id}`);
    logDebug(`[Stripe Webhook] Full Metadata received:`, session.metadata);

    if (invoiceId) {
      await markInvoiceAsPaid(invoiceId, session.id);
    } else if (session.metadata?.type === "tenant_signup") {
      logDebug(`[Stripe Webhook] Processing new tenant signup...`);
      await processSubscriptionSignup(session);
    } else {
      logDebug(`[Stripe Webhook] WARNING: No bizhub_invoice_id or tenant_signup type found in session metadata.`);
    }
  } else if (eventType === "customer.subscription.deleted" || eventType === "customer.subscription.updated") {
    const subscription = event.data.object as Stripe.Subscription;
    await syncTenantSubscriptionStatus(subscription.id, subscription.status);
  } else {
    logDebug(`[Stripe Webhook] Ignoring event type: ${eventType}`);
  }
};

/**
 * Syncs the local tenant subscription status with the actual state in Stripe.
 */
const syncTenantSubscriptionStatus = async (subscriptionId: string, stripeStatus: string) => {
  logDebug(`[Stripe Webhook] Syncing subscription status for ${subscriptionId}: ${stripeStatus}`);

  // Map Stripe status to our DB enum: active, trialling, expired
  let dbStatus: "active" | "trialling" | "expired" = "expired";
  
  if (stripeStatus === "active") {
    dbStatus = "active";
  } else if (stripeStatus === "trialing") {
    dbStatus = "trialling";
  } else {
    // past_due, canceled, unpaid, incomplete_expired all count as expired for us
    dbStatus = "expired";
  }

  try {
    const updated = await prisma.tenant.updateMany({
      where: { stripe_subscription_id: subscriptionId },
      data: { subscription_status: dbStatus },
    });

    if (updated.count > 0) {
      logDebug(`[Stripe Webhook] SUCCESS: Status updated to ${dbStatus} for ${updated.count} tenant(s).`);
    } else {
      logDebug(`[Stripe Webhook] WARNING: No tenant found with subscription ID ${subscriptionId}`);
    }
  } catch (err: any) {
    logDebug(`[Stripe Webhook] ERROR syncing status:`, err.message);
  }
};

/**
 * Provisions a new tenant after successful subscription payment.
 */
const processSubscriptionSignup = async (session: Stripe.Checkout.Session) => {
  const meta = session.metadata;
  if (!meta) return;

  logDebug(`[Stripe Webhook] Provisioning tenant for email: ${meta.email}`);

  try {
    // Check if it's a renewal
    const existing = await prisma.tenant.findUnique({ where: { email: meta.email as string } });

    if (existing) {
      logDebug(`[Stripe Webhook] Renewal detected. Updating tenant ID: ${existing.id}`);
      await prisma.tenant.update({
        where: { id: existing.id },
        data: {
          subscription_status: "active",
          stripe_customer_id: session.customer as string,
          stripe_subscription_id: session.subscription as string,
          sector_id: meta.sector_id as string
        }
      });
    } else {
      logDebug(`[Stripe Webhook] New signup detected. Creating tenant.`);
      await prisma.tenant.create({
        data: {
          name: meta.name!,
          full_name: meta.full_name!,
          email: meta.email!,
          password: meta.password!, 
          phone_number: meta.phone_number || null,
          sector_id: meta.sector_id!,
          subscription_status: "active",
          stripe_customer_id: session.customer as string,
          stripe_subscription_id: session.subscription as string,
        },
      });
    }

    logDebug(`[Stripe Webhook] SUCCESS: Provisioning complete.`);
  } catch (err: any) {
    logDebug(`[Stripe Webhook] ERROR creating tenant:`, err.message);
    throw err;
  }
};

/**
 * Centrally updates an invoice to PAID status.
 */
export const markInvoiceAsPaid = async (invoiceId: string, sessionId: string, paymentMethod: string = "stripe") => {
  logDebug(`[Stripe] Marking invoice ${invoiceId} as PAID...`);
  try {
    const updated = await prisma.bizHubInvoice.update({
      where: { id: invoiceId },
      data: {
        status: "PAID",
        payment_method: paymentMethod,
        paid_at: new Date(),
        amount_due: 0,
        stripe_session_id: sessionId,
      },
    });
    logDebug(`[Stripe] SUCCESS: Invoice ${invoiceId} (Number: ${updated.invoice_number}) marked PAID.`);
    return updated;
  } catch (dbErr: any) {
    logDebug(`[Stripe] DATABASE ERROR: Failed to update invoice ${invoiceId}`, dbErr.message);
    throw dbErr;
  }
};

/**
 * Directly verifies a checkout session with Stripe.
 * Used as a fallback if webhooks are delayed or failing.
 */
export const verifyCheckoutSession = async (sessionId: string): Promise<{ success: boolean; invoiceId?: string; status?: string; error?: string }> => {
  const stripe = getStripeClient();
  logDebug(`[Stripe] Verifying session: ${sessionId}`);

  try {
    // 1. Retrieve the session from Stripe
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const meta = session.metadata;

    if (session.payment_status === "paid") {
      // CASE A: It's a Tenant Signup
      if (meta?.type === "tenant_signup") {
        return { success: true }; 
      }

      // CASE B: It's an Invoice Payment
      const invoiceId = meta?.bizhub_invoice_id;
      if (invoiceId) {
        const currentInvoice = await prisma.bizHubInvoice.findUnique({ where: { id: invoiceId } });
        if (currentInvoice && currentInvoice.status !== "PAID") {
          await markInvoiceAsPaid(invoiceId, sessionId);
        }
        return { success: true, invoiceId };
      }
    }

    return { success: false, status: session.payment_status };
  } catch (err: any) {
    logDebug(`[Stripe] Session verification error: ${err.message}`);
    return { success: false, error: err.message };
  }
};

/**
 * Generates a Stripe Connect onboarding link for a tenant.
 */
export const createConnectAccountLink = async (tenantId: string): Promise<string> => {
  const stripe = getStripeClient();

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) throw new Error("Tenant not found.");

  let accountId = tenant.stripe_account_id;

  if (!accountId) {
    const account = await stripe.accounts.create({
      type: "standard",
      email: tenant.email,
      metadata: { bizhub_tenant_id: tenantId },
    });
    accountId = account.id;

    await prisma.tenant.update({
      where: { id: tenantId },
      data: { stripe_account_id: accountId },
    });
  }

  const accountLink = await stripe.accountLinks.create({
    account: accountId,
    refresh_url: `${process.env.FRONTEND_URL || "http://localhost:3000"}/dashboard/settings?stripe_status=refresh`,
    return_url: `${process.env.FRONTEND_URL || "http://localhost:3000"}/dashboard/settings?stripe_status=success`,
    type: "account_onboarding",
  });

  return accountLink.url;
};

/**
 * Checks if a Stripe Connect account is fully onboarded.
 */
export const getStripeStatus = async (tenantId: string) => {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { stripe_account_id: true },
  });

  if (!tenant?.stripe_account_id) {
    return { connected: false, account_id: null };
  }

  try {
    const stripe = getStripeClient();
    const account = await stripe.accounts.retrieve(tenant.stripe_account_id);
    return {
      connected: true,
      account_id: tenant.stripe_account_id,
      charges_enabled: account.charges_enabled,
      payouts_enabled: account.payouts_enabled,
    };
  } catch {
    return { connected: false, account_id: tenant.stripe_account_id };
  }
};

/**
 * Creates a Stripe Billing Portal session for the tenant.
 * Focuses on subscription management (cancel/renew/update card).
 */
export const createCustomerPortalSession = async (tenantId: string): Promise<string> => {
  const stripe = getStripeClient();

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { stripe_customer_id: true }
  });

  if (!tenant?.stripe_customer_id) {
    throw new Error("This tenant does not have a active Stripe subscription. Please subscribe first.");
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: tenant.stripe_customer_id,
    return_url: `${process.env.FRONTEND_URL || "http://localhost:3000"}/dashboard/settings`,
  });

  return session.url;
};
