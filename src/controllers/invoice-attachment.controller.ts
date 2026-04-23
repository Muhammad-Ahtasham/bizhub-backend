import type { Request, Response } from "express";
import { prisma } from "../prisma.js";
import { uploadToS3, deleteFromS3 } from "../utils/s3.js";
import { createAttachmentInXero } from "../services/xero.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";

/**
 * Upload an attachment to an invoice (S3 + Xero Sync)
 */
export const uploadAttachment = async (req: Request, res: Response) => {
  try {
    const invoiceId = req.params.id as string;
    const tenantId = await resolveTenantId(req);
    const file = req.file;

    if (!tenantId) {
      return res.status(401).json({ error: "Tenant not found." });
    }

    if (!file) {
      return res.status(400).json({ error: "No file uploaded." });
    }

    const invoice = await prisma.bizHubInvoice.findUnique({
      where: { id: invoiceId },
    });

    if (!invoice || invoice.tenant_id !== tenantId) {
      return res.status(404).json({ error: "Invoice not found." });
    }

    const folderPath = `invoices/${invoiceId}/attachments`;

    // 1. Upload to S3
    const s3Url = await uploadToS3({
      tenantId,
      module: "billing",
      folder: folderPath,
      file,
    });

    // 2. Sync to Xero if invoice is linked
    let xeroAttachmentId = null;
    if (invoice.xero_invoice_id) {
      try {
        const xeroAttach = await createAttachmentInXero(
          tenantId,
          invoice.xero_invoice_id,
          file.buffer,
          file.originalname,
          file.mimetype
        );
        xeroAttachmentId = (xeroAttach as any)?.attachmentID || null;
      } catch (xeroErr) {
        console.error("Xero Attachment Sync Error:", xeroErr);
      }
    }

    // 3. Save to DB
    const attachment = await prisma.invoiceAttachment.create({
      data: {
        invoice_id: invoiceId,
        name: file.originalname,
        url: s3Url,
        size: file.size,
        mimetype: file.mimetype,
        xero_attachment_id: xeroAttachmentId ? String(xeroAttachmentId) : null,
      },
    });

    return res.status(201).json(attachment);
  } catch (error: any) {
    console.error("uploadAttachment Error:", error);
    return res.status(500).json({ error: "Internal server error during upload." });
  }
};

/**
 * List all attachments for an invoice
 */
export const listAttachments = async (req: Request, res: Response) => {
  try {
    const invoiceId = req.params.id as string;
    const tenantId = await resolveTenantId(req);

    if (!tenantId) {
      return res.status(401).json({ error: "Tenant not found." });
    }

    const invoice = await prisma.bizHubInvoice.findUnique({
      where: { id: invoiceId },
    });

    if (!invoice || invoice.tenant_id !== tenantId) {
      return res.status(404).json({ error: "Invoice not found." });
    }

    const attachments = await prisma.invoiceAttachment.findMany({
      where: { invoice_id: invoiceId },
      orderBy: { created_at: "desc" },
    });

    return res.json(attachments);
  } catch (error) {
    return res.status(500).json({ error: "Failed to list attachments." });
  }
};

/**
 * Delete an attachment (S3 + DB)
 */
export const deleteAttachment = async (req: Request, res: Response) => {
  try {
    const attachmentId = req.params.attachmentId as string;
    const tenantId = await resolveTenantId(req);

    if (!tenantId) {
      return res.status(401).json({ error: "Tenant not found." });
    }

    const attachment = await prisma.invoiceAttachment.findUnique({
      where: { id: attachmentId },
      include: { invoice: true },
    });

    if (!attachment || (attachment.invoice as any).tenant_id !== tenantId) {
      return res.status(404).json({ error: "Attachment not found." });
    }

    // 1. Delete from S3
    await deleteFromS3(attachment.url);

    // 2. Delete from DB
    await prisma.invoiceAttachment.delete({
      where: { id: attachmentId },
    });

    return res.json({ message: "Attachment deleted successfully." });
  } catch (error) {
    return res.status(500).json({ error: "Failed to delete attachment." });
  }
};
