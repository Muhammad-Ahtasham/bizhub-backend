import type { Request, Response } from "express";
import * as documentService from "../services/document.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import { prisma } from "../prisma.js";
import { CreateFolderSchema, UpdateFolderSchema, CreateFileSchema, ShareInternalSchema, ShareExternalSchema } from "../validation/document.schema.js";
import { z } from "zod";
import { isValidUUID, isValidFilePath } from "../utils/validation.js";

const handleError = (res: Response, error: any) => {
    const message = error.message || "An unexpected error occurred";
    const status = message.toLowerCase().includes("not found") ? 404 : 400;
    res.status(status).json({ error: message });
};

export const handleCreateFolder = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const data = CreateFolderSchema.parse(req.body);
        const folder = await documentService.createFolder(tenantId, data);
        res.status(201).json(folder);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleListFolders = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const parentId = typeof req.query.parentId === "string" ? req.query.parentId : null;
        if (parentId && !isValidUUID(parentId)) return res.status(400).json({ error: "Invalid Parent Folder ID format" });

        const folders = await documentService.getFolders(tenantId, parentId);
        res.status(200).json(folders);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleGetFolderContents = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const folderId = req.params.folderId as string;
        if (!folderId || !isValidUUID(folderId)) return res.status(400).json({ error: "Invalid Folder ID format" });

        const folder = await documentService.getFolderWithContents(tenantId, folderId);
        res.status(200).json(folder);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleUpdateFolder = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const folderId = req.params.folderId as string;
        if (!folderId || !isValidUUID(folderId)) return res.status(400).json({ error: "Invalid Folder ID format" });

        const data = UpdateFolderSchema.parse(req.body);
        await documentService.updateFolder(tenantId, folderId, data);
        res.status(200).json({ message: "Folder updated successfully" });
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleDeleteFolder = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const folderId = req.params.folderId as string;
        if (!folderId || !isValidUUID(folderId)) return res.status(400).json({ error: "Invalid Folder ID format" });

        await documentService.deleteFolder(tenantId, folderId);
        res.status(200).json({ message: "Folder and all contents deleted successfully" });
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleUploadFile = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const folderId = req.params.folderId as string;
        if (!folderId || !isValidUUID(folderId)) return res.status(400).json({ error: "Invalid Folder ID format" });

        const file = req.file;
        if (!file) return res.status(400).json({ error: "No file uploaded" });

        const name = req.body.name as string | undefined;
        const dbFile = await documentService.uploadFile({ tenantId, folderId, file, name });
        res.status(201).json(dbFile);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleDeleteFile = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const fileId = req.params.fileId as string;
        if (!fileId || !isValidUUID(fileId)) return res.status(400).json({ error: "Invalid File ID format" });

        await documentService.deleteFile(tenantId, fileId);
        res.status(200).json({ message: "File deleted successfully" });
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleUploadNestedFolder = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const folderId = req.params.folderId as string;
        if (!folderId || !isValidUUID(folderId)) return res.status(400).json({ error: "Invalid Folder ID format" });

        const allFiles = req.files as Express.Multer.File[] || [];
        const files = allFiles.filter(f => f.fieldname === 'files');
        const paths = req.body.paths;

        // Verify parent folder exists and belongs to tenant
        const targetFolder = await prisma.folder.findFirst({
            where: { id: folderId, tenant_id: tenantId }
        });
        if (!targetFolder) {
            return res.status(404).json({ error: "Target folder not found or access denied." });
        }

        const pathList = Array.isArray(paths) ? paths : (paths ? [paths] : []);
        if (files.length === 0) return res.status(400).json({ error: "No files uploaded" });
        if (files.length !== pathList.length) {
            return res.status(400).json({ error: `Files and paths mismatch.` });
        }

        // Validate all file paths to prevent directory traversal attacks
        const validatedPaths = pathList.filter((p: string) => isValidFilePath(p));
        if (validatedPaths.length !== pathList.length) {
            return res.status(400).json({ 
                error: "One or more file paths are invalid. Paths cannot contain '..' or start with '/'." 
            });
        }

        const result = await documentService.uploadNestedFolder(tenantId, folderId, files, pathList as string[]);
        res.status(201).json(result);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleDownloadFolder = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const folderId = req.params.folderId as string;
        if (!folderId || !isValidUUID(folderId)) return res.status(400).json({ error: "Invalid Folder ID format" });

        await documentService.streamFolderAsZip(tenantId, folderId, res);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleShareInternal = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const { type, id } = req.params;
        const resourceId = id as string;
        if (!resourceId || !isValidUUID(resourceId)) return res.status(400).json({ error: `Invalid ${type} ID format` });

        const data = ShareInternalSchema.parse(req.body);
        await documentService.updatePermissions(tenantId, type as any, resourceId, data.staff_ids);
        res.status(200).json({ message: "Internal permissions updated" });
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleShareExternal = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const { type, id } = req.params;
        const resourceId = id as string;
        if (!resourceId || !isValidUUID(resourceId)) return res.status(400).json({ error: `Invalid ${type} ID format` });

        const data = ShareExternalSchema.parse(req.body);
        const shares = await documentService.createExternalShare(tenantId, type as any, resourceId, data.emails);
        res.status(201).json({ message: "External shares created", shares });
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleGetExternalContents = async (req: Request, res: Response) => {
    try {
        const token = req.params.token as string;
        if (!token) return res.status(400).json({ error: "No token provided" });
        const folderId = typeof req.query.folderId === "string" ? req.query.folderId : undefined;
        if (folderId && !isValidUUID(folderId)) return res.status(400).json({ error: "Invalid Folder ID format" });

        const result = await documentService.getExternalFolderContents(token, folderId);
        res.status(200).json(result);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleListExternalShares = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const { type, id } = req.params;
        const resourceId = id as string;
        if (!resourceId || !isValidUUID(resourceId)) return res.status(400).json({ error: `Invalid ${type} ID format` });

        const shares = await documentService.getExternalSharesForResource(tenantId, type as any, resourceId);
        res.status(200).json(shares);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleRevokeExternalShare = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const shareId = req.params.shareId as string;
        if (!shareId || !isValidUUID(shareId)) return res.status(400).json({ error: "Invalid Share ID format" });

        await documentService.revokeExternalShare(tenantId, shareId);
        res.status(200).json({ message: "Access revoked successfully" });
    } catch (error: any) {
        handleError(res, error);
    }
};
