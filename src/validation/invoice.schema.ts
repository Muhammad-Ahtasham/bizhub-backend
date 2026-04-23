import { z } from "zod";

const lineItemSchema = z.object({
  description: z.string().min(1, "Description is required"),
  quantity: z.number().positive("Quantity must be positive"),
  unit_price: z.number().min(0, "Unit price cannot be negative"),
  tax_amount: z.number().min(0).optional().default(0),
  line_total: z.number().min(0).optional(),
  account_code: z.string().optional(),
  item_code: z.string().optional(),
  discount_rate: z.number().min(0).max(100).optional(),
  tracking: z
    .array(
      z.object({
        name: z.string(),
        option: z.string(),
      })
    )
    .optional(),
});

export const createInvoiceSchema = z
  .object({
    buyer_id: z.string().uuid().optional(),
    xero_contact_id: z.string().optional(),
    external_name: z.string().max(255).optional(),
    external_email: z.string().email().max(255).optional(),
    line_items: z.array(lineItemSchema).min(1, "At least one line item is required"),
    date: z.string().optional(),
    due_date: z.string().optional(),
    reference: z.string().max(255).optional(),
    currency_code: z.string().max(10).optional().default("AUD"),
    type: z.enum(["ACCREC", "ACCPAY"]).optional().default("ACCREC"),
    accept_card_payment: z.boolean().optional().default(true),
    accept_bank_transfer: z.boolean().optional().default(true),
    fulfillment_path: z.enum(["xero", "native"]).optional(),
    include_bank_details: z.boolean().optional().default(true),
    line_amount_types: z
      .enum(["Exclusive", "Inclusive", "NoTax"])
      .optional()
      .default("Exclusive"),
    /** Native only: if true, email the invoice immediately (sets status SENT). Default false so you can PATCH while DRAFT, then POST .../send. */
    send_email_on_create: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    const isXero = data.fulfillment_path === "xero";

    if (isXero) {
      if (!data.xero_contact_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "xero_contact_id is mandatory for Xero invoices.",
          path: ["xero_contact_id"],
        });
      }
    } else {
      // Native Path
      if (!data.external_name || !data.external_email) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "external_name and external_email are mandatory for native invoices.",
          path: ["external_name"],
        });
      }
      if (data.xero_contact_id || data.buyer_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Native invoices are strictly for guest users. You cannot provide a xero_contact_id or buyer_id for the native path.",
          path: ["fulfillment_path"],
        });
      }
    }
  });

export const updateInvoiceSchema = z.object({
  line_items: z.array(lineItemSchema).min(1).optional(),
  due_date: z.string().optional(),
  reference: z.string().max(255).optional(),
  external_name: z.string().max(255).optional(),
  external_email: z.string().email().max(255).optional(),
});

export const markAsPaidSchema = z.object({
  payment_method: z.enum(["bank_transfer", "cash", "other"]),
});

export const bankDetailsSchema = z.object({
  bank_name: z.string().max(255).optional(),
  bank_bsb: z.string().max(20).optional(),
  bank_account_no: z.string().max(50).optional(),
  bank_account_name: z.string().max(255).optional(),
});

/** Path param: BizHub `XeroContact.id` or Xero `contactID` (both UUIDs). */
export const xeroContactRefParamSchema = z.string().uuid();

/** Create a contact in Xero and upsert into BizHub cache (requires Xero connected). */
export const createXeroContactSchema = z.object({
  name: z.string().min(1, "Name is required").max(500),
  email: z.string().email().max(255).optional(),
  phone: z.string().max(50).optional(),
});

/** Set invoice workflow status (Xero-backed invoices sync status to Xero where applicable). */
export const invoiceStatusSchema = z.object({
  status: z.enum([
    "DRAFT",
    "SUBMITTED",
    "AUTHORISED",
    "VOIDED",
    "DELETED",
    "SENT",
    "OVERDUE",
  ]),
});

/** Add a currency to the connected Xero organisation (PUT Currencies). */
export const addXeroCurrencySchema = z.object({
  code: z
    .string()
    .length(3, "Use a 3-letter ISO currency code (e.g. AUD)")
    .transform((s) => s.toUpperCase()),
  description: z.string().max(255).optional(),
});

export const invoiceFilterSchema = z.object({
  status: z.string().optional(),
  fulfillment_path: z.enum(["xero", "native"]).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(50),
});

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>;
export type MarkAsPaidInput = z.infer<typeof markAsPaidSchema>;
export type BankDetailsInput = z.infer<typeof bankDetailsSchema>;
export type InvoiceFilterInput = z.infer<typeof invoiceFilterSchema>;
export type AddXeroCurrencyInput = z.infer<typeof addXeroCurrencySchema>;
export type CreateXeroContactInput = z.infer<typeof createXeroContactSchema>;
export type InvoiceStatusInput = z.infer<typeof invoiceStatusSchema>;
