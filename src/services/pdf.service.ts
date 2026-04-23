import PDFDocument from "pdfkit";
import { uploadToS3 } from "../utils/s3.js";
import type { Readable } from "stream";

interface AppraisalPdfData {
  id: string;
  tenantId: string;
  tenantName: string;
  make: string;
  model: string;
  year: number;
  vin?: string | null;
  engine_number: string;
  color: string;
  odometer?: number | null;
  transmission?: string | null;
  condition?: string | null;
  condition_notes?: string | null;
  service_history?: string | null;
  keys?: number | null;
  known_damage?: string | null;
  offer_price: number;
  staffName?: string | null;
  finalizedAt: Date;
  photoUrls: string[];
}

/**
 * Generates a PDF summary of a finalized appraisal and uploads it to S3.
 * Returns the S3 URL of the generated PDF.
 */
export const generateAndUploadPdf = async (data: AppraisalPdfData): Promise<string> => {
  const doc = new PDFDocument({ size: "A4", margin: 50 });
  const chunks: Buffer[] = [];

  return new Promise((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", async () => {
      try {
        const buffer = Buffer.concat(chunks);
        const multerFile: Express.Multer.File = {
          fieldname: "pdf",
          originalname: `appraisal_${data.id}.pdf`,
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
          folder: `${data.make}_${data.model}_${data.year}`,
          module: "appraisals",
          file: multerFile,
        });

        resolve(url);
      } catch (err) {
        reject(err);
      }
    });
    doc.on("error", reject);

    // Header
    doc
      .fontSize(20)
      .font("Helvetica-Bold")
      .text("Car Appraisal Report", { align: "center" })
      .moveDown(0.5);

    doc
      .fontSize(10)
      .font("Helvetica")
      .text(`Generated: ${data.finalizedAt.toLocaleDateString()}`, { align: "center" })
      .moveDown(1.5);

    // Dealership
    doc.fontSize(12).font("Helvetica-Bold").text("Dealership");
    doc.fontSize(10).font("Helvetica").text(data.tenantName).moveDown(1);

    // Vehicle Info
    doc.fontSize(12).font("Helvetica-Bold").text("Vehicle Information");
    const vehicleFields = [
      ["Make", data.make],
      ["Model", data.model],
      ["Year", String(data.year)],
      ["VIN", data.vin ?? "N/A"],
      ["Engine Number", data.engine_number],
      ["Color", data.color],
      ["Odometer", data.odometer != null ? `${data.odometer.toLocaleString()} km` : "N/A"],
      ["Transmission", data.transmission ?? "N/A"],
    ];
    doc.fontSize(10).font("Helvetica");
    for (const [label, value] of vehicleFields) {
      doc.text(`${label}: ${value}`);
    }
    doc.moveDown(1);

    // Condition
    doc.fontSize(12).font("Helvetica-Bold").text("Condition Assessment");
    doc.fontSize(10).font("Helvetica");
    doc.text(`Overall Condition: ${data.condition ?? "N/A"}`);
    if (data.condition_notes) doc.text(`Condition Notes: ${data.condition_notes}`);
    doc.text(`Service History: ${data.service_history ?? "N/A"}`);
    doc.text(`Number of Keys: ${data.keys ?? "N/A"}`);
    if (data.known_damage) doc.text(`Known Damage: ${data.known_damage}`);
    doc.moveDown(1);

    // Offer
    doc.fontSize(14).font("Helvetica-Bold").text("Offer Price");
    doc
      .fontSize(16)
      .font("Helvetica-Bold")
      .text(`$${data.offer_price.toLocaleString("en-US", { minimumFractionDigits: 2 })}`)
      .moveDown(1);

    // Appraiser
    if (data.staffName) {
      doc.fontSize(10).font("Helvetica").text(`Appraiser: ${data.staffName}`);
    }

    doc.end();
  });
};
