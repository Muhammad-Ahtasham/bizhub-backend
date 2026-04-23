import { z } from "zod";
import { FeatureEnum } from "../generated/prisma/enums.js";

export const UserRoleEnum = z.enum(["Admin", "Buyer", "Staff"]);
export const SubscriptionStatusEnum = z.enum(["active", "trialling", "expired"]);
export const AppraisalStatusEnum = z.enum(["DRAFT", "SUBMITTED", "EDIT_REQUESTED", "FINALIZED"]);
export const OfferStatusEnum = z.enum(["pending", "accepted", "declined"]);

export const CreateSectorSchema = z.object({
  name: z.string().min(2, "Sector name must be at least 2 characters").max(100),
  base_price: z
    .number()
    .positive("Base price must be positive")
    .multipleOf(0.01, "Max 2 decimal places"),
  stripe_monthly_price_id: z.string().min(1, "Stripe monthly price ID is required"),
  stripe_yearly_price_id: z.string().min(1, "Stripe yearly price ID is required"),
});

export const UpdateSectorSchema = CreateSectorSchema.partial();

export type CreateSectorInput = z.infer<typeof CreateSectorSchema>;
export type UpdateSectorInput = z.infer<typeof UpdateSectorSchema>;

export const CreateTenantSchema = z.object({
  name: z.string().min(2, "Company name must be at least 2 characters").max(255),
  full_name: z.string().min(2, "Admin full name must be at least 2 characters").max(255),
  email: z.string().email("Invalid email address").max(255),
  password: z.string().min(6, "Password must be at least 6 characters").max(255),
  phone_number: z.string().max(50).optional(),
  sector_id: z.string().uuid("Invalid sector ID"),
  subscription_status: SubscriptionStatusEnum.default("trialling"),
});

export const CreateSubscriptionSignupSchema = z.object({
  name: z.string().min(2, "Company name must be at least 2 characters").max(255),
  full_name: z.string().min(2, "Admin full name must be at least 2 characters").max(255),
  email: z.string().email("Invalid email address").max(255),
  password: z.string().min(6, "Password must be at least 6 characters").max(255),
  phone_number: z.string().max(50).optional(),
  sector_id: z.string().uuid("Invalid sector ID"),
  interval: z.enum(["monthly", "yearly"]),
});

export type CreateSubscriptionSignupInput = z.infer<typeof CreateSubscriptionSignupSchema>;

export const UpdateTenantSchema = CreateTenantSchema.partial();

/** Logged-in tenant: safe profile fields (no password / email here). */
export const PatchTenantMeSchema = z.object({
  name: z.string().min(2, "Company name must be at least 2 characters").max(255).optional(),
  full_name: z.string().min(2, "Admin full name must be at least 2 characters").max(255).optional(),
  phone_number: z.string().max(50).optional(),
});

export type PatchTenantMeInput = z.infer<typeof PatchTenantMeSchema>;

export const PaySubscriptionSchema = z.object({
  amount: z.number().positive("Payment amount must be positive").multipleOf(0.01)
});

export type PaySubscriptionInput = z.infer<typeof PaySubscriptionSchema>;

export type CreateTenantInput = z.infer<typeof CreateTenantSchema>;
export type UpdateTenantInput = z.infer<typeof UpdateTenantSchema>;

export const CreateUserSchema = z.object({
  tenant_id: z.string().uuid("Invalid tenant ID"),
  full_name: z.string().min(2, "Name must be at least 2 characters").max(255),
  email: z.string().email("Invalid email address").max(255),
  role: UserRoleEnum.default("Staff"),
});

export const UpdateUserSchema = CreateUserSchema.partial();

export type CreateUserInput = z.infer<typeof CreateUserSchema>;
export type UpdateUserInput = z.infer<typeof UpdateUserSchema>;

// ─────────────────────────────────────────────
// Appraisal Workflow Schemas (spec-aligned)
// ─────────────────────────────────────────────

/** Vehicle-only fields that Staff can submit when creating an appraisal. */
export const StaffCreateAppraisalSchema = z.object({
  make: z.string().min(1, "Make is required").max(100),
  model: z.string().min(1, "Model is required").max(100),
  year: z.coerce
    .number()
    .int()
    .min(1886, "Year must be 1886 or later")
    .max(new Date().getFullYear() + 1, "Year cannot be too far in the future"),
  vin: z.string().max(17, "VIN must be at most 17 characters").optional(),
  engine_number: z.string().min(1, "Engine number is required").max(100),
  color: z.string().min(1, "Color is required").max(50),
  odometer: z.coerce.number().int().min(0, "Odometer must be non-negative").optional(),
  transmission: z.enum(["AUTOMATIC", "MANUAL", "CVT"]).optional(),
  condition: z.enum(["EXCELLENT", "GOOD", "FAIR", "POOR"]).optional(),
  condition_notes: z.string().max(5000).optional(),
  service_history: z.enum(["FULL", "PARTIAL", "NONE"]).optional(),
  keys: z.coerce.number().int().min(0).optional(),
  known_damage: z.string().max(5000).optional(),
});

export type StaffCreateAppraisalInput = z.infer<typeof StaffCreateAppraisalSchema>;

/** Partial vehicle fields for editing in DRAFT / EDIT_REQUESTED state. */
export const StaffEditAppraisalSchema = StaffCreateAppraisalSchema.partial();

export type StaffEditAppraisalInput = z.infer<typeof StaffEditAppraisalSchema>;

/** Buyer/Admin sends an edit request with a note. */
export const RequestEditsSchema = z.object({
  edit_request_note: z.string().min(1, "Edit request note is required").max(5000),
});

export type RequestEditsInput = z.infer<typeof RequestEditsSchema>;

/** Buyer/Admin finalizes with an offer price. */
export const FinalizeAppraisalSchema = z.object({
  offer_price: z.coerce.number().positive("Offer price must be positive").multipleOf(0.01),
});

export type FinalizeAppraisalInput = z.infer<typeof FinalizeAppraisalSchema>;

/** Admin sets the designated buyer for the tenant. */
export const SetDesignatedBuyerSchema = z.object({
  buyer_id: z.string().uuid("Invalid buyer ID"),
});

export type SetDesignatedBuyerInput = z.infer<typeof SetDesignatedBuyerSchema>;

export const CreateAppraisalPhotoSchema = z.object({
  url: z
    .string()
    .url("Invalid image URL")
    .refine((url) => /\.(jpg|jpeg|png|webp|heic)$/i.test(url), "URL must point to a valid image file (jpg, jpeg, png, webp, heic)"),
});

export const CreateAppraisalPhotosSchema = z.object({
  photos: z.array(z.string().url("Invalid image URL")).min(1, "At least one photo URL is required"),
});

export type CreateAppraisalPhotoInput = z.infer<typeof CreateAppraisalPhotoSchema>;
export type CreateAppraisalPhotosInput = z.infer<typeof CreateAppraisalPhotosSchema>;

export const CreateOfferSchema = z.object({
  price_offered: z.number().positive("Price must be positive").multipleOf(0.01),
  staff_id: z.string().uuid("Invalid staff ID").optional(),
});

export const CreateRevisionSchema = z.object({
  price_offered: z.number().positive("Price must be positive").multipleOf(0.01),
  note: z.string().max(1000).optional(),
});

export const UpdateOfferStatusSchema = z.object({
  status: OfferStatusEnum,
});

export const CreatePurchaseSchema = z.object({
  full_name: z.string().min(2, "Full name must be at least 2 characters").max(255),
  email: z.string().email("Invalid email address").max(255),
  phone_number: z.string().max(50).optional(),
  delivery_address: z.string().max(1000).optional(),
  notes: z.string().max(1000).optional(),
});

export type CreateOfferInput = z.infer<typeof CreateOfferSchema>;
export type CreateRevisionInput = z.infer<typeof CreateRevisionSchema>;
export type UpdateOfferStatusInput = z.infer<typeof UpdateOfferStatusSchema>;
export type CreatePurchaseInput = z.infer<typeof CreatePurchaseSchema>;

export const CreateInviteSchema = z.object({
  email: z.string().email("Invalid email address").max(255),
  description: z.string().max(1000).optional(),
});

export const BuyerSignupSchema = z.object({
  full_name: z.string().min(2, "Full name must be at least 2 characters").max(255),
  email: z.string().email("Invalid email address").max(255),
  password: z.string().min(6, "Password must be at least 6 characters").max(255),
  phone_number: z.string().max(50).optional(),
  token: z.string().min(10, "Invalid invite token"),
});

export type CreateInviteInput = z.infer<typeof CreateInviteSchema>;
export type BuyerSignupInput = z.infer<typeof BuyerSignupSchema>;

export const InviteStaffSchema = z.object({
  email: z.string().email("Invalid email address").max(255),
  accessible_features: z.array(z.nativeEnum(FeatureEnum)).optional().default([]),
});

export type InviteStaffInput = z.infer<typeof InviteStaffSchema>;

export const StaffSignupSchema = z.object({
  full_name: z.string().min(2, "Full name must be at least 2 characters").max(255),
  email: z.string().email("Invalid email address").max(255),
  password: z.string().min(6, "Password must be at least 6 characters").max(255),
  phone_number: z.string().max(50).optional(),
  token: z.string().min(10, "Invalid invite token"),
});

export type StaffSignupInput = z.infer<typeof StaffSignupSchema>;

export const UpdateStaffSchema = z
  .object({
    full_name: z.string().min(2, "Name must be at least 2 characters").max(255).optional(),
    email: z.string().email("Invalid email address").max(255).optional(),
    password: z.string().min(6, "Password must be at least 6 characters").max(255).optional(),
    phone_number: z.string().max(50).optional(),
    /** Replaces the entire feature list. */
    accessible_features: z.array(z.nativeEnum(FeatureEnum)).optional(),
    /** Merges into existing features (no wipe). Prefer this when adding CHAT to current access. */
    accessible_features_append: z.array(z.nativeEnum(FeatureEnum)).optional(),
  })
  .refine(
    (data) =>
      !(data.accessible_features !== undefined && data.accessible_features_append !== undefined),
    {
      message: "Use either accessible_features (replace) or accessible_features_append (merge), not both.",
      path: ["accessible_features"],
    }
  );

export type UpdateStaffInput = z.infer<typeof UpdateStaffSchema>;

// ─────────────────────────────────────────────
// Training & LMS Schemas
// ─────────────────────────────────────────────

export const CreateCourseCategorySchema = z.object({
  name: z.string().min(2, "Category name must be at least 2 characters").max(100),
});

export const UpdateCourseCategorySchema = CreateCourseCategorySchema.partial();

export type CreateCourseCategoryInput = z.infer<typeof CreateCourseCategorySchema>;
export type UpdateCourseCategoryInput = z.infer<typeof UpdateCourseCategorySchema>;

export const CreateCourseSchema = z.object({
  name: z.string().min(2, "Course name must be at least 2 characters").max(255),
  description: z.string().max(5000).optional(),
  category_id: z.string().uuid("Invalid category ID").optional().nullable(),
  has_certificate: z.coerce.boolean().default(false),
  is_published: z.coerce.boolean().default(false),
  image_url: z.string().url("Invalid image URL").max(500).optional().nullable(),
});

export const UpdateCourseSchema = CreateCourseSchema.partial();

export type CreateCourseInput = z.infer<typeof CreateCourseSchema>;
export type UpdateCourseInput = z.infer<typeof UpdateCourseSchema>;

export const CreateSectionSchema = z.object({
  name: z.string().min(1, "Section name is required").max(255),
  description: z.string().max(2000).optional(),
  order: z.coerce.number().int().min(0, "Order must be non-negative").default(0),
});

export const UpdateSectionSchema = CreateSectionSchema.partial();

export type CreateSectionInput = z.infer<typeof CreateSectionSchema>;
export type UpdateSectionInput = z.infer<typeof UpdateSectionSchema>;

export const CreateLessonSchema = z.object({
  name: z.string().min(1, "Lesson name is required").max(255),
  description: z.string().max(5000).optional(),
  content: z.string().max(50000).optional(),
  order: z.coerce.number().int().min(0, "Order must be non-negative").default(0),
  duration_minutes: z.coerce.number().int().min(1).optional(),
});

export const UpdateLessonSchema = CreateLessonSchema.partial();

export type CreateLessonInput = z.infer<typeof CreateLessonSchema>;
export type UpdateLessonInput = z.infer<typeof UpdateLessonSchema>;

export const CreateMaterialSchema = z.object({
  title: z.string().min(1, "Material title is required").max(255),
  url: z.string().url("Invalid material URL").max(500).optional(),
  mimetype: z.string().max(100).optional(),
  size: z.coerce.number().int().min(0).optional(),
});

export type CreateMaterialInput = z.infer<typeof CreateMaterialSchema>;

export const AssignCourseSchema = z.object({
  staff_ids: z.array(z.string().uuid("Invalid staff ID")).min(1, "At least one staff ID is required"),
});

export type AssignCourseInput = z.infer<typeof AssignCourseSchema>;

export const UpdateLessonProgressSchema = z.object({
  status: z.enum(["not_started", "in_progress", "completed"]),
});

export type UpdateLessonProgressInput = z.infer<typeof UpdateLessonProgressSchema>;

export const CreateQuizSchema = z.object({
  title: z.string().min(2, "Quiz title must be at least 2 characters").max(255),
  description: z.string().max(2000).optional(),
  time_limit: z.string().max(20).optional(),
  passing_percentage: z.number().int().min(1).max(100).default(80),
  max_attempts: z.number().int().min(1).optional().nullable(),
});

export const UpdateQuizSchema = CreateQuizSchema.partial();

export type CreateQuizInput = z.infer<typeof CreateQuizSchema>;
export type UpdateQuizInput = z.infer<typeof UpdateQuizSchema>;

const QuestionOptionSchema = z.object({
  option_text: z.string().min(1, "Option text is required").max(500),
  is_correct: z.boolean().default(false),
});

export const CreateQuestionSchema = z.object({
  question_text: z.string().min(1, "Question text is required"),
  image_url: z.string().url().max(500).optional().nullable(),
  order: z.number().int().min(0).default(0),
  options: z
    .array(QuestionOptionSchema)
    .length(4, "Each question must have exactly 4 options")
    .refine(
      (options) => options.filter((o) => o.is_correct).length === 1,
      "Exactly one option must be marked as correct"
    ),
});

export const CreateQuestionsSchema = z.object({
  questions: z.array(CreateQuestionSchema).min(1, "At least one question is required"),
});

export const UpdateQuestionSchema = z.object({
  question_text: z.string().min(1).optional(),
  image_url: z.string().url().max(500).optional().nullable(),
  order: z.number().int().min(0).optional(),
  options: z
    .array(QuestionOptionSchema.extend({ id: z.string().uuid().optional() }))
    .length(4, "Each question must have exactly 4 options")
    .refine(
      (options) => options.filter((o) => o.is_correct).length === 1,
      "Exactly one option must be marked as correct"
    )
    .optional(),
});

export type CreateQuestionInput = z.infer<typeof CreateQuestionSchema>;
export type CreateQuestionsInput = z.infer<typeof CreateQuestionsSchema>;
export type UpdateQuestionInput = z.infer<typeof UpdateQuestionSchema>;

export const SubmitQuizAnswerSchema = z.object({
  question_id: z.string().uuid("Invalid question ID"),
  option_id: z.string().uuid("Invalid option ID"),
});

export type SubmitQuizAnswerInput = z.infer<typeof SubmitQuizAnswerSchema>;

export const IssueCertificateSchema = z.object({
  staff_id: z.string().uuid("Invalid staff ID"),
  course_id: z.string().uuid("Invalid course ID"),
});

export type IssueCertificateInput = z.infer<typeof IssueCertificateSchema>;

// ─────────────────────────────────────────────
// Chat Schemas
// ─────────────────────────────────────────────

export const SendDirectMessageSchema = z
  .object({
    to_id: z.string().uuid("Invalid recipient ID"),
    to_role: z.enum(["tenant", "staff", "buyer"]),
    message: z.string().max(10000).optional(),
    type: z.enum(["text", "file"]).default("text"),
    /** From POST /api/chat/upload — required when type is "file". */
    file_url: z.string().url("Invalid file URL").max(500).optional(),
    file_type: z.string().max(100).optional(),
    file_name: z.string().max(255).optional(),
    file_size: z.coerce.number().int().min(0).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "text" && (!data.message || !String(data.message).trim())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Message text is required for text messages.",
        path: ["message"],
      });
    }
    if (
      data.type === "text" &&
      (data.file_url || data.file_name || data.file_type || data.file_size !== undefined)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Text messages cannot include file fields. Use type='file' for attachments.",
        path: ["type"],
      });
    }
    if (data.type === "file" && !data.file_url?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "file_url is required for file messages. Upload the file first via POST /api/chat/upload.",
        path: ["file_url"],
      });
    }
  });

export type SendDirectMessageInput = z.infer<typeof SendDirectMessageSchema>;

export const CreateGroupSchema = z.object({
  name: z.string().min(1, "Group name is required").max(255),
  member_ids: z.array(z.object({
    user_id: z.string().uuid("Invalid user ID"),
    user_role: z.enum(["tenant", "staff", "buyer"]),
  })).min(1, "At least one member is required"),
});

export type CreateGroupInput = z.infer<typeof CreateGroupSchema>;

export const UpdateGroupSchema = z.object({
  name: z.string().min(1, "Group name is required").max(255).optional(),
});

export type UpdateGroupInput = z.infer<typeof UpdateGroupSchema>;

export const UpdateGroupMembersSchema = z.object({
  members: z.array(z.object({
    user_id: z.string().uuid("Invalid user ID"),
    user_role: z.enum(["tenant", "staff", "buyer"]),
  })).min(1, "At least one member is required"),
});

export type UpdateGroupMembersInput = z.infer<typeof UpdateGroupMembersSchema>;

export const SendGroupMessageSchema = z
  .object({
    message: z.string().max(10000).optional(),
    type: z.enum(["text", "file"]).default("text"),
    file_url: z.string().url("Invalid file URL").max(500).optional(),
    file_type: z.string().max(100).optional(),
    file_name: z.string().max(255).optional(),
    file_size: z.coerce.number().int().min(0).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "text" && (!data.message || !String(data.message).trim())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Message text is required for text messages.",
        path: ["message"],
      });
    }
    if (
      data.type === "text" &&
      (data.file_url || data.file_name || data.file_type || data.file_size !== undefined)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Text messages cannot include file fields. Use type='file' for attachments.",
        path: ["type"],
      });
    }
    if (data.type === "file" && !data.file_url?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "file_url is required for file messages. Upload the file first via POST /api/chat/upload.",
        path: ["file_url"],
      });
    }
  });

export type SendGroupMessageInput = z.infer<typeof SendGroupMessageSchema>;

