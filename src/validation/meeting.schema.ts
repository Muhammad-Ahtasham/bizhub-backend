import { z } from "zod";

export const CreateMeetingSchema = z.object({
  title: z.string().min(2, "Title must be at least 2 characters").max(255),
  description: z.string().max(5000).optional(),
  date: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid date format",
  }),
  startTime: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid start time format",
  }),
  endTime: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid end time format",
  }),
  timezone: z.string().max(100).default("UTC"),
  internalStaffIds: z.array(z.string().uuid("Invalid staff ID")).optional().default([]),
  buyerId: z.string().uuid("Invalid buyer ID").optional(),
  includeAdmin: z.boolean().optional().default(false),
  externalEmails: z.array(z.string().email("Invalid email address")).optional().default([]),
}).superRefine((data, ctx) => {
  const start = new Date(data.startTime);
  const end = new Date(data.endTime);
  
  if (end <= start) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "End time must be after start time",
      path: ["endTime"],
    });
  }

  const hasParticipants = 
    (data.internalStaffIds && data.internalStaffIds.length > 0) || 
    data.buyerId || 
    data.includeAdmin ||
    (data.externalEmails && data.externalEmails.length > 0);

  if (!hasParticipants) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "At least one participant (Staff, Buyer, or External Email) is required",
      path: ["internalStaffIds"],
    });
  }
});

// Zod v4: .partial() cannot be used on schemas with superRefine — defined independently
export const UpdateMeetingSchema = z.object({
  title: z.string().min(2).max(255).optional(),
  description: z.string().max(5000).optional(),
  date: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid date format",
  }).optional(),
  startTime: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid start time format",
  }).optional(),
  endTime: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid end time format",
  }).optional(),
  timezone: z.string().max(100).optional(),
  internalStaffIds: z.array(z.string().uuid()).optional(),
  buyerId: z.string().uuid().optional(),
  includeAdmin: z.boolean().optional(),
  externalEmails: z.array(z.string().email()).optional(),
});

export const AddParticipantSchema = z.object({
  staffId: z.string().uuid("Invalid staff ID").optional(),
  buyerId: z.string().uuid("Invalid buyer ID").optional(),
  tenantId: z.string().uuid("Invalid tenant ID").optional(),
  email: z.string().email("Invalid email address").optional(),
}).superRefine((data, ctx) => {
  const provided = [data.staffId, data.buyerId, data.tenantId, data.email].filter(Boolean).length;
  if (provided !== 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Exactly one of staffId, buyerId, or email must be provided",
      path: ["staffId"],
    });
  }
});

export type CreateMeetingInput = z.infer<typeof CreateMeetingSchema>;
export type UpdateMeetingInput = z.infer<typeof UpdateMeetingSchema>;
export type AddParticipantInput = z.infer<typeof AddParticipantSchema>;
