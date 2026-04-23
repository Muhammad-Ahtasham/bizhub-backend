import type { Request, Response } from "express";
import * as invoiceService from "../services/xero-invoice.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import { prisma } from "../prisma.js";
import { fetchInvoiceLiveDetails, fetchOnlineInvoiceUrl } from "../services/xero.service.js";

export const listInvoices = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

        const invoices = await invoiceService.listInvoices(tenantId);
        res.status(200).json(invoices);
    } catch (error: any) {
        res.status(500).json({ error: "Failed to list invoices", details: error.message });
    }
};

export const createInvoice = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

        const { buyer_id, ...payload } = req.body;
        const bizhubInvoice = await invoiceService.createInvoice(
            tenantId, 
            req.user!.id, 
            req.user!.role, 
            payload,
            buyer_id
        );

        res.status(201).json(bizhubInvoice);
    } catch (error: any) {
        res.status(500).json({ error: "Failed to create invoice", details: error.message });
    }
};

export const getInvoiceDetails = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

        const bizhubInvoiceId = req.params.id as string;
        const invoice = await prisma.bizHubInvoice.findUnique({
            where: { id: bizhubInvoiceId }
        });

        if (!invoice || invoice.tenant_id !== tenantId) {
            return res.status(404).json({ error: "Invoice not found" });
        }

        if (!invoice.xero_invoice_id) {
            return res.status(400).json({ error: "Invoice has no Xero link" });
        }

        const liveDetails = await fetchInvoiceLiveDetails(tenantId, invoice.xero_invoice_id);
        res.status(200).json({ ...invoice, xero_details: liveDetails });
    } catch (error: any) {
        res.status(500).json({ error: "Failed to get invoice details", details: error.message });
    }
};

export const updateInvoice = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

        const bizhubInvoiceId = req.params.id as string;
        const updated = await invoiceService.updateInvoice(tenantId, bizhubInvoiceId, req.body);
        res.status(200).json(updated);
    } catch (error: any) {
        res.status(500).json({ error: "Failed to update invoice", details: error.message });
    }
};

export const approveInvoice = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

        const { id: bizhubInvoiceId } = req.params;
        const result = await invoiceService.approveInvoice(tenantId, bizhubInvoiceId as string);
        res.status(200).json(result);
    } catch (error: any) {
        res.status(500).json({ error: "Failed to approve invoice", details: error.message });
    }
};

export const voidInvoice = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

        const { id: bizhubInvoiceId } = req.params;
        const result = await invoiceService.voidInvoice(tenantId, bizhubInvoiceId as string);
        res.status(200).json(result);
    } catch (error: any) {
        res.status(500).json({ error: "Failed to void invoice", details: error.message });
    }
};

export const sendInvoiceEmail = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

        const { id: bizhubInvoiceId } = req.params;
        await invoiceService.sendInvoiceEmail(tenantId, bizhubInvoiceId as string);
        res.status(200).json({ message: "Invoice email sent successfully via Xero." });
    } catch (error: any) {
        res.status(500).json({ error: "Failed to send invoice email", details: error.message });
    }
};

export const getInvoicePdf = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

        const bizhubInvoiceId = req.params.id as string;
        const invoice = await prisma.bizHubInvoice.findUnique({
            where: { id: bizhubInvoiceId }
        });

        if (!invoice || invoice.tenant_id !== tenantId) {
            return res.status(404).json({ error: "Invoice not found" });
        }

        if (!invoice.xero_invoice_id) {
            return res.status(400).json({ error: "Invoice has no Xero link" });
        }

        const url = await fetchOnlineInvoiceUrl(tenantId, invoice.xero_invoice_id);
        res.status(200).json({ onlineInvoiceUrl: url });
    } catch (error: any) {
        res.status(500).json({ error: "Failed to get invoice PDF URL", details: error.message });
    }
};

export const listContacts = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

        const contacts = await prisma.xeroContact.findMany({
            where: { tenant_id: tenantId }
        });
        res.status(200).json(contacts);
    } catch (error: any) {
        res.status(500).json({ error: "Failed to list contacts", details: error.message });
    }
};

export const createContact = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

        const contact = await invoiceService.createXeroContactAndSync(tenantId, req.body);
        res.status(201).json(contact);
    } catch (error: any) {
        res.status(500).json({ error: "Failed to create contact", details: error.message });
    }
};

export const listAccounts = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Tenant not found" });

        const accounts = await prisma.xeroAccount.findMany({
            where: { tenant_id: tenantId, status: "ACTIVE" }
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
            include: { options: true }
        });
        res.status(200).json(tracking);
    } catch (error: any) {
        res.status(500).json({ error: "Failed to list tracking categories", details: error.message });
    }
};
