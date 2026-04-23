import nodemailer from "nodemailer";

interface SendInviteEmailParams {
  to: string;
  magicLink: string;
  description?: string | null;
  senderName: string;
  sectorName: string;
}

interface SendExternalShareParams {
  to: string;
  shareLink: string;
  itemName: string;
  tenantName: string;
}

interface SendOtpEmailParams {
  to: string;
  otp: string;
  userName: string;
}

/**
 * Creates a transporter config. Uses real SMTP env vars if available.
 * Otherwise, generates a free Ethereal test inbox automatically.
 */
const getTransporter = async () => {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    throw new Error(
      "Missing real SMTP Configuration! Please configure SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS in your .env file to send real emails."
    );
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === "true", // usually true for port 465, false for port 587
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
};

/**
 * Sends the secure magic link via email.
 */
export const sendInviteEmail = async (params: SendInviteEmailParams) => {
  const transporter = await getTransporter();

  const htmlTemplate = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
      <h2 style="color: #333 text-align: center;">You've been invited!</h2>
      <p style="color: #555; font-size: 16px;">
        <strong>${params.senderName}</strong> has invited you to join the <strong>${params.sectorName}</strong> sector.
      </p>
      
      ${params.description ? `<p style="padding: 15px; background: #f9f9f9; font-style: italic;">"${params.description}"</p>` : ""}
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${params.magicLink}" 
           style="background-color: #007bff; color: white; padding: 14px 28px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px; display: inline-block;">
          Accept Invitation & Sign Up
        </a>
      </div>
      
      <p style="color: #888; font-size: 12px; text-align: center; margin-top: 40px;">
        This secure link will expire in 48 hours. If you did not request this invite, please ignore this email.
      </p>
    </div>
  `;

  const info = await transporter.sendMail({
    from: '"BizHub Platform" <noreply@bizhub.local>',
    to: params.to,
    subject: `Invitation to join ${params.sectorName}`,
    html: htmlTemplate,
  });

  console.log("-----------------------------------------");
  console.log(`Message sent successfully to ${params.to}! 📧`);
  console.log("-----------------------------------------");

  return info;
};

/**
 * Sends a secure document sharing link via email.
 */
export const sendExternalShareEmail = async (params: SendExternalShareParams) => {
  const transporter = await getTransporter();

  const htmlTemplate = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
      <h2 style="color: #333; text-align: center;">Secure Document Shared With You</h2>
      <p style="color: #555; font-size: 16px;">
        <strong>${params.tenantName}</strong> has shared <strong>"${params.itemName}"</strong> with you via BizHub.
      </p>
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${params.shareLink}" 
           style="background-color: #28a745; color: white; padding: 14px 28px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px; display: inline-block;">
          View Document
        </a>
      </div>
      
      <p style="color: #888; font-size: 12px; text-align: center; margin-top: 40px;">
        This is a secure link. If you did not expect this document, please ignore this email.
      </p>
    </div>
  `;

  const info = await transporter.sendMail({
    from: '"BizHub Document Centre" <noreply@bizhub.local>',
    to: params.to,
    subject: `Document Shared: ${params.itemName}`,
    html: htmlTemplate,
  });

  return info;
};

/**
 * Sends a one-time password (OTP) for password reset.
 */
export const sendOtpEmail = async (params: SendOtpEmailParams) => {
  const transporter = await getTransporter();

  const htmlTemplate = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
      <h2 style="color: #333; text-align: center;">Password Reset Request</h2>
      <p style="color: #555; font-size: 16px;">
        Hello <strong>${params.userName}</strong>,
      </p>
      <p style="color: #555; font-size: 16px;">
        You requested to reset your password. Use the following 6-digit OTP to proceed:
      </p>
      
      <div style="text-align: center; margin: 30px 0;">
        <span style="background-color: #f8f9fa; color: #333; padding: 15px 30px; border: 2px dashed #007bff; border-radius: 6px; font-weight: bold; font-size: 24px; letter-spacing: 5px; display: inline-block;">
          ${params.otp}
        </span>
      </div>
      
      <p style="color: #888; font-size: 12px; text-align: center; margin-top: 40px;">
        This OTP will expire in 10 minutes. If you did not request a password reset, please ignore this email.
      </p>
    </div>
  `;

  const info = await transporter.sendMail({
    from: '"BizHub Security" <noreply@bizhub.local>',
    to: params.to,
    subject: "Your Password Reset OTP",
    html: htmlTemplate,
  });

  console.log("-----------------------------------------");
  console.log(`OTP sent successfully to ${params.to}! 🔑`);
  console.log("-----------------------------------------");

  return info;
};

interface SendESignExternalEmailParams {
  to: string;
  signLink: string;
  docName: string;
}

/**
 * Sends an email with a secure link to sign a document externally.
 */
export const sendESignExternalEmail = async (params: SendESignExternalEmailParams) => {
  const transporter = await getTransporter();

  const htmlTemplate = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
      <h2 style="color: #333; text-align: center;">Signature Requested</h2>
      <p style="color: #555; font-size: 16px;">
        You have been requested to review and sign the following document: <strong>"${params.docName}"</strong>.
      </p>
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${params.signLink}" 
           style="background-color: #f39c12; color: white; padding: 14px 28px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px; display: inline-block;">
          Review and Sign Document
        </a>
      </div>
      
      <p style="color: #888; font-size: 12px; text-align: center; margin-top: 40px;">
        This is a highly secure link. Do not forward this email to anyone else.
      </p>
    </div>
  `;

  const info = await transporter.sendMail({
    from: '"BizHub E-Sign" <noreply@bizhub.local>',
    to: params.to,
    subject: `Signature Requested: ${params.docName}`,
    html: htmlTemplate,
  });

  return info;
};

// ─────────────────────────────────────────────
// Invoice Email (BizHub Native Path)
// ─────────────────────────────────────────────

interface SendInvoiceEmailParams {
  to: string;
  tenantName: string;
  invoiceNumber: string;
  total: number;
  currencyCode: string;
  dueDate: Date;
  pdfUrl?: string;
  pdfBuffer?: Buffer; // Raw PDF data from Xero or other sources
  paymentUrl?: string;
  bankName?: string;
  bankBsb?: string;
  bankAccountNo?: string;
  bankAccountName?: string;
  attachments?: Array<{ filename: string; path?: string; content?: Buffer | string }>;
}

export const sendInvoiceEmail = async (params: SendInvoiceEmailParams) => {
  const transporter = await getTransporter();

  const formattedTotal = `$${params.total.toLocaleString("en-US", { minimumFractionDigits: 2 })} ${params.currencyCode}`;
  const formattedDate = new Date(params.dueDate).toLocaleDateString("en-AU", {
    day: "2-digit", month: "short", year: "numeric",
  });

  const mailAttachments: any[] = params.attachments || [];

  // Add PDF buffer if provided
  if (params.pdfBuffer) {
    mailAttachments.push({
      filename: `invoice-${params.invoiceNumber}.pdf`,
      content: params.pdfBuffer
    });
  }

  const hasBankDetails = params.bankName || params.bankBsb || params.bankAccountNo;
  const bankSection = hasBankDetails ? `
    <div style="background: #f8f9fa; padding: 16px; border-radius: 8px; margin-top: 20px;">
      <p style="font-size: 13px; font-weight: bold; color: #333; margin: 0 0 8px 0;">Bank Transfer Details</p>
      ${params.bankName ? `<p style="font-size: 12px; color: #555; margin: 2px 0;">Bank: <strong>${params.bankName}</strong></p>` : ""}
      ${params.bankBsb ? `<p style="font-size: 12px; color: #555; margin: 2px 0;">BSB: <strong>${params.bankBsb}</strong></p>` : ""}
      ${params.bankAccountNo ? `<p style="font-size: 12px; color: #555; margin: 2px 0;">Account: <strong>${params.bankAccountNo}</strong></p>` : ""}
      ${params.bankAccountName ? `<p style="font-size: 12px; color: #555; margin: 2px 0;">Account Name: <strong>${params.bankAccountName}</strong></p>` : ""}
      <p style="font-size: 11px; color: #888; margin: 8px 0 0 0;">Please use invoice number <strong>${params.invoiceNumber}</strong> as the payment reference.</p>
    </div>
  ` : "";

  const payNowButton = params.paymentUrl ? `
    <div style="text-align: center; margin: 25px 0;">
      <a href="${params.paymentUrl}" 
         style="background-color: #e94560; color: white; padding: 14px 40px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px; display: inline-block;">
        Pay Now Online
      </a>
    </div>
  ` : "";

  const pdfLink = params.pdfUrl ? `
    <div style="text-align: center; margin: 15px 0;">
      <a href="${params.pdfUrl}" 
         style="color: #0f3460; font-size: 13px; text-decoration: underline;">
        Download Invoice PDF
      </a>
    </div>
  ` : "";

  const htmlTemplate = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #eee; border-radius: 12px; overflow: hidden;">
      <div style="background: #1a1a2e; padding: 30px 25px;">
        <h1 style="color: #fff; margin: 0; font-size: 20px;">Invoice from ${params.tenantName}</h1>
      </div>
      
      <div style="padding: 25px;">
        <div style="background: #f0f4ff; border-left: 4px solid #0f3460; padding: 16px; border-radius: 0 8px 8px 0; margin-bottom: 20px;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="font-size: 13px; color: #555; padding: 3px 0;">Invoice #</td>
              <td style="font-size: 13px; font-weight: bold; color: #333; text-align: right;">${params.invoiceNumber}</td>
            </tr>
            <tr>
              <td style="font-size: 13px; color: #555; padding: 3px 0;">Amount Due</td>
              <td style="font-size: 16px; font-weight: bold; color: #e94560; text-align: right;">${formattedTotal}</td>
            </tr>
            <tr>
              <td style="font-size: 13px; color: #555; padding: 3px 0;">Due Date</td>
              <td style="font-size: 13px; font-weight: bold; color: #333; text-align: right;">${formattedDate}</td>
            </tr>
          </table>
        </div>

        ${payNowButton}
        ${pdfLink}
        ${bankSection}
      </div>

      <div style="background: #f8f9fa; padding: 15px 25px; text-align: center;">
        <p style="font-size: 11px; color: #888; margin: 0;">
          This invoice was generated by ${params.tenantName} via BizHub. If you have questions, please contact them directly.
        </p>
      </div>
    </div>
  `;

  const info = await transporter.sendMail({
    from: `"${params.tenantName} via BizHub" <noreply@bizhub.local>`,
    to: params.to,
    subject: `Invoice ${params.invoiceNumber} from ${params.tenantName} - ${formattedTotal}`,
    html: htmlTemplate,
    attachments: mailAttachments,
  });

  console.log(`Invoice email sent to ${params.to} for ${params.invoiceNumber}`);
  return info;
};

interface SendStaffInviteEmailParams {
  to: string;
  magicLink: string;
  tenantName: string;
}

/**
 * Sends a secure email invitation to a new Staff member.
 */
export const sendStaffInviteEmail = async (params: SendStaffInviteEmailParams) => {
  const transporter = await getTransporter();

  const htmlTemplate = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
      <h2 style="color: #333 text-align: center;">Welcome to the Team!</h2>
      <p style="color: #555; font-size: 16px;">
        <strong>${params.tenantName}</strong> has invited you to join their team on BizHub as a Staff Member.
      </p>
      
      <p style="color: #555; font-size: 16px;">
        Please click the secure link below to set up your profile and choose your password.
      </p>
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${params.magicLink}" 
           style="background-color: #6c5ce7; color: white; padding: 14px 28px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px; display: inline-block;">
          Create My Account
        </a>
      </div>
      
      <p style="color: #888; font-size: 12px; text-align: center; margin-top: 40px;">
        This secure link will expire in 48 hours. If you was not expecting this invite, please ignore this email.
      </p>
    </div>
  `;

  const info = await transporter.sendMail({
    from: '"BizHub Team" <noreply@bizhub.local>',
    to: params.to,
    subject: `Invitation to join ${params.tenantName}`,
    html: htmlTemplate,
  });

  return info;
};
