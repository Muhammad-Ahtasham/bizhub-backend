import { prisma } from "../prisma.js";
import {
  createInvoiceInXero,
  updateInvoiceInXero,
  voidInvoiceInXero,
  sendInvoiceEmailViaXero,
  createContactInXero,
  archiveContactInXero,
  fetchInvoiceLiveDetails,
  fetchOnlineInvoiceUrl,
  fetchInvoicePdfBuffer,
} from "./xero.service.js";
import { generateInvoicePdf } from "./invoice-pdf.service.js";
import { sendInvoiceEmail as sendInvoiceEmailViaSMTP } from "../utils/mailer.js";
import { createCheckoutSession, getStripeStatus } from "./stripe.service.js";
import { deleteFromS3, getPresignedDownloadUrl } from "../utils/s3.js";
import type { BizHubInvoice } from "../generated/prisma/client.js";
import type { BizHubInvoiceStatusEnum } from "../generated/prisma/enums.js";

/** Presigned link in invoice emails (private buckets). AWS SigV4 requires expiry strictly under 7 days. */
const INVOICE_EMAIL_PDF_PRESIGN_SECS = 7 * 24 * 60 * 60 - 60; // 6d 23h 59m — under the 1-week limit
/** Presigned link from GET .../pdf API. */
const INVOICE_API_PDF_PRESIGN_SECS = 60 * 60;

/** Validation / wrong input — maps to HTTP 400 from invoice controller */
export class InvoiceClientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvoiceClientError";
  }
}

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

export interface LineItem {
  description: string;
  quantity: number;
  unit_price: number;
  tax_amount?: number | undefined;
  line_total: number;
  account_code?: string | undefined;
  item_code?: string | undefined;
  discount_rate?: number | undefined;
  tracking?: Array<{ name: string; option: string }> | undefined;
}

interface CreateInvoicePayload {
  buyer_id?: string | undefined;
  xero_contact_id?: string | undefined;
  external_name?: string | undefined;
  external_email?: string | undefined;
  line_items: LineItem[];
  date?: string | undefined;
  due_date?: string | undefined;
  reference?: string | undefined;
  currency_code?: string | undefined;
  type?: string | undefined;
  accept_card_payment?: boolean | undefined;
  accept_bank_transfer?: boolean | undefined;
  fulfillment_path?: "xero" | "native";
  line_amount_types?: "Exclusive" | "Inclusive" | "NoTax";
  include_bank_details?: boolean;
  /** Native: opt-in immediate SMTP send on create (otherwise stay DRAFT for PATCH then POST /send). */
  send_email_on_create?: boolean;
}

interface InvoiceFilters {
  status?: string | undefined;
  fulfillment_path?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  search?: string | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

const isXeroConnected = (tenant: { xero_tenant_id: string | null; xero_refresh_token: string | null }): boolean => {
  return !!(tenant.xero_tenant_id && tenant.xero_refresh_token);
};

const mapXeroStatusToBizHub = (xeroStatus: string): BizHubInvoiceStatusEnum => {
  const map: Record<string, BizHubInvoiceStatusEnum> = {
    DRAFT: "DRAFT",
    SUBMITTED: "SUBMITTED",
    AUTHORISED: "AUTHORISED",
    PAID: "PAID",
    VOIDED: "VOIDED",
    DELETED: "DELETED",
  };
  return map[xeroStatus.toUpperCase()] || "DRAFT";
};

/** Status values Xero accepts on invoice update (not SENT/OVERDUE — those are BizHub-only labels). */
const XERO_INVOICE_STATUS_UPDATE = new Set<string>(["DRAFT", "SUBMITTED", "AUTHORISED", "VOIDED", "DELETED"]);

const statusTransitionAllowed = (
  from: BizHubInvoiceStatusEnum,
  to: BizHubInvoiceStatusEnum,
  isXeroBacked: boolean
): boolean => {
  if (from === to) return true;
  const xero: Record<BizHubInvoiceStatusEnum, Set<BizHubInvoiceStatusEnum>> = {
    DRAFT: new Set(["SUBMITTED", "AUTHORISED", "DELETED"]),
    SUBMITTED: new Set(["DRAFT", "AUTHORISED", "DELETED"]),
    AUTHORISED: new Set(["VOIDED"]),
    SENT: new Set(["VOIDED"]),
    OVERDUE: new Set(["VOIDED"]),
    PAID: new Set(),
    VOIDED: new Set(),
    DELETED: new Set(),
  };
  const native: Record<BizHubInvoiceStatusEnum, Set<BizHubInvoiceStatusEnum>> = {
    DRAFT: new Set(["SUBMITTED", "AUTHORISED", "VOIDED", "DELETED"]),
    SUBMITTED: new Set(["DRAFT", "AUTHORISED", "VOIDED", "DELETED"]),
    AUTHORISED: new Set(["SENT", "VOIDED", "OVERDUE", "DELETED"]),
    SENT: new Set(["VOIDED", "OVERDUE"]),
    OVERDUE: new Set(["SENT", "VOIDED"]),
    PAID: new Set(),
    VOIDED: new Set(),
    DELETED: new Set(),
  };
  const table = isXeroBacked ? xero : native;
  return table[from]?.has(to) ?? false;
};

const getNextInvoiceNumber = async (tenantId: string): Promise<string> => {
  const updated = await prisma.tenant.update({
    where: { id: tenantId },
    data: { invoice_counter: { increment: 1 } },
    select: { invoice_counter: true },
  });
  return `BH-${updated.invoice_counter}`;
};

const calculateTotals = (lineItems: LineItem[]) => {
  let subTotal = 0;
  let totalTax = 0;
  for (const item of lineItems) {
    subTotal += item.quantity * item.unit_price;
    totalTax += item.tax_amount ?? 0;
  }
  const total = subTotal + totalTax;
  return { subTotal, totalTax, total };
};

const getBankDetailsForTenant = async (tenantId: string) => {
  return prisma.bankDetails.findUnique({
    where: { tenant_id: tenantId },
  });
};

/** Native only: build PDF, upload to S3 (tries public-read unless S3_INVOICE_PDF_PUBLIC_READ=false), set pdf_url. */
const regenerateNativeInvoicePdfInS3 = async (tenantId: string, invoice: BizHubInvoice) => {
  if (invoice.fulfillment_path !== "native") return invoice;

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) throw new Error("Tenant not found.");

  const bankDetails = await getBankDetailsForTenant(tenantId);
  if (invoice.pdf_url) await deleteFromS3(invoice.pdf_url);

  const tryPublic =
    typeof process.env.S3_INVOICE_PDF_PUBLIC_READ === "string"
      ? process.env.S3_INVOICE_PDF_PUBLIC_READ !== "false"
      : true;

  const pdfUrl = await generateInvoicePdf(
    {
      invoiceNumber: invoice.bizhub_invoice_no || invoice.invoice_number || "BH-0000",
      tenantName: tenant.name || tenant.full_name,
      tenantEmail: tenant.email,
      tenantPhone: tenant.phone_number,
      contactName: invoice.contact_name || "Unknown",
      contactEmail: invoice.external_email,
      lineItems:
        (invoice.line_items as unknown as Parameters<typeof generateInvoicePdf>[0]["lineItems"]) || [],
      subTotal: Number(invoice.sub_total),
      totalTax: Number(invoice.total_tax),
      total: Number(invoice.total),
      currencyCode: invoice.currency_code,
      date: invoice.date || new Date(),
      dueDate: invoice.due_date || new Date(),
      reference: invoice.reference ?? null,
      bankName: bankDetails?.bank_name ?? null,
      bankBsb: bankDetails?.bank_bsb ?? null,
      bankAccountNo: bankDetails?.bank_account_no ?? null,
      bankAccountName: bankDetails?.bank_account_name ?? null,
      tenantId: tenant.id,
    },
    { publicRead: tryPublic }
  );

  return prisma.bizHubInvoice.update({
    where: { id: invoice.id },
    data: { pdf_url: pdfUrl },
  });
};

const presignS3UrlForEmail = async (storedUrl: string, downloadFileName: string) => {
  const r = await getPresignedDownloadUrl(storedUrl, {
    expiresInSeconds: INVOICE_EMAIL_PDF_PRESIGN_SECS,
    downloadFileName,
  });
  return r.download_url;
};

/**
 * Find existing Xero contact by email, or create a new one.
 * Xero itself deduplicates by email, so even if we call create
 * it returns the existing contact when email matches.
 */
const resolveOrCreateXeroContact = async (
  tenantId: string,
  recipient: { xero_contact_id: string }
) => {
  const cid = recipient.xero_contact_id.trim();
  if (!cid) throw new InvoiceClientError("xero_contact_id cannot be empty.");

  const cached = await prisma.xeroContact.findFirst({
    where: { tenant_id: tenantId, xero_contact_id: cid },
  });

  if (!cached) {
    throw new InvoiceClientError(`Xero contact with ID "${cid}" is not synced with BizHub.`);
  }

  return { contactID: cached.xero_contact_id, name: cached.name, email: cached.email };
};

// ─────────────────────────────────────────────
// CREATE — Smart Fulfillment
// ─────────────────────────────────────────────

export const createInvoice = async (
  tenantId: string,
  creatorId: string,
  creatorRole: string,
  payload: CreateInvoicePayload
) => {
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) throw new Error("Tenant not found.");

  const { subTotal, totalTax, total } = calculateTotals(payload.line_items);

  // 1. XERO PATH (Strict xero_contact_id)
  if (payload.fulfillment_path === "xero") {
    if (!isXeroConnected(tenant)) {
      throw new InvoiceClientError("Xero is not connected. Please connect Xero first.");
    }
    if (!payload.xero_contact_id) {
      throw new InvoiceClientError("xero_contact_id is mandatory for Xero invoices.");
    }

    // Resolve contact info from cache for DB recording
    const cached = await prisma.xeroContact.findFirst({
      where: { tenant_id: tenantId, xero_contact_id: payload.xero_contact_id },
    });
    if (!cached) {
      throw new InvoiceClientError(`Xero contact with ID ${payload.xero_contact_id} not found.`);
    }

    return createViaXero(
      tenant,
      creatorId,
      creatorRole,
      payload,
      cached.name,
      cached.email,
      null, // buyer_id prohibited for xero
      subTotal,
      totalTax,
      total
    );
  }

  // 2. NATIVE PATH (Strict guest email/name)
  // Note: Even if fulfillment_path is missing, we default to native if Xero isn't connected
  // but if the user didn't specify, we follow the "native" requirements if no Xero info is present.
  
  const isNative = payload.fulfillment_path === "native" || !isXeroConnected(tenant);

  if (isNative) {
     if (!payload.external_name || !payload.external_email) {
       throw new InvoiceClientError("external_name and external_email are mandatory for native invoices.");
     }
     return createNative(
       tenant,
       creatorId,
       creatorRole,
       payload,
       payload.external_name,
       payload.external_email,
       null, // buyer_id prohibited for native as per request
       subTotal,
       totalTax,
       total
     );
  }

  // Default fallback (rarely hit with strict schema)
  throw new InvoiceClientError("Invalid fulfillment path or missing contact information.");
};

const createViaXero = async (
  tenant: any,
  creatorId: string,
  creatorRole: string,
  payload: CreateInvoicePayload,
  contactName: string,
  contactEmail: string | null,
  buyerId: string | null,
  subTotal: number,
  totalTax: number,
  total: number
) => {
  // Resolve Xero contact
  const xeroContact = await resolveOrCreateXeroContact(tenant.id, {
    xero_contact_id: payload.xero_contact_id as string,
  });

  // Build Xero payload
  const xeroPayload = {
    type: payload.type || "ACCREC",
    contact: { contactID: xeroContact.contactID },
    lineItems: payload.line_items.map((li) => ({
      description: li.description,
      quantity: li.quantity,
      unitAmount: li.unit_price,
      itemCode: li.item_code,
      discountRate: li.discount_rate,
      accountCode: li.account_code || "200",
      tracking: li.tracking?.map((t) => ({ name: t.name, option: t.option })),
    })),
    lineAmountTypes: payload.line_amount_types || "Exclusive",
    date: payload.date || new Date().toISOString().split("T")[0],
    dueDate: payload.due_date || undefined,
    reference: payload.reference || undefined,
    currencyCode: payload.currency_code || "AUD",
    status: "DRAFT",
  };

  const xeroInvoice = await createInvoiceInXero(tenant.id, xeroPayload);
  if (!xeroInvoice?.invoiceID) throw new Error("Failed to create invoice in Xero.");

  const bizhubInvoice = await prisma.bizHubInvoice.create({
    data: {
      tenant_id: tenant.id,
      buyer_id: buyerId,
      xero_invoice_id: xeroInvoice.invoiceID,
      xero_contact_id: xeroContact.contactID,
      fulfillment_path: "xero",
      created_by_id: creatorId,
      created_by_role: creatorRole,
      invoice_number: xeroInvoice.invoiceNumber || null,
      contact_name: xeroContact.name || contactName,
      reference: xeroInvoice.reference || null,
      status: mapXeroStatusToBizHub(xeroInvoice.status?.toString() || "DRAFT"),
      currency_code: xeroInvoice.currencyCode?.toString() || "AUD",
      sub_total: xeroInvoice.subTotal ?? subTotal,
      total_tax: xeroInvoice.totalTax ?? totalTax,
      total: xeroInvoice.total ?? total,
      amount_due: xeroInvoice.amountDue ?? total,
      date: xeroInvoice.date ? new Date(xeroInvoice.date) : null,
      due_date: xeroInvoice.dueDate ? new Date(xeroInvoice.dueDate) : null,
      external_name: payload.external_name || null,
      external_email: payload.external_email || null,
      line_items: payload.line_items as any,
    },
  });

  return bizhubInvoice;
};

const createNative = async (
  tenant: any,
  creatorId: string,
  creatorRole: string,
  payload: CreateInvoicePayload,
  contactName: string,
  contactEmail: string | null,
  buyerId: string | null,
  subTotal: number,
  totalTax: number,
  total: number
) => {
  const invoiceNo = await getNextInvoiceNumber(tenant.id);
  const invoiceDate = payload.date ? new Date(payload.date) : new Date();
  const dueDate = payload.due_date ? new Date(payload.due_date) : new Date(Date.now() + 14 * 86400000); // 14 days

  let bizhubInvoice = await prisma.bizHubInvoice.create({
    data: {
      tenant_id: tenant.id,
      buyer_id: buyerId,
      fulfillment_path: "native",
      created_by_id: creatorId,
      created_by_role: creatorRole,
      invoice_number: invoiceNo,
      bizhub_invoice_no: invoiceNo,
      contact_name: contactName,
      reference: payload.reference || null,
      status: "DRAFT",
      currency_code: payload.currency_code || "AUD",
      sub_total: subTotal,
      total_tax: totalTax,
      total,
      amount_due: total,
      date: invoiceDate,
      due_date: dueDate,
      external_name: payload.external_name || null,
      external_email: payload.external_email || null,
      line_items: payload.line_items as any,
      include_bank_details: payload.include_bank_details ?? true,
    },
  });

  // Native PDF is generated and uploaded to S3 only when the invoice is sent (POST .../send or send_email_on_create).

  // Create Stripe checkout session if Stripe connected and card payment requested
  if (tenant.stripe_account_id && payload.accept_card_payment !== false) {
    const stripeStatus = await getStripeStatus(tenant.id);
    if (stripeStatus.charges_enabled) {
      try {
        const checkoutParams: Parameters<typeof createCheckoutSession>[0] = {
          amount: total,
          currency: (payload.currency_code || "AUD").toLowerCase(),
          invoiceId: bizhubInvoice.id,
          invoiceNumber: invoiceNo,
          stripeAccountId: tenant.stripe_account_id,
        };
        if (contactEmail) checkoutParams.customerEmail = contactEmail;
        const session = await createCheckoutSession(checkoutParams);

        bizhubInvoice = await prisma.bizHubInvoice.update({
          where: { id: bizhubInvoice.id },
          data: {
            stripe_session_id: session.id,
            stripe_payment_url: session.url,
          },
        });
      } catch (err: any) {
        console.error("Stripe session creation failed (non-blocking):", err.message);
      }
    } else {
      console.warn(`Stripe session skipped for tenant ${tenant.id}: account is not charges_enabled.`);
    }
  }

  // Optional immediate email (native): off by default so invoice stays DRAFT for PATCH, then POST .../send
  if (contactEmail && payload.send_email_on_create === true) {
    try {
      bizhubInvoice = await regenerateNativeInvoicePdfInS3(tenant.id, bizhubInvoice);
      const bankDetails = await getBankDetailsForTenant(tenant.id);
      const emailParams: Parameters<typeof sendInvoiceEmailViaSMTP>[0] = {
        to: contactEmail,
        tenantName: tenant.name || tenant.full_name,
        invoiceNumber: invoiceNo,
        total,
        currencyCode: payload.currency_code || "AUD",
        dueDate,
      };
      if (bizhubInvoice.pdf_url) {
        emailParams.pdfUrl = await presignS3UrlForEmail(
          bizhubInvoice.pdf_url,
          `invoice-${bizhubInvoice.bizhub_invoice_no || invoiceNo}.pdf`
        );
      }
      if (bizhubInvoice.stripe_payment_url) emailParams.paymentUrl = bizhubInvoice.stripe_payment_url;
      if (bankDetails?.bank_name) emailParams.bankName = bankDetails.bank_name;
      if (bankDetails?.bank_bsb) emailParams.bankBsb = bankDetails.bank_bsb;
      if (bankDetails?.bank_account_no) emailParams.bankAccountNo = bankDetails.bank_account_no;
      if (bankDetails?.bank_account_name) emailParams.bankAccountName = bankDetails.bank_account_name;
      await sendInvoiceEmailViaSMTP(emailParams);

      bizhubInvoice = await prisma.bizHubInvoice.update({
        where: { id: bizhubInvoice.id },
        data: { status: "SENT" },
      });
    } catch (err: any) {
      console.error("Invoice email failed (non-blocking):", err.message);
    }
  }

  return bizhubInvoice;
};

// ─────────────────────────────────────────────
// LIST
// ─────────────────────────────────────────────

/** Plain JSON for list endpoints (explicit `status`, numeric money fields). */
const toInvoiceListRow = <
  T extends {
    sub_total: unknown;
    total_tax: unknown;
    total: unknown;
    amount_due: unknown;
    attachments?: unknown;
  },
>(
  inv: T
) => {
  const row = inv as T & Record<string, unknown>;
  return {
    status: row.status as BizHubInvoiceStatusEnum,
    id: row.id,
    tenant_id: row.tenant_id,
    buyer_id: row.buyer_id,
    fulfillment_path: row.fulfillment_path,
    xero_invoice_id: row.xero_invoice_id,
    xero_contact_id: row.xero_contact_id,
    invoice_number: row.invoice_number,
    bizhub_invoice_no: row.bizhub_invoice_no,
    contact_name: row.contact_name,
    reference: row.reference,
    currency_code: row.currency_code,
    sub_total: Number(inv.sub_total),
    total_tax: Number(inv.total_tax),
    total: Number(inv.total),
    amount_due: Number(inv.amount_due),
    date: row.date,
    due_date: row.due_date,
    external_name: row.external_name,
    external_email: row.external_email,
    line_items: row.line_items,
    payment_method: row.payment_method,
    paid_at: row.paid_at,
    pdf_url: row.pdf_url,
    include_bank_details: row.include_bank_details,
    stripe_payment_url: row.stripe_payment_url,
    stripe_session_id: row.stripe_session_id,
    created_by_id: row.created_by_id,
    created_by_role: row.created_by_role,
    created_at: row.created_at,
    updated_at: row.updated_at,
    marked_paid_by: row.marked_paid_by,
    attachments: row.attachments ?? [],
  };
};

export const listInvoices = async (tenantId: string, filters: InvoiceFilters = {}) => {
  const where: any = { tenant_id: tenantId };
  const page = filters.page || 1;
  const limit = filters.limit || 50;

  if (filters.status) {
    const statuses = filters.status.split(",").map((s) => s.trim().toUpperCase() as BizHubInvoiceStatusEnum);
    where.status = { in: statuses };
  }

  if (filters.fulfillment_path) {
    where.fulfillment_path = filters.fulfillment_path;
  }

  if (filters.from || filters.to) {
    where.date = {};
    if (filters.from) where.date.gte = new Date(filters.from);
    if (filters.to) where.date.lte = new Date(filters.to);
  }

  if (filters.search) {
    where.OR = [
      { contact_name: { contains: filters.search, mode: "insensitive" } },
      { invoice_number: { contains: filters.search, mode: "insensitive" } },
      { reference: { contains: filters.search, mode: "insensitive" } },
      { external_email: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const attachmentSelect = {
    id: true,
    name: true,
    size: true,
    mimetype: true,
    url: true,
    xero_attachment_id: true,
    created_at: true,
  } as const;

  const [invoices, count] = await Promise.all([
    prisma.bizHubInvoice.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        attachments: { select: attachmentSelect },
      },
    }),
    prisma.bizHubInvoice.count({ where }),
  ]);

  return {
    invoices: invoices.map(toInvoiceListRow),
    total: count,
    page,
    limit,
  };
};

// ─────────────────────────────────────────────
// DETAIL
// ─────────────────────────────────────────────

export const getInvoiceDetail = async (tenantId: string, invoiceId: string) => {
  const invoice = await prisma.bizHubInvoice.findUnique({ where: { id: invoiceId } });
  if (!invoice || invoice.tenant_id !== tenantId) throw new Error("Invoice not found.");

  if (invoice.fulfillment_path === "xero" && invoice.xero_invoice_id) {
    try {
      const liveDetails = await fetchInvoiceLiveDetails(tenantId, invoice.xero_invoice_id as string);
      return { ...invoice, xero_details: liveDetails };
    } catch {
      return invoice;
    }
  }

  return invoice;
};

// ─────────────────────────────────────────────
// UPDATE (DRAFT only)
// ─────────────────────────────────────────────

export const updateInvoice = async (tenantId: string, invoiceId: string, payload: Partial<CreateInvoicePayload>) => {
  const invoice = await prisma.bizHubInvoice.findUnique({ where: { id: invoiceId } });
  if (!invoice || invoice.tenant_id !== tenantId) throw new Error("Invoice not found.");
  if (invoice.status !== "DRAFT") throw new Error("Only DRAFT invoices can be updated.");

  if (invoice.fulfillment_path === "xero" && invoice.xero_invoice_id) {
    const xeroPayload: any = {};
    if (payload.line_items) {
      xeroPayload.lineItems = payload.line_items.map((li) => ({
        description: li.description,
        quantity: li.quantity,
        unitAmount: li.unit_price,
        itemCode: li.item_code,
        discountRate: li.discount_rate,
        accountCode: li.account_code || "200",
        tracking: li.tracking?.map((t) => ({ name: t.name, option: t.option })),
      }));
    }
    if (payload.due_date) xeroPayload.dueDate = payload.due_date;
    if (payload.reference !== undefined) xeroPayload.reference = payload.reference;
    if (payload.line_amount_types) xeroPayload.lineAmountTypes = payload.line_amount_types;

    const xeroInvoice = await updateInvoiceInXero(tenantId, invoice.xero_invoice_id, xeroPayload);
    if (!xeroInvoice) throw new Error("Failed to update invoice in Xero.");

    return prisma.bizHubInvoice.update({
      where: { id: invoiceId },
      data: {
        invoice_number: xeroInvoice.invoiceNumber || invoice.invoice_number,
        total: xeroInvoice.total ?? invoice.total,
        amount_due: xeroInvoice.amountDue ?? invoice.amount_due,
        sub_total: xeroInvoice.subTotal ?? invoice.sub_total,
        total_tax: xeroInvoice.totalTax ?? invoice.total_tax,
        status: mapXeroStatusToBizHub(xeroInvoice.status?.toString() || "DRAFT"),
        line_items: payload.line_items ? (payload.line_items as any) : invoice.line_items,
        reference: payload.reference !== undefined ? payload.reference : invoice.reference,
      },
    });
  }

  // Native path
  const updateData: any = {};
  if (payload.line_items) {
    const { subTotal, totalTax, total } = calculateTotals(payload.line_items);
    updateData.line_items = payload.line_items as any;
    updateData.sub_total = subTotal;
    updateData.total_tax = totalTax;
    updateData.total = total;
    updateData.amount_due = total;
  }
  if (payload.reference !== undefined) updateData.reference = payload.reference;
  if (payload.due_date) updateData.due_date = new Date(payload.due_date);
  if (payload.external_name) {
    updateData.external_name = payload.external_name;
    updateData.contact_name = payload.external_name;
  }
  if (payload.external_email) updateData.external_email = payload.external_email;
  if (payload.include_bank_details !== undefined) {
    updateData.include_bank_details = payload.include_bank_details;
  }

  const updated = await prisma.bizHubInvoice.update({
    where: { id: invoiceId },
    data: updateData,
  });

  // Regenerate PDF for native invoices only if they are not DRAFT
  if (updated.fulfillment_path === "native" && updated.status !== "DRAFT") {
    await regenerateNativeInvoicePdfInS3(tenantId, updated);
  }

  return updated;
};

// ─────────────────────────────────────────────
// SET STATUS (workflow / Xero parity)
// ─────────────────────────────────────────────

export const setInvoiceStatus = async (
  tenantId: string,
  invoiceId: string,
  nextStatus: BizHubInvoiceStatusEnum
) => {
  const invoice = await prisma.bizHubInvoice.findUnique({ where: { id: invoiceId } });
  if (!invoice || invoice.tenant_id !== tenantId) throw new Error("Invoice not found.");

  const current = invoice.status;
  if (current === nextStatus) return invoice;

  const isXeroBacked = invoice.fulfillment_path === "xero" && !!invoice.xero_invoice_id;
  if (!statusTransitionAllowed(current, nextStatus, isXeroBacked)) {
    throw new InvoiceClientError(`Cannot change invoice status from ${current} to ${nextStatus}.`);
  }

  if (isXeroBacked) {
    if (!XERO_INVOICE_STATUS_UPDATE.has(nextStatus)) {
      throw new InvoiceClientError(
        `Status ${nextStatus} is not settable on Xero invoices via this endpoint. Use POST .../send for SENT, POST .../mark-paid for PAID, or Xero for payment-driven PAID.`
      );
    }
    const xeroInvoice = await updateInvoiceInXero(tenantId, invoice.xero_invoice_id as string, {
      status: nextStatus,
    });
    if (!xeroInvoice) throw new Error("Failed to update invoice status in Xero.");
    const mapped = mapXeroStatusToBizHub(xeroInvoice.status?.toString() || nextStatus);
    return prisma.bizHubInvoice.update({
      where: { id: invoiceId },
      data: {
        status: mapped,
        invoice_number: xeroInvoice.invoiceNumber ?? invoice.invoice_number,
        total: xeroInvoice.total ?? invoice.total,
        amount_due: xeroInvoice.amountDue ?? invoice.amount_due,
        sub_total: xeroInvoice.subTotal ?? invoice.sub_total,
        total_tax: xeroInvoice.totalTax ?? invoice.total_tax,
      },
    });
  }

  return prisma.bizHubInvoice.update({
    where: { id: invoiceId },
    data: { status: nextStatus },
  });
};

// ─────────────────────────────────────────────
// DELETE (remove BizHub row; Xero draft/submitted → DELETED first)
// ─────────────────────────────────────────────

const INVOICE_DELETABLE_STATUSES = new Set<BizHubInvoiceStatusEnum>([
  "DRAFT",
  "SUBMITTED",
  "VOIDED",
  "DELETED",
]);

export const deleteInvoice = async (tenantId: string, invoiceId: string) => {
  const invoice = await prisma.bizHubInvoice.findUnique({
    where: { id: invoiceId },
    include: { attachments: true },
  });
  if (!invoice || invoice.tenant_id !== tenantId) throw new Error("Invoice not found.");

  if (!INVOICE_DELETABLE_STATUSES.has(invoice.status)) {
    throw new InvoiceClientError(
      `Cannot delete invoice in status ${invoice.status}. Use POST .../void for approved invoices, then delete, or use PATCH .../status to reach VOIDED or DELETED first.`
    );
  }

  const xeroId = invoice.xero_invoice_id;
  const useXero = invoice.fulfillment_path === "xero" && !!xeroId;

  if (useXero && (invoice.status === "DRAFT" || invoice.status === "SUBMITTED")) {
    const xeroInvoice = await updateInvoiceInXero(tenantId, xeroId as string, { status: "DELETED" });
    if (!xeroInvoice) throw new Error("Failed to delete invoice in Xero.");
  }

  for (const att of invoice.attachments) {
    await deleteFromS3(att.url);
  }
  if (invoice.pdf_url) await deleteFromS3(invoice.pdf_url);

  await prisma.bizHubInvoice.delete({ where: { id: invoiceId } });
  return { ok: true };
};

// ─────────────────────────────────────────────
// APPROVE
// ─────────────────────────────────────────────

export const approveInvoice = async (tenantId: string, invoiceId: string) => {
  const invoice = await prisma.bizHubInvoice.findUnique({ where: { id: invoiceId } });
  if (!invoice || invoice.tenant_id !== tenantId) throw new Error("Invoice not found.");

  if (invoice.fulfillment_path === "xero" && invoice.xero_invoice_id) {
    await updateInvoiceInXero(tenantId, invoice.xero_invoice_id, { status: "AUTHORISED" });
  }

  const updated = await prisma.bizHubInvoice.update({
    where: { id: invoiceId },
    data: { status: "AUTHORISED" },
  });

  // Generate official PDF for native invoices upon approval
  if (updated.fulfillment_path === "native") {
    await regenerateNativeInvoicePdfInS3(tenantId, updated);
  }

  return updated;
};

// ─────────────────────────────────────────────
// VOID
// ─────────────────────────────────────────────

export const voidInvoice = async (tenantId: string, invoiceId: string) => {
  const invoice = await prisma.bizHubInvoice.findUnique({ where: { id: invoiceId } });
  if (!invoice || invoice.tenant_id !== tenantId) throw new Error("Invoice not found.");

  if (invoice.fulfillment_path === "xero" && invoice.xero_invoice_id) {
    await voidInvoiceInXero(tenantId, invoice.xero_invoice_id);
  }

  return prisma.bizHubInvoice.update({
    where: { id: invoiceId },
    data: { status: "VOIDED" },
  });
};

// ─────────────────────────────────────────────
// SEND EMAIL
// ─────────────────────────────────────────────

export const sendEmail = async (tenantId: string, invoiceId: string) => {
  let invoice = await prisma.bizHubInvoice.findUnique({
    where: { id: invoiceId },
    include: { attachments: true },
  });
  if (!invoice || invoice.tenant_id !== tenantId) throw new Error("Invoice not found.");

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) throw new Error("Tenant not found.");

  // 1. Resolve Recipient Email
  let recipientEmail =
    invoice.external_email ||
    (invoice.buyer_id
      ? (await prisma.buyer.findUnique({ where: { id: invoice.buyer_id }, select: { email: true } }))?.email
      : null);

  // Fallback for Xero contacts
  if (!recipientEmail && invoice.xero_contact_id) {
    const cached = await prisma.xeroContact.findFirst({
      where: { tenant_id: tenantId, xero_contact_id: invoice.xero_contact_id },
      select: { email: true, name: true },
    });
    if (cached?.email) {
      recipientEmail = cached.email;
    } else if (cached) {
      throw new InvoiceClientError(
        `The Xero contact "${cached.name}" does not have an email address saved in BizHub. Please add an email to the contact and sync.`
      );
    }
  }

  if (!recipientEmail) {
    throw new InvoiceClientError(
      "No recipient email found for this invoice. Please ensure the contact has an email address."
    );
  }

  // 2. Prepare Email Params
  const emailParams: Parameters<typeof sendInvoiceEmailViaSMTP>[0] = {
    to: recipientEmail,
    tenantName: tenant.name || tenant.full_name,
    invoiceNumber: invoice.bizhub_invoice_no || invoice.invoice_number || "N/A",
    total: Number(invoice.total),
    currencyCode: invoice.currency_code,
    dueDate: invoice.due_date || new Date(),
  };

  // 3. Handle PDF Attachment
  if (invoice.fulfillment_path === "xero" && invoice.xero_invoice_id) {
    // Check if sending is allowed for this Xero status
    const emailAllowed = new Set(["SUBMITTED", "AUTHORISED", "PAID", "SENT", "OVERDUE"]);
    if (!emailAllowed.has(invoice.status)) {
      if (invoice.status === "DRAFT") {
        throw new InvoiceClientError(
          "Invoices must be Approved (Authorised) in Xero before they can be emailed. Approve it first in the dashboard."
        );
      }
      throw new InvoiceClientError(`Cannot send email for a Xero invoice in status ${invoice.status}.`);
    }

    // Fetch PDF Buffer from Xero
    try {
      emailParams.pdfBuffer = await fetchInvoicePdfBuffer(tenantId, invoice.xero_invoice_id);
    } catch (err: any) {
      console.error("Xero PDF Fetch Failed:", err.message);
      throw new Error(
        `Failed to fetch PDF from Xero. This often happens if the invoice was recently modified or if Xero is temporarily unavailable. Error: ${err.message}`
      );
    }
  } else {
    // Native PDF link (Pre-signed S3 URL)
    const invoiceWithPdf = await regenerateNativeInvoicePdfInS3(tenantId, invoice);
    if (invoiceWithPdf.pdf_url) {
      emailParams.pdfUrl = await presignS3UrlForEmail(
        invoiceWithPdf.pdf_url,
        `invoice-${invoiceWithPdf.bizhub_invoice_no || invoiceWithPdf.invoice_number || "invoice"}.pdf`
      );
    }
    // Update local variable to reflect the PDF generation if it happened
    invoice = invoiceWithPdf as typeof invoice;
  }

  // 4. Handle Stripe Payment Link (if Stripe connected and enabled)
  if (tenant.stripe_account_id && !invoice.stripe_payment_url) {
    const stripeStatus = await getStripeStatus(tenant.id);
    if (stripeStatus.charges_enabled) {
      try {
        const checkoutParams: Parameters<typeof createCheckoutSession>[0] = {
          amount: Number(invoice.total),
          currency: (invoice.currency_code || "AUD").toLowerCase(),
          invoiceId: invoice.id,
          invoiceNumber: invoice.bizhub_invoice_no || invoice.invoice_number || "N/A",
          stripeAccountId: tenant.stripe_account_id,
        };
        if (recipientEmail) checkoutParams.customerEmail = recipientEmail;
        const session = await createCheckoutSession(checkoutParams);

        // Save session URL for next time
        invoice = await prisma.bizHubInvoice.update({
          where: { id: invoice.id },
          data: {
            stripe_session_id: session.id,
            stripe_payment_url: session.url,
          },
          include: { attachments: true },
        });
      } catch (err: any) {
        console.error("Stripe session creation failed during send (non-blocking):", err.message);
      }
    }
  }

  if (invoice.stripe_payment_url) {
    emailParams.paymentUrl = invoice.stripe_payment_url;
  }

  // 5. Handle Bank Details
  if (invoice.include_bank_details) {
    const bankDetails = await getBankDetailsForTenant(tenantId);
    if (bankDetails) {
      emailParams.bankName = bankDetails.bank_name;
      emailParams.bankBsb = bankDetails.bank_bsb;
      emailParams.bankAccountNo = bankDetails.bank_account_no;
      emailParams.bankAccountName = bankDetails.bank_account_name;
    }
  }

  // 6. Handle Secondary Attachments
  if (invoice.attachments && invoice.attachments.length > 0) {
    const attachmentPaths = await Promise.all(
      invoice.attachments.map(async (a) => {
        try {
          const path = await presignS3UrlForEmail(a.url, a.name);
          return { filename: a.name, path };
        } catch {
          return { filename: a.name, path: a.url };
        }
      })
    );
    emailParams.attachments = attachmentPaths;
  }

  // 7. Send Email
  await sendInvoiceEmailViaSMTP(emailParams);

  // 8. Update Status
  const nextStatus: BizHubInvoiceStatusEnum = (["DRAFT", "AUTHORISED", "SUBMITTED"] as string[]).includes(
    invoice.status
  )
    ? "SENT"
    : invoice.status;

  return prisma.bizHubInvoice.update({
    where: { id: invoiceId },
    data: { status: nextStatus },
  });
};

// ─────────────────────────────────────────────
// MARK AS PAID (manual reconciliation)
// ─────────────────────────────────────────────

export const markAsPaid = async (
  tenantId: string,
  invoiceId: string,
  userId: string,
  paymentMethod: string
) => {
  const invoice = await prisma.bizHubInvoice.findUnique({ where: { id: invoiceId } });
  if (!invoice || invoice.tenant_id !== tenantId) throw new Error("Invoice not found.");
  if (invoice.status === "PAID") throw new Error("Invoice is already paid.");
  if (invoice.status === "VOIDED") throw new Error("Cannot mark a voided invoice as paid.");

  return prisma.bizHubInvoice.update({
    where: { id: invoiceId },
    data: {
      status: "PAID",
      payment_method: paymentMethod,
      paid_at: new Date(),
      marked_paid_by: userId,
      amount_due: 0,
    },
  });
};

// ─────────────────────────────────────────────
// GET PDF URL
// ─────────────────────────────────────────────

export const getInvoicePdfUrl = async (tenantId: string, invoiceId: string) => {
  const invoice = await prisma.bizHubInvoice.findUnique({ where: { id: invoiceId } });
  if (!invoice || invoice.tenant_id !== tenantId) throw new Error("Invoice not found.");

  if (invoice.fulfillment_path === "xero" && invoice.xero_invoice_id) {
    const url = await fetchOnlineInvoiceUrl(tenantId, invoice.xero_invoice_id as string);
    return { type: "xero_online", url };
  }

  if (!invoice.pdf_url) {
    return {
      type: "pdf",
      url: null,
      message:
        "PDF is generated once the invoice is Approved (Authorised). For drafts, please authorize first or send via email.",
    };
  }

  const presigned = await getPresignedDownloadUrl(invoice.pdf_url, {
    expiresInSeconds: INVOICE_API_PDF_PRESIGN_SECS,
    downloadFileName: `invoice-${invoice.bizhub_invoice_no || invoice.invoice_number || "download"}.pdf`,
  });
  return {
    type: "pdf",
    url: presigned.download_url,
    ...(presigned.expires_in != null ? { expires_in: presigned.expires_in } : {}),
  };
};

// ─────────────────────────────────────────────
// BUYER — list their own invoices
// ─────────────────────────────────────────────

export const listBuyerInvoices = async (buyerId: string) => {
  const buyer = await prisma.buyer.findUnique({ where: { id: buyerId }, select: { email: true } });
  if (!buyer) throw new Error("Buyer not found.");

  const rows = await prisma.bizHubInvoice.findMany({
    where: {
      OR: [
        { buyer_id: buyerId },
        { external_email: buyer.email },
      ],
    },
    orderBy: { created_at: "desc" },
    include: {
      attachments: {
        select: {
          id: true,
          name: true,
          size: true,
          mimetype: true,
          url: true,
          xero_attachment_id: true,
          created_at: true,
        },
      },
    },
  });
  return rows.map(toInvoiceListRow);
};

// ─────────────────────────────────────────────
// OVERDUE CHECK
// ─────────────────────────────────────────────

export const checkAndMarkOverdue = async (tenantId?: string) => {
  const where: any = {
    status: { in: ["AUTHORISED", "SENT"] },
    due_date: { lt: new Date() },
  };
  if (tenantId) where.tenant_id = tenantId;

  const result = await prisma.bizHubInvoice.updateMany({
    where,
    data: { status: "OVERDUE" },
  });

  return result.count;
};

// ─────────────────────────────────────────────
// CONTACTS (Xero cached)
// ─────────────────────────────────────────────

export const listContacts = async (tenantId: string) => {
  return prisma.xeroContact.findMany({ where: { tenant_id: tenantId } });
};

export const createContact = async (
  tenantId: string,
  contactData: { name: string; email?: string; phone?: string }
) => {
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) throw new Error("Tenant not found.");

  if (!isXeroConnected(tenant)) {
    throw new InvoiceClientError("Xero is not connected. Contact creation requires Xero integration.");
  }

  const payload: Record<string, unknown> = {
    name: contactData.name,
    ...(contactData.email ? { emailAddress: contactData.email } : {}),
    ...(contactData.phone
      ? { phones: [{ phoneType: "DEFAULT", phoneNumber: contactData.phone }] }
      : {}),
  };

  const xeroContact = await createContactInXero(tenantId, payload);

  if (!xeroContact?.contactID) throw new Error("Failed to create contact in Xero.");

  return prisma.xeroContact.upsert({
    where: {
      tenant_id_xero_contact_id: { tenant_id: tenantId, xero_contact_id: xeroContact.contactID },
    },
    update: { name: xeroContact.name || contactData.name, email: xeroContact.emailAddress || null },
    create: {
      tenant_id: tenantId,
      xero_contact_id: xeroContact.contactID,
      name: xeroContact.name || contactData.name,
      email: xeroContact.emailAddress || null,
    },
  });
};

/**
 * Archives the contact in Xero (API cannot hard-delete) and removes the BizHub cache row.
 * `contactRef` may be either the BizHub `XeroContact.id` or the Xero `contactID`.
 */
export const deleteXeroContact = async (tenantId: string, contactRef: string) => {
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) throw new Error("Tenant not found.");
  if (!isXeroConnected(tenant)) {
    throw new InvoiceClientError("Xero is not connected.");
  }

  const row = await prisma.xeroContact.findFirst({
    where: {
      tenant_id: tenantId,
      OR: [{ id: contactRef }, { xero_contact_id: contactRef }],
    },
  });
  if (!row) throw new Error("Contact not found.");

  await archiveContactInXero(tenantId, row.xero_contact_id);
  await prisma.xeroContact.delete({ where: { id: row.id } });
  return { ok: true, xero_contact_id: row.xero_contact_id };
};
