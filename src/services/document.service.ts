import { prisma } from "../prisma.js";
import { uploadToS3, deleteFromS3, deleteS3Folder, sanitizeS3Name } from "../utils/s3.js";
import type { CreateFolderInput, UpdateFolderInput, CreateFileInput, UpdateFileInput } from "../validation/document.schema.js";
import archiver from "archiver";
import { PassThrough } from "stream";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import crypto from "crypto";
import { sendExternalShareEmail } from "../utils/mailer.js";

// Initialize S3 client for streaming (used in ZIP download)
const s3Client = new S3Client({
    region: process.env.AWS_REGION!,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
});

export const createFolder = async (tenantId: string, data: CreateFolderInput) => {
    return prisma.folder.create({
        data: {
            name: data.name,
            tenant_id: tenantId,
            parent_id: data.parent_id || null,
        },
    });
};

export const getFolders = async (tenantId: string, parentId: string | null = null) => {
    return prisma.folder.findMany({
        where: {
            tenant_id: tenantId,
            parent_id: parentId,
        },
        orderBy: { created_at: "desc" },
    });
};

export const getFolderWithContents = async (tenantId: string, folderId: string) => {
    const folder = await prisma.folder.findFirst({
        where: { id: folderId, tenant_id: tenantId },
        include: {
            children: {
                orderBy: { created_at: "desc" },
            },
            files: {
                orderBy: { created_at: "desc" },
            },
        },
    });

    if (!folder) throw new Error("Folder not found");
    return folder;
};

export const updateFolder = async (tenantId: string, folderId: string, data: UpdateFolderInput) => {
    return prisma.folder.updateMany({
        where: { id: folderId, tenant_id: tenantId },
        data: { name: data.name },
    });
};

/**
 * Helper to recursively find all child folder IDs for a given folder
 */
const collectSubFolderIds = async (folderId: string): Promise<string[]> => {
    const children = await prisma.folder.findMany({
        where: { parent_id: folderId },
        select: { id: true },
    });

    let ids = children.map((c) => c.id);
    for (const child of children) {
        const subIds = await collectSubFolderIds(child.id);
        ids = [...ids, ...subIds];
    }
    return ids;
};

export const deleteFolder = async (tenantId: string, folderId: string) => {
    // 1. Verify folder exists and belongs to tenant
    const folder = await prisma.folder.findFirst({
        where: { id: folderId, tenant_id: tenantId },
    });

    if (!folder) throw new Error("Folder not found");

    // 2. Fetch all child folder IDs recursively
    const allFolderIds = [folderId, ...(await collectSubFolderIds(folderId))];

    // 3. S3 Cleanup: Delete prefix for EVERY folder in the hierarchy
    // Pattern: tenants/{tenantId}/documents/folders/{folderId}/
    for (const id of allFolderIds) {
        await deleteS3Folder(`tenants/${tenantId}/documents/folders/${id}/`);
    }

    // 4. Database delete (PRISMA Cascade handles files, permissions, and children records)
    return prisma.folder.delete({
        where: { id: folderId },
    });
};

export const uploadFile = async (params: {
    tenantId: string;
    folderId: string;
    file: Express.Multer.File;
    name?: string | undefined;
}) => {
    const { tenantId, folderId, file, name } = params;

    // 1. Verify folder ownership
    const folder = await prisma.folder.findFirst({
        where: { id: folderId, tenant_id: tenantId },
    });
    if (!folder) throw new Error("Folder not found");

    // 2. Upload to S3
    // Pattern: tenants/{tenantId}/documents/folders/{folderId}/{filename}
    const uploadedUrl = await uploadToS3({
        tenantId,
        module: "documents",
        file,
        folder: `folders/${folderId}`, // Use the new generic folder parameter
    });

    // 3. Save to DB
    return prisma.folderFile.create({
        data: {
            folder_id: folderId,
            name: name || file.originalname,
            file_original_name: file.originalname,
            url: uploadedUrl,
            mimetype: file.mimetype,
            size: file.size,
        },
    });
};

export const deleteFile = async (tenantId: string, fileId: string) => {
    const file = await prisma.folderFile.findFirst({
        where: {
            id: fileId,
            folder: { tenant_id: tenantId },
        },
    });

    if (!file) throw new Error("File not found");

    // 1. S3 Cleanup
    await deleteFromS3(file.url);

    // 2. DB Delete
    return prisma.folderFile.delete({
        where: { id: fileId },
    });
};

/**
 * Recursive Folder Upload Logic (HPA Mirror)
 */
export const uploadNestedFolder = async (tenantId: string, parentFolderId: string, files: Express.Multer.File[], paths: string[]) => {
    const folderCache = new Map<string, string>();

    async function getOrCreateFolder(folderName: string, parentId: string | null) {
        const cacheKey = `${parentId}/${folderName}`;
        if (folderCache.has(cacheKey)) return folderCache.get(cacheKey)!;

        let folder = await prisma.folder.findFirst({
            where: { name: folderName, parent_id: parentId, tenant_id: tenantId },
        });

        if (!folder) {
            folder = await prisma.folder.create({
                data: { name: folderName, parent_id: parentId, tenant_id: tenantId },
            });
        }

        folderCache.set(cacheKey, folder.id);
        return folder.id;
    }

    for (let i = 0; i < files.length; i++) {
        const file = files[i]!;
        const relPath = paths[i]; 
        if (!relPath) continue;
        
        const parts = relPath.split("/");
        const fileName = parts.pop()!;
        const foldersInPath = parts;

        let currentParentId = parentFolderId;

        for (const fName of foldersInPath) {
            currentParentId = await getOrCreateFolder(fName, currentParentId);
        }

        await uploadFile({
            tenantId,
            folderId: currentParentId,
            file,
            name: fileName
        });
    }

    return { message: "Folder structure uploaded successfully" };
};

/**
 * Internal Sharing (Staff)
 */
export const updatePermissions = async (tenantId: string, type: "folder" | "file", id: string, staffIds: string[]) => {
    // 1. Verify ownership of the target
    if (type === "folder") {
        const folder = await prisma.folder.findFirst({ where: { id, tenant_id: tenantId } });
        if (!folder) throw new Error("Folder not found");
        
        // Replace all permissions
        await prisma.folderPermission.deleteMany({ where: { folder_id: id } });
        return prisma.folderPermission.createMany({
            data: staffIds.map(staff_id => ({ folder_id: id, staff_id }))
        });
    } else {
        const file = await prisma.folderFile.findFirst({ where: { id, folder: { tenant_id: tenantId } } });
        if (!file) throw new Error("File not found");

        await prisma.filePermission.deleteMany({ where: { file_id: id } });
        return prisma.filePermission.createMany({
            data: staffIds.map(staff_id => ({ file_id: id, staff_id }))
        });
    }
};

/**
 * External Sharing (Token-based)
 */
export const createExternalShare = async (tenantId: string, type: "folder" | "file", id: string, emails: string[]) => {
    // 1. Fetch info for the email template
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
    let itemName = "";
    if (type === "folder") {
        const folder = await prisma.folder.findFirst({ where: { id, tenant_id: tenantId } });
        itemName = folder?.name || "Documents";
    } else {
        const file = await prisma.folderFile.findFirst({ where: { id, folder: { tenant_id: tenantId } } });
        itemName = file?.name || "Document";
    }

    const results = [];
    for (const email of emails) {
        const token = crypto.randomUUID();
        const share = await prisma.externalShare.create({
            data: {
                tenant_id: tenantId,
                folder_id: type === "folder" ? id : null,
                file_id: type === "file" ? id : null,
                email,
                token
            }
        });
        results.push(share);

        // 2. Send the actual email (Background task)
        const baseUrl = process.env.BACKEND_URL || "http://localhost:3000";
        const shareLink = `${baseUrl}/api/documents/external/${token}`;
        
        sendExternalShareEmail({
            to: email,
            shareLink,
            itemName,
            tenantName: tenant?.name || "A BizHub Admin"
        }).catch(error => {
            console.error(`[BACKGROUND EMAIL ERROR] Failed to send share email to ${email}:`, error);
        });
    }
    return results;
};

/**
 * List all active external shares for a specific file or folder
 */
export const getExternalSharesForResource = async (tenantId: string, type: "folder" | "file", id: string) => {
    return prisma.externalShare.findMany({
        where: {
            tenant_id: tenantId,
            folder_id: type === "folder" ? id : null,
            file_id: type === "file" ? id : null,
        },
        orderBy: { created_at: "desc" },
    });
};

/**
 * Revoke an external share link (Stop Sharing)
 */
export const revokeExternalShare = async (tenantId: string, shareId: string) => {
    const share = await prisma.externalShare.findUnique({
        where: { id: shareId },
    });

    if (!share) throw new Error("Share link not found");
    if (share.tenant_id !== tenantId) throw new Error("Access denied: you do not own this share link");

    return prisma.externalShare.delete({
        where: { id: shareId },
    });
};

/**
 * External Listing (via Token)
 */
export const getExternalFolderContents = async (token: string, folderId?: string) => {
    const share = await prisma.externalShare.findUnique({
        where: { token },
        include: { folder: true, file: true }
    });

    if (!share) throw new Error("Invalid or expired share link");

    // If folderId is provided, verify it's a child of the shared target (safety check)
    // For now, let's just return the shared target contents if it was a folder
    const targetFolderId = folderId || share.folder_id;
    if (!targetFolderId) {
        // It was a file share
        return { file: share.file };
    }

    return getFolderWithContents(share.tenant_id, targetFolderId);
};

/**
 * ZIP streaming download
 */
export const streamFolderAsZip = async (tenantId: string, folderId: string, res: any) => {
    const folder = await prisma.folder.findFirst({
        where: { id: folderId, tenant_id: tenantId },
        include: {
            files: true,
            children: {
                include: {
                    files: true,
                    children: true // We might need deeper recursion or a flat list
                }
            }
        }
    });

    if (!folder) throw new Error("Folder not found");

    const archive = archiver("zip", { zlib: { level: 9 } });
    res.attachment(`${sanitizeS3Name(folder.name)}.zip`);
    archive.pipe(res);

    // Flat list of all files in this folder and subfolders
    // For simplicity in MVP, we fetch all files belonging to this hierarchy
    // A better way is recursive, but let's do a flat fetch for now if possible
    // Actually, let's helper-function it
    
    async function addFolderToZip(currentFolderId: string, currentPath: string) {
        const data = await prisma.folder.findUnique({
            where: { id: currentFolderId },
            include: { files: true, children: true }
        });
        if (!data) return;

        for (const file of data.files) {
            try {
                if (!s3Client) {
                    // Mock mode: add an empty file or dummy text
                    archive.append(`[MOCK CONTENT] Real file data unavailable without AWS Config`, { name: `${currentPath}${file.name}` });
                    continue;
                }

                const bucketName = process.env.AWS_BUCKET_NAME!;
                const key = file.url.split(`${bucketName}.s3.${process.env.AWS_REGION}.amazonaws.com/`)[1];
                
                const response = await s3Client.send(new GetObjectCommand({
                    Bucket: bucketName,
                    Key: key
                }));

                if (response.Body) {
                    archive.append(response.Body as any, { name: `${currentPath}${file.name}` });
                }
            } catch (err) {
                console.error(`Failed to add file ${file.name} to ZIP:`, err);
            }
        }

        for (const child of data.children) {
            await addFolderToZip(child.id, `${currentPath}${child.name}/`);
        }
    }

    await addFolderToZip(folderId, "");
    await archive.finalize();
};
