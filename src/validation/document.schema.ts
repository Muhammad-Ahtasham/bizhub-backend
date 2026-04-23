import { z } from "zod";

export const CreateFolderSchema = z.object({
  name: z.string().min(1, "Folder name is required").max(255),
  parent_id: z.string().uuid("Invalid parent folder ID").optional().nullable(),
});

export const UpdateFolderSchema = z.object({
  name: z.string().min(1, "Folder name is required").max(255),
});

export const CreateFileSchema = z.object({
  name: z.string().min(1, "File name is required").max(255),
});

export const UpdateFileSchema = z.object({
  name: z.string().min(1, "File name is required").max(255),
});

export const ShareInternalSchema = z.object({
  staff_ids: z.array(z.string().uuid("Invalid staff ID")).min(1, "At least one staff ID is required"),
});

export const ShareExternalSchema = z.object({
  emails: z.array(z.string().email("Invalid email address")).min(1, "At least one email is required"),
});

export type CreateFolderInput = z.infer<typeof CreateFolderSchema>;
export type UpdateFolderInput = z.infer<typeof UpdateFolderSchema>;
export type CreateFileInput = z.infer<typeof CreateFileSchema>;
export type UpdateFileInput = z.infer<typeof UpdateFileSchema>;
export type ShareInternalInput = z.infer<typeof ShareInternalSchema>;
export type ShareExternalInput = z.infer<typeof ShareExternalSchema>;
