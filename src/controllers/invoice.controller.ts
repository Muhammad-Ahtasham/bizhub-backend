import type { Request, Response } from "express";
import * as invoiceService from "../services/invoice.service.js";
import { InvoiceClientError } from "../services/invoice.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import {
  createInvoiceSchema,
  updateInvoiceSchema,
  markAsPaidSchema,
  invoiceFilterSchema,
  bankDetailsSchema,
  addXeroCurrencySchema,
  createXeroContactSchema,
  invoiceStatusSchema,
  xeroContactRefParamSchema,
} from "../validation/invoice.schema.js";
import { prisma } from "../prisma.js";
import { fetchCurrencies, createCurrencyInXero } from "../services/xero.service.js";

/** Normalize Xero / Axios / OpenAPI client errors for API responses (no tokens / raw request dumps). */
function formatInvoiceCreateError(error: any): string {
  if (typeof error === "string") return error;

  const xeroSummary = extractXeroPayload(error);
  if (xeroSummary) return xeroSummary;

  const msg = error?.message;
  if (typeof msg === "string" && msg.trim()) return msg.trim();

  const status =
    error?.response?.status ?? error?.response?.statusCode ?? error?.statusCode ?? error?.status;
  if (status != null) {
    const text = error?.response?.statusText;
    return `Request failed (HTTP ${status}${text ? ` ${text}` : ""})`;
  }

  return "Unknown error";
}

function parseXeroBody(raw: unknown): Record<string, unknown> | null {
  if (raw == null) return null;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return { Message: raw };
    }
  }
  if (Buffer.isBuffer(raw)) {
    try {
      return JSON.parse(raw.toString("utf8")) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  if (typeof raw === "object") return raw as Record<string, unknown>;
  return null;
}

/** Collect Xero ValidationErrors from invoice Elements / line items (never include request headers). */
function summariseXeroApiBody(data: Record<string, unknown>): string | null {
  const messages: string[] = [];
  const pushArr = (arr: unknown) => {
    if (!Array.isArray(arr)) return;
    for (const e of arr) {
      const o = e as { Message?: string; message?: string };
      const m = o?.Message ?? o?.message;
      if (m) messages.push(String(m));
    }
  };

  pushArr(data.ValidationErrors);

  const elements = data.Elements;
  if (Array.isArray(elements) && elements[0] && typeof elements[0] === "object") {
    const inv = elements[0] as Record<string, unknown>;
    pushArr(inv.ValidationErrors);
    const lineItems = inv.LineItems;
    if (Array.isArray(lineItems)) {
      for (const li of lineItems) {
        if (!li || typeof li !== "object") continue;
        const line = li as Record<string, unknown>;
        pushArr(line.ValidationErrors);
        const tracking = line.Tracking;
        if (Array.isArray(tracking)) {
          for (const t of tracking) {
            if (t && typeof t === "object") pushArr((t as Record<string, unknown>).ValidationErrors);
          }
        }
      }
    }
  }

  if (messages.length > 0) return [...new Set(messages)].join("; ");

  const top = data.Message ?? data.message;
  if (top != null && String(top) !== "A validation exception occurred") return String(top);
  if (top != null) return String(top);
  return null;
}

function extractXeroPayload(error: any): string | null {
  const innerBody =
    error?.response?.body && typeof error.response.body === "object"
      ? error.response.body
      : null;
  const candidates = [
    error?.response?.data,
    innerBody,
    error?.response?.body,
    error?.body,
    error?.data,
  ];

  for (const raw of candidates) {
    const data = parseXeroBody(raw);
    if (!data) continue;
    const summary = summariseXeroApiBody(data);
    if (summary) return summary;
  }

  return null;
}

// ─────────────────────────────────────────────
// Invoices
// ─────────────────────────────────────────────

export const listInvoices = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const parsed = invoiceFilterSchema.parse(req.query);
    const result = await invoiceService.listInvoices(tenantId, {
      status: parsed.status ?? undefined,
      fulfillment_path: parsed.fulfillment_path ?? undefined,
      from: parsed.from ?? undefined,
      to: parsed.to ?? undefined,
      search: parsed.search ?? undefined,
      page: parsed.page,
      limit: parsed.limit,
    });
    res.status(200).json(result);
  } catch (error: any) {
    if (error.name === "ZodError") return res.status(400).json({ error: error.errors });
    res.status(500).json({ error: "Failed to list invoices", details: error.message });
  }
};

export const createInvoice = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const parsed = createInvoiceSchema.parse(req.body);
    const invoice = await invoiceService.createInvoice(tenantId, req.user!.id, req.user!.role, parsed as any);
    res.status(201).json(invoice);
  } catch (error: any) {
    if (error.name === "ZodError") return res.status(400).json({ error: error.errors });

    if (error instanceof InvoiceClientError || error?.name === "InvoiceClientError") {
      return res.status(400).json({
        error: "Failed to create invoice",
        details: error.message,
      });
    }

    const details = formatInvoiceCreateError(error);

    res.status(500).json({
      error: "Failed to create invoice",
      details,
    });
  }
};

export const getInvoiceDetails = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const invoice = await invoiceService.getInvoiceDetail(tenantId, req.params.id as string);
    res.status(200).json(invoice);
  } catch (error: any) {
    const status = error.message?.includes("not found") ? 404 : 500;
    res.status(status).json({ error: error.message });
  }
};

export const updateInvoice = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const parsed = updateInvoiceSchema.parse(req.body);
    const updated = await invoiceService.updateInvoice(tenantId, req.params.id as string, parsed as any);
    res.status(200).json(updated);
  } catch (error: any) {
    if (error.name === "ZodError") return res.status(400).json({ error: error.errors });
    const status = error.message?.includes("not found") ? 404 : error.message?.includes("DRAFT") ? 400 : 500;
    res.status(status).json({ error: error.message });
  }
};

export const deleteInvoice = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const result = await invoiceService.deleteInvoice(tenantId, req.params.id as string);
    res.status(200).json({ message: "Invoice deleted.", ...result });
  } catch (error: any) {
    if (error instanceof InvoiceClientError || error?.name === "InvoiceClientError") {
      return res.status(400).json({ error: error.message });
    }
    if (error.message?.includes("not found")) {
      return res.status(404).json({ error: error.message });
    }
    res.status(500).json({
      error: "Failed to delete invoice",
      details: formatInvoiceCreateError(error),
    });
  }
};

export const patchInvoiceStatus = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const parsed = invoiceStatusSchema.parse(req.body);
    const updated = await invoiceService.setInvoiceStatus(tenantId, req.params.id as string, parsed.status);
    res.status(200).json(updated);
  } catch (error: any) {
    if (error.name === "ZodError") return res.status(400).json({ error: error.errors });
    if (error instanceof InvoiceClientError || error?.name === "InvoiceClientError") {
      return res.status(400).json({ error: error.message });
    }
    if (error.message?.includes("not found")) {
      return res.status(404).json({ error: error.message });
    }
    res.status(500).json({
      error: "Failed to update invoice status",
      details: formatInvoiceCreateError(error),
    });
  }
};

export const approveInvoice = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const result = await invoiceService.approveInvoice(tenantId, req.params.id as string);
    res.status(200).json(result);
  } catch (error: any) {
    const status = error.message?.includes("not found") ? 404 : 500;
    res.status(status).json({ error: error.message });
  }
};

export const voidInvoice = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const result = await invoiceService.voidInvoice(tenantId, req.params.id as string);
    res.status(200).json(result);
  } catch (error: any) {
    const status = error.message?.includes("not found") ? 404 : 500;
    res.status(status).json({ error: error.message });
  }
};

export const sendInvoiceEmail = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const result = await invoiceService.sendEmail(tenantId, req.params.id as string);
    res.status(200).json({ message: "Invoice email sent successfully.", invoice: result });
  } catch (error: any) {
    if (error instanceof InvoiceClientError || error?.name === "InvoiceClientError") {
      return res.status(400).json({ error: error.message });
    }
    const status = error.message?.includes("not found") ? 404 : 500;
    res.status(status).json({ error: error.message });
  }
};

export const markAsPaid = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const { payment_method } = markAsPaidSchema.parse(req.body);
    const result = await invoiceService.markAsPaid(tenantId, req.params.id as string, req.user!.id, payment_method);
    res.status(200).json(result);
  } catch (error: any) {
    if (error.name === "ZodError") return res.status(400).json({ error: error.errors });
    const status = error.message?.includes("not found") ? 404 : error.message?.includes("already") ? 400 : 500;
    res.status(status).json({ error: error.message });
  }
};

export const getInvoicePdf = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const result = await invoiceService.getInvoicePdfUrl(tenantId, req.params.id as string);
    res.status(200).json(result);
  } catch (error: any) {
    const status = error.message?.includes("not found") ? 404 : 500;
    res.status(status).json({ error: error.message });
  }
};

// ─────────────────────────────────────────────
// Buyer — My Invoices
// ─────────────────────────────────────────────

export const listMyInvoices = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "buyer") {
      return res.status(403).json({ error: "Only buyers can access this endpoint." });
    }

    const invoices = await invoiceService.listBuyerInvoices(req.user!.id);
    res.status(200).json(invoices);
  } catch (error: any) {
    res.status(500).json({ error: "Failed to list invoices", details: error.message });
  }
};

// ─────────────────────────────────────────────
// Contacts, Accounts, Tracking (proxied from Xero cache)
// ─────────────────────────────────────────────

export const listContacts = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const contacts = await invoiceService.listContacts(tenantId);
    res.status(200).json(contacts);
  } catch (error: any) {
    res.status(500).json({ error: "Failed to list contacts", details: error.message });
  }
};

export const syncContacts = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const xeroSyncService = await import("../services/xero-sync.service.js");
    await xeroSyncService.syncContacts(tenantId);
    
    const contacts = await invoiceService.listContacts(tenantId);
    res.status(200).json({ message: "Contacts synced successfully", contacts });
  } catch (error: any) {
    res.status(500).json({ error: "Failed to sync contacts", details: error.message });
  }
};

export const createContact = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const parsed = createXeroContactSchema.parse(req.body);
    const contact = await invoiceService.createContact(tenantId, {
      name: parsed.name,
      ...(parsed.email !== undefined ? { email: parsed.email } : {}),
      ...(parsed.phone !== undefined ? { phone: parsed.phone } : {}),
    });
    res.status(201).json(contact);
  } catch (error: any) {
    if (error.name === "ZodError") return res.status(400).json({ error: error.errors });
    if (error instanceof InvoiceClientError || error?.name === "InvoiceClientError") {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: "Failed to create contact", details: formatInvoiceCreateError(error) });
  }
};

export const deleteContact = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const contactRef = xeroContactRefParamSchema.parse(req.params.contactId);
    const result = await invoiceService.deleteXeroContact(tenantId, contactRef);
    res.status(200).json({ message: "Contact archived in Xero and removed from cache.", ...result });
  } catch (error: any) {
    if (error.name === "ZodError") return res.status(400).json({ error: error.errors });
    if (error instanceof InvoiceClientError || error?.name === "InvoiceClientError") {
      return res.status(400).json({ error: error.message });
    }
    if (error.message?.includes("not found")) {
      return res.status(404).json({ error: error.message });
    }
    res.status(500).json({ error: "Failed to delete contact", details: formatInvoiceCreateError(error) });
  }
};

export const listAccounts = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const accounts = await prisma.xeroAccount.findMany({
      where: { tenant_id: tenantId, status: "ACTIVE" },
    });
    res.status(200).json(accounts);
  } catch (error: any) {
    res.status(500).json({ error: "Failed to list accounts", details: error.message });
  }
};

export const listTracking = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const tracking = await prisma.xeroTrackingCategory.findMany({
      where: { tenant_id: tenantId, status: "ACTIVE" },
      include: { options: true },
    });
    res.status(200).json(tracking);
  } catch (error: any) {
    res.status(500).json({ error: "Failed to list tracking categories", details: error.message });
  }
};

/** Live Xero org currencies (GET https://api.xero.com/.../Currencies) */
export const listXeroCurrencies = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const list = await fetchCurrencies(tenantId);
    const currencies = list.map((c) => ({
      code: c.code != null ? String(c.code) : undefined,
      description: c.description ?? undefined,
    }));
    res.status(200).json({ currencies });
  } catch (error: any) {
    res.status(500).json({ error: "Failed to list Xero currencies", details: error.message });
  }
};

/** Add a currency to the Xero org (cannot be removed via API once added). */
export const addXeroCurrency = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const parsed = addXeroCurrencySchema.parse(req.body);
    const list = await createCurrencyInXero(tenantId, parsed.code, parsed.description);
    const currencies = list.map((c) => ({
      code: c.code != null ? String(c.code) : undefined,
      description: c.description ?? undefined,
    }));
    res.status(201).json({ message: "Currency added in Xero", currencies });
  } catch (error: any) {
    if (error.name === "ZodError") return res.status(400).json({ error: error.errors });
    res.status(500).json({ error: "Failed to add currency in Xero", details: error.message });
  }
};

// ─────────────────────────────────────────────
// Tenant Bank Details
// ─────────────────────────────────────────────

export const updateBankDetails = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const data = bankDetailsSchema.parse(req.body);
    
    // We prepare the update operations based on what's provided
    const updateData: any = {};
    if (data.bank_name !== undefined) updateData.bank_name = data.bank_name;
    if (data.bank_bsb !== undefined) updateData.bank_bsb = data.bank_bsb;
    if (data.bank_account_no !== undefined) updateData.bank_account_no = data.bank_account_no;
    if (data.bank_account_name !== undefined) updateData.bank_account_name = data.bank_account_name;

    const bankDetails = await prisma.bankDetails.upsert({
      where: { tenant_id: tenantId },
      update: updateData,
      create: {
        tenant_id: tenantId,
        bank_name: data.bank_name || "",
        bank_bsb: data.bank_bsb || "",
        bank_account_no: data.bank_account_no || "",
        bank_account_name: data.bank_account_name || "",
      },
    });

    res.status(200).json(bankDetails);
  } catch (error: any) {
    if (error.name === "ZodError") return res.status(400).json({ error: error.errors });
    res.status(500).json({ error: "Failed to update bank details", details: error.message });
  }
};

/**
 * DELETE /api/billing/bank-details
 */
export const deleteBankDetails = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    await prisma.bankDetails.delete({
      where: { tenant_id: tenantId },
    });

    res.status(200).json({ message: "Bank details deleted successfully." });
  } catch (error: any) {
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Bank details not found." });
    }
    res.status(500).json({ error: "Failed to delete bank details", details: error.message });
  }
};

export const getBankDetails = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const bankDetails = await prisma.bankDetails.findUnique({
      where: { tenant_id: tenantId },
    });
    
    // Return empty object or default if not found
    if (!bankDetails) {
      return res.status(200).json({
        bank_name: null,
        bank_bsb: null,
        bank_account_no: null,
        bank_account_name: null,
      });
    }

    res.status(200).json(bankDetails);
  } catch (error: any) {
    res.status(500).json({ error: "Failed to get bank details", details: error.message });
  }
};

/**
 * DISCONNECT XERO
 */
export const disconnectXero = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

    const xeroService = await import("../services/xero.service.js");
    await xeroService.disconnectXero(tenantId);

    res.status(200).json({ message: "Xero connection disconnected successfully." });
  } catch (error: any) {
    res.status(500).json({ error: "Failed to disconnect Xero", details: error.message });
  }
};
