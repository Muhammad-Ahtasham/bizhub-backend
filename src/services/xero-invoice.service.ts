import { prisma } from "../prisma.js";
import { 
    createInvoiceInXero, 
    updateInvoiceInXero, 
    voidInvoiceInXero, 
    sendInvoiceEmailViaXero,
    createContactInXero,
    fetchInvoiceLiveDetails
} from "./xero.service.js";
import { BizHubInvoiceStatusEnum } from "../generated/prisma/enums.js";

/**
 * Service to handle BizHub-specific invoicing logic.
 */

export const listInvoices = async (tenantId: string, filters: any = {}) => {
    return await prisma.bizHubInvoice.findMany({
        where: {
            tenant_id: tenantId,
            ...filters
        },
        orderBy: {
            created_at: 'desc'
        }
    });
};

export const createInvoice = async (
    tenantId: string, 
    creatorId: string, 
    creatorRole: string, 
    payload: any,
    buyerId?: string
) => {
    // 1. Create in Xero
    const xeroInvoice = await createInvoiceInXero(tenantId, payload);
    
    if (!xeroInvoice || !xeroInvoice.invoiceID) {
        throw new Error("Failed to create invoice in Xero.");
    }

    // 2. Save local record
    const bizhubInvoice = await prisma.bizHubInvoice.create({
        data: {
            tenant_id: tenantId,
            buyer_id: buyerId || null,
            xero_invoice_id: xeroInvoice.invoiceID,
            xero_contact_id: xeroInvoice.contact?.contactID || "",
            created_by_id: creatorId,
            created_by_role: creatorRole,
            invoice_number: xeroInvoice.invoiceNumber || null,
            contact_name: xeroInvoice.contact?.name || "Unknown",
            reference: xeroInvoice.reference || null,
            status: mapXeroStatusToBizHub(xeroInvoice.status?.toString() || "DRAFT"),
            currency_code: xeroInvoice.currencyCode?.toString() || "AUD",
            sub_total: xeroInvoice.subTotal || 0,
            total_tax: xeroInvoice.totalTax || 0,
            total: xeroInvoice.total || 0,
            amount_due: xeroInvoice.amountDue || 0,
            date: xeroInvoice.date ? new Date(xeroInvoice.date) : null,
            due_date: xeroInvoice.dueDate ? new Date(xeroInvoice.dueDate) : null
        }
    });

    return bizhubInvoice;
};

export const updateInvoice = async (tenantId: string, bizhubInvoiceId: string, payload: any) => {
    const invoice = await prisma.bizHubInvoice.findUnique({
        where: { id: bizhubInvoiceId }
    });

    if (!invoice) throw new Error("Invoice not found.");
    if (invoice.status !== 'DRAFT') throw new Error("Only DRAFT invoices can be updated.");
    if (!invoice.xero_invoice_id) throw new Error("Invoice has no Xero link.");

    // 1. Update in Xero
    const xeroInvoice = await updateInvoiceInXero(tenantId, invoice.xero_invoice_id, payload);

    if (!xeroInvoice) throw new Error("Failed to update invoice in Xero.");

    // 2. Update local record
    return await prisma.bizHubInvoice.update({
        where: { id: bizhubInvoiceId },
        data: {
            invoice_number: xeroInvoice.invoiceNumber ?? null,
            total: xeroInvoice.total ?? 0,
            amount_due: xeroInvoice.amountDue ?? 0,
            status: mapXeroStatusToBizHub(xeroInvoice.status?.toString() || "DRAFT"),
            updated_at: new Date()
        }
    });
};

export const approveInvoice = async (tenantId: string, bizhubInvoiceId: string) => {
    const invoice = await prisma.bizHubInvoice.findUnique({
        where: { id: bizhubInvoiceId }
    });

    if (!invoice) throw new Error("Invoice not found.");
    if (!invoice.xero_invoice_id) throw new Error("Invoice has no Xero link.");

    const xeroInvoice = await updateInvoiceInXero(tenantId, invoice.xero_invoice_id, { status: "AUTHORISED" });

    return await prisma.bizHubInvoice.update({
        where: { id: bizhubInvoiceId },
        data: {
            status: "AUTHORISED",
            updated_at: new Date()
        }
    });
};

export const voidInvoice = async (tenantId: string, bizhubInvoiceId: string) => {
    const invoice = await prisma.bizHubInvoice.findUnique({
        where: { id: bizhubInvoiceId }
    });

    if (!invoice) throw new Error("Invoice not found.");
    if (!invoice.xero_invoice_id) throw new Error("Invoice has no Xero link.");

    await voidInvoiceInXero(tenantId, invoice.xero_invoice_id);

    return await prisma.bizHubInvoice.update({
        where: { id: bizhubInvoiceId },
        data: {
            status: "VOIDED",
            updated_at: new Date()
        }
    });
};

export const sendInvoiceEmail = async (tenantId: string, bizhubInvoiceId: string) => {
    const invoice = await prisma.bizHubInvoice.findUnique({
        where: { id: bizhubInvoiceId }
    });

    if (!invoice) throw new Error("Invoice not found.");
    if (!invoice.xero_invoice_id) throw new Error("Invoice has no Xero link.");

    return await sendInvoiceEmailViaXero(tenantId, invoice.xero_invoice_id);
};

export const createXeroContactAndSync = async (tenantId: string, contactData: any) => {
    const xeroContact = await createContactInXero(tenantId, contactData);
    
    if (!xeroContact || !xeroContact.contactID) {
        throw new Error("Failed to create contact in Xero.");
    }

    // Upsert into our cached contacts table
    return await prisma.xeroContact.upsert({
        where: {
            tenant_id_xero_contact_id: {
                tenant_id: tenantId,
                xero_contact_id: xeroContact.contactID
            }
        },
        update: {
            name: xeroContact.name || "Unnamed",
            email: xeroContact.emailAddress || null,
            updated_at: new Date()
        },
        create: {
            tenant_id: tenantId,
            xero_contact_id: xeroContact.contactID,
            name: xeroContact.name || "Unnamed",
            email: xeroContact.emailAddress || null
        }
    });
};

const mapXeroStatusToBizHub = (xeroStatus: string): BizHubInvoiceStatusEnum => {
    switch (xeroStatus.toUpperCase()) {
        case 'DRAFT': return 'DRAFT';
        case 'SUBMITTED': return 'SUBMITTED';
        case 'AUTHORISED': return 'AUTHORISED';
        case 'PAID': return 'PAID';
        case 'VOIDED': return 'VOIDED';
        case 'DELETED': return 'DELETED';
        default: return 'DRAFT';
    }
};
