import PDFDocument from "pdfkit";
import { uploadToS3 } from "../utils/s3.js";
import type { Readable } from "stream";

interface LineItem {
  description: string;
  quantity: number;
  unit_price: number;
  tax_amount?: number | undefined;
  line_total: number;
  discount_rate?: number;
}

interface InvoicePdfData {
  invoiceNumber: string;
  tenantName: string;
  tenantEmail: string;
  tenantPhone: string | null;
  contactName: string;
  contactEmail: string | null;
  lineItems: LineItem[];
  subTotal: number;
  totalTax: number;
  total: number;
  currencyCode: string;
  date: Date;
  dueDate: Date;
  reference: string | null;
  bankName: string | null;
  bankBsb: string | null;
  bankAccountNo: string | null;
  bankAccountName: string | null;
  stripePaymentUrl?: string;
  tenantId: string;
}

const COLORS = {
  primary: "#1a1a2e",
  accent: "#0f3460",
  highlight: "#e94560",
  lightBg: "#f8f9fc",
  tableBorder: "#dee2e6",
  tableHeader: "#1a1a2e",
  textDark: "#212529",
  textMuted: "#6c757d",
  white: "#ffffff",
};

const formatCurrency = (amount: number, code: string) => {
  const symbols: Record<string, string> = { AUD: "$", USD: "$", EUR: "€", GBP: "£", NZD: "$" };
  const symbol = symbols[code] || "$";
  return `${symbol}${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatDate = (date: Date) => {
  return new Date(date).toLocaleDateString("en-AU", { day: "2-digit", month: "short", year: "numeric" });
};

export const generateInvoicePdf = async (
  data: InvoicePdfData,
  options?: { publicRead?: boolean }
): Promise<string> => {
  const doc = new PDFDocument({ size: "A4", margin: 50 });
  const chunks: Buffer[] = [];

  return new Promise((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", async () => {
      try {
        const buffer = Buffer.concat(chunks);
        const multerFile: Express.Multer.File = {
          fieldname: "pdf",
          originalname: `invoice_${data.invoiceNumber}.pdf`,
          encoding: "7bit",
          mimetype: "application/pdf",
          buffer,
          size: buffer.length,
          stream: null as unknown as Readable,
          destination: "",
          filename: "",
          path: "",
        };

        const url = await uploadToS3({
          tenantId: data.tenantId,
          folder: "invoices",
          module: "billing",
          file: multerFile,
          publicRead: options?.publicRead === true,
        });

        resolve(url);
      } catch (err) {
        reject(err);
      }
    });
    doc.on("error", reject);

    const pageWidth = doc.page.width - 100; // 50 margin each side
    const leftCol = 50;
    const rightCol = 350;

    // ─── Header Bar ───
    doc
      .rect(0, 0, doc.page.width, 100)
      .fill(COLORS.primary);

    doc
      .fontSize(28)
      .font("Helvetica-Bold")
      .fillColor(COLORS.white)
      .text("INVOICE", leftCol, 35, { width: 200 });

    doc
      .fontSize(10)
      .font("Helvetica")
      .fillColor(COLORS.white)
      .text(data.tenantName, rightCol, 30, { width: 200, align: "right" });

    if (data.tenantEmail) {
      doc.text(data.tenantEmail, rightCol, 45, { width: 200, align: "right" });
    }
    if (data.tenantPhone) {
      doc.text(data.tenantPhone, rightCol, 58, { width: 200, align: "right" });
    }

    // ─── Invoice Meta (two columns) ───
    let y = 120;

    // Left: Bill To
    doc
      .fontSize(9)
      .font("Helvetica-Bold")
      .fillColor(COLORS.textMuted)
      .text("BILL TO", leftCol, y);

    y += 15;
    doc
      .fontSize(12)
      .font("Helvetica-Bold")
      .fillColor(COLORS.textDark)
      .text(data.contactName, leftCol, y);

    y += 16;
    if (data.contactEmail) {
      doc
        .fontSize(9)
        .font("Helvetica")
        .fillColor(COLORS.textMuted)
        .text(data.contactEmail, leftCol, y);
      y += 13;
    }

    // Right: Invoice details
    let ry = 120;
    const detailLabelX = rightCol;
    const detailValueX = rightCol + 100;

    const detailRow = (label: string, value: string) => {
      doc
        .fontSize(9)
        .font("Helvetica")
        .fillColor(COLORS.textMuted)
        .text(label, detailLabelX, ry, { width: 95, align: "right" });
      doc
        .fontSize(9)
        .font("Helvetica-Bold")
        .fillColor(COLORS.textDark)
        .text(value, detailValueX, ry, { width: 100, align: "right" });
      ry += 16;
    };

    detailRow("Invoice #", data.invoiceNumber);
    detailRow("Date", formatDate(data.date));
    detailRow("Due Date", formatDate(data.dueDate));
    if (data.reference) detailRow("Reference", data.reference);

    // Amount due highlight box
    ry += 5;
    doc
      .roundedRect(detailValueX - 5, ry, 110, 30, 4)
      .fill(COLORS.highlight);

    doc
      .fontSize(9)
      .font("Helvetica")
      .fillColor(COLORS.white)
      .text("AMOUNT DUE", detailValueX, ry + 4, { width: 100, align: "center" });

    doc
      .fontSize(11)
      .font("Helvetica-Bold")
      .text(formatCurrency(data.total, data.currencyCode), detailValueX, ry + 16, { width: 100, align: "center" });

    // ─── Divider ───
    y = Math.max(y, ry + 50) + 10;
    doc
      .moveTo(leftCol, y)
      .lineTo(leftCol + pageWidth, y)
      .lineWidth(0.5)
      .strokeColor(COLORS.tableBorder)
      .stroke();

    y += 15;

    // ─── Line Items Table ───
    const colWidths = { desc: 200, qty: 55, price: 80, tax: 70, total: 85 };
    const colX = {
      desc: leftCol,
      qty: leftCol + colWidths.desc,
      price: leftCol + colWidths.desc + colWidths.qty,
      tax: leftCol + colWidths.desc + colWidths.qty + colWidths.price,
      total: leftCol + colWidths.desc + colWidths.qty + colWidths.price + colWidths.tax,
    };

    // Table header
    doc
      .rect(leftCol, y, pageWidth, 22)
      .fill(COLORS.tableHeader);

    doc.fontSize(8).font("Helvetica-Bold").fillColor(COLORS.white);
    doc.text("DESCRIPTION", colX.desc + 8, y + 7, { width: colWidths.desc - 8 });
    doc.text("QTY", colX.qty, y + 7, { width: colWidths.qty, align: "center" });
    doc.text("UNIT PRICE", colX.price, y + 7, { width: colWidths.price, align: "right" });
    doc.text("TAX", colX.tax, y + 7, { width: colWidths.tax, align: "right" });
    doc.text("TOTAL", colX.total, y + 7, { width: colWidths.total - 5, align: "right" });

    y += 22;

    // Table rows
    data.lineItems.forEach((item, idx) => {
      const rowHeight = 25;
      const lineTotal = item.line_total || item.quantity * item.unit_price + (item.tax_amount ?? 0);

      // Alternating row background
      if (idx % 2 === 0) {
        doc.rect(leftCol, y, pageWidth, rowHeight).fill(COLORS.lightBg);
      }

      doc.fontSize(9).font("Helvetica").fillColor(COLORS.textDark);
      doc.text(item.description, colX.desc + 8, y + 8, { width: colWidths.desc - 16 });
      
      if (item.discount_rate) {
        doc.fontSize(7).fillColor(COLORS.textMuted).text(`Discount: ${item.discount_rate}%`, colX.desc + 8, y + 18);
      }
      doc.text(String(item.quantity), colX.qty, y + 8, { width: colWidths.qty, align: "center" });
      doc.text(formatCurrency(item.unit_price, data.currencyCode), colX.price, y + 8, {
        width: colWidths.price,
        align: "right",
      });
      doc.text(formatCurrency(item.tax_amount ?? 0, data.currencyCode), colX.tax, y + 8, {
        width: colWidths.tax,
        align: "right",
      });
      doc.text(formatCurrency(lineTotal, data.currencyCode), colX.total, y + 8, {
        width: colWidths.total - 5,
        align: "right",
      });

      y += rowHeight;
    });

    // Table bottom border
    doc
      .moveTo(leftCol, y)
      .lineTo(leftCol + pageWidth, y)
      .lineWidth(0.5)
      .strokeColor(COLORS.tableBorder)
      .stroke();

    // ─── Totals Section ───
    y += 15;
    const totalsX = colX.tax;
    const totalsValX = colX.total;

    const totalRow = (label: string, value: string, bold = false) => {
      doc
        .fontSize(10)
        .font(bold ? "Helvetica-Bold" : "Helvetica")
        .fillColor(COLORS.textDark)
        .text(label, totalsX, y, { width: colWidths.tax, align: "right" });
      doc.text(value, totalsValX, y, { width: colWidths.total - 5, align: "right" });
      y += 18;
    };

    totalRow("Subtotal", formatCurrency(data.subTotal, data.currencyCode));
    totalRow("Tax", formatCurrency(data.totalTax, data.currencyCode));

    // Total highlight
    doc
      .moveTo(totalsX, y - 3)
      .lineTo(leftCol + pageWidth, y - 3)
      .lineWidth(1)
      .strokeColor(COLORS.primary)
      .stroke();

    y += 3;
    totalRow("Total Due", formatCurrency(data.total, data.currencyCode), true);

    // ─── Payment Details ───
    const hasBankDetails = data.bankName || data.bankBsb || data.bankAccountNo;
    if (hasBankDetails || data.stripePaymentUrl) {
      y += 15;
      doc
        .moveTo(leftCol, y)
        .lineTo(leftCol + pageWidth, y)
        .lineWidth(0.5)
        .strokeColor(COLORS.tableBorder)
        .stroke();

      y += 15;
      doc
        .fontSize(11)
        .font("Helvetica-Bold")
        .fillColor(COLORS.primary)
        .text("Payment Details", leftCol, y);

      y += 18;

      if (hasBankDetails) {
        doc.fontSize(9).font("Helvetica").fillColor(COLORS.textDark);
        if (data.bankName) { doc.text(`Bank: ${data.bankName}`, leftCol, y); y += 14; }
        if (data.bankBsb) { doc.text(`BSB: ${data.bankBsb}`, leftCol, y); y += 14; }
        if (data.bankAccountNo) { doc.text(`Account Number: ${data.bankAccountNo}`, leftCol, y); y += 14; }
        if (data.bankAccountName) { doc.text(`Account Name: ${data.bankAccountName}`, leftCol, y); y += 14; }
      }

      if (data.stripePaymentUrl) {
        y += 5;
        doc
          .fontSize(9)
          .font("Helvetica-Bold")
          .fillColor(COLORS.accent)
          .text("Pay online: ", leftCol, y, { continued: true })
          .font("Helvetica")
          .fillColor(COLORS.highlight)
          .text(data.stripePaymentUrl);
        y += 14;
      }
    }

    // ─── Footer ───
    const footerY = doc.page.height - 60;
    doc
      .moveTo(leftCol, footerY)
      .lineTo(leftCol + pageWidth, footerY)
      .lineWidth(0.5)
      .strokeColor(COLORS.tableBorder)
      .stroke();

    doc
      .fontSize(9)
      .font("Helvetica")
      .fillColor(COLORS.textMuted)
      .text("Thank you for your business.", leftCol, footerY + 10, { width: pageWidth, align: "center" });

    doc
      .fontSize(7)
      .text(`Generated by BizHub on ${formatDate(new Date())}`, leftCol, footerY + 25, {
        width: pageWidth,
        align: "center",
      });

    doc.end();
  });
};
