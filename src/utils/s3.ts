import {
  S3Client,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  DeleteObjectsCommand,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { validateS3Config } from "./validation.js";

/**
 * Validate S3 configuration at module load time
 */
let s3Client: S3Client;
let s3Config: { accessKeyId: string; secretAccessKey: string; region: string; bucketName: string };

try {
  const config = validateS3Config();
  s3Config = config;
  s3Client = new S3Client({
    region: config.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
} catch (error: any) {
  console.error("⚠️ WARNING: S3 not configured - using mock mode for development");
  console.error(error.message);
  s3Client = null as any;
}

/**
 * Sanitizes a string for use in S3 keys (replaces spaces with underscores and removes special characters)
 */
export const sanitizeS3Name = (name: string): string => {
    return name.replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_\-\.]/g, "");
};

/**
 * Uploads a file to S3 with the standard BizHub tenant isolation logic.
 * Path: tenants/{tenantId}/courses/{courseName}/{module}/{filename}
 */
export const uploadToS3 = async (params: {
    tenantId: string;
    folder?: string; // Generic folder path (formerly courseName)
    module: "images" | "materials" | "certificates" | "profiles" | "appraisals" | "documents" | "chat" | "billing";
    file: Express.Multer.File;
    /** If true, set ACL public-read when bucket allows it (Object Ownership "ACLs enabled"). Falls back to private on error. */
    publicRead?: boolean;
}) => {
    const { tenantId, folder, module, file, publicRead } = params;
    
    let pathPrefix = `tenants/${tenantId}`;
    
    // Construct Path Hierarchy
    if (folder) {
        const sanitizedFolder = folder.split('/').map(p => sanitizeS3Name(p)).join('/');
        
        if (module === "images" || module === "materials" || module === "certificates") {
            // Training module uses /courses/ middle-prefix
            pathPrefix += `/courses/${sanitizedFolder}/${module}`;
        } else {
            // Documents, Appraisals, etc. use folder directly under module
            pathPrefix += `/${module}/${sanitizedFolder}`;
        }
    } else {
        // Flat structure (e.g. profiles)
        pathPrefix += `/${module}`;
    }

    const sanitizedFileName = `${Date.now()}_${sanitizeS3Name(file.originalname)}`;
    const s3Key = `${pathPrefix}/${sanitizedFileName}`;

    if (!s3Client) {
        console.warn(`[MOCK MODE] S3 not configured. Generating fake URL for: ${s3Key}`);
        return `https://mock-s3-bizhub.amazonaws.com/${s3Key}`;
    }

    const startTime = Date.now();
    console.log(`[PERF-S3] START: Upload to ${s3Config.bucketName}, File: ${file.originalname}`);

    const baseParams = {
        Bucket: s3Config.bucketName,
        Key: s3Key,
        Body: file.buffer,
        ContentType: file.mimetype,
    };

    const runUpload = async (extra: Record<string, unknown>) => {
        const upload = new Upload({
            client: s3Client,
            params: { ...baseParams, ...extra },
        });
        await upload.done();
    };

    try {
        if (publicRead) {
            try {
                await runUpload({ ACL: "public-read" });
            } catch (aclErr: any) {
                console.warn(
                    "[S3] public-read ACL failed (bucket may use ACL disabled / Block Public Access). Uploading private; use presigned URLs for downloads.",
                    aclErr?.message || aclErr
                );
                await runUpload({});
            }
        } else {
            await runUpload({});
        }
        const duration = (Date.now() - startTime) / 1000;
        console.log(`[PERF-S3] SUCCESS: Took ${duration.toFixed(2)}s for file ${file.originalname}`);
    } catch (err: any) {
        const duration = (Date.now() - startTime) / 1000;
        console.error(`[PERF-S3] FATAL ERROR after ${duration.toFixed(2)}s:`, err.message);
        throw err;
    }

    return `https://${s3Config.bucketName}.s3.${s3Config.region}.amazonaws.com/${s3Key}`;
};

/**
 * Extract object key from URLs produced by uploadToS3 (virtual-hosted style).
 */
const extractKeyFromStoredUrl = (storedUrl: string): string | null => {
  const virtualHosted = `https://${s3Config.bucketName}.s3.${s3Config.region}.amazonaws.com/`;
  if (storedUrl.startsWith(virtualHosted)) {
    return decodeURIComponent(storedUrl.slice(virtualHosted.length));
  }
  const pathStyle = `https://s3.${s3Config.region}.amazonaws.com/${s3Config.bucketName}/`;
  if (storedUrl.startsWith(pathStyle)) {
    return decodeURIComponent(storedUrl.slice(pathStyle.length));
  }
  return null;
};

export type PresignedDownloadResult =
  | { download_url: string; expires_in: number }
  | { download_url: string; expires_in?: undefined };

/** AWS SigV4: presigned URL lifetime must be strictly under 7 days (604800 seconds). */
const MAX_S3_PRESIGN_EXPIRY_SECS = 7 * 24 * 60 * 60 - 60;

/**
 * Short-lived signed URL so browsers can download private objects (GET) without exposing the bucket.
 * Mock / non-S3 URLs are returned unchanged.
 */
export const getPresignedDownloadUrl = async (
  storedUrl: string,
  options?: { expiresInSeconds?: number; downloadFileName?: string }
): Promise<PresignedDownloadResult> => {
  const requested = options?.expiresInSeconds ?? 300;
  const expiresIn = Math.min(Math.max(1, requested), MAX_S3_PRESIGN_EXPIRY_SECS);
  const fileName = options?.downloadFileName ?? "appraisal.pdf";

  if (!s3Client || storedUrl.includes("mock-s3-bizhub.amazonaws.com")) {
    return { download_url: storedUrl };
  }

  const key = extractKeyFromStoredUrl(storedUrl);
  if (!key) {
    throw new Error("PDF URL is not from the configured S3 bucket.");
  }

  const command = new GetObjectCommand({
    Bucket: s3Config.bucketName,
    Key: key,
    ResponseContentType: "application/pdf",
    ResponseContentDisposition: `attachment; filename="${fileName.replace(/"/g, "")}"`,
  });

  const download_url = await getSignedUrl(s3Client, command, { expiresIn });
  return { download_url, expires_in: expiresIn };
};

/**
 * Deletes a single file from S3
 */
export const deleteFromS3 = async (s3Url: string) => {
    if (!s3Client) return;

    try {
        // Extract key from URL
        const bucketUrl = `https://${s3Config.bucketName}.s3.${s3Config.region}.amazonaws.com/`;
        if (!s3Url.startsWith(bucketUrl)) return;
        
        const key = s3Url.replace(bucketUrl, "");

        await s3Client.send(
            new DeleteObjectCommand({
                Bucket: s3Config.bucketName,
                Key: key,
            })
        );
    } catch (error) {
        console.error("S3 Delete Error:", error);
    }
};

/**
 * Deletes an entire prefix (folder) from S3
 * Useful for deleting a course or a tenant account
 */
export const deleteS3Folder = async (prefix: string) => {
    if (!s3Client) return;

    try {
        // Ensure prefix ends with /
        const normalizedPrefix = prefix.endsWith("/") ? prefix : `${prefix}/`;

        const listParams = {
            Bucket: s3Config.bucketName,
            Prefix: normalizedPrefix,
        };

        const listedObjects = await s3Client.send(new ListObjectsV2Command(listParams));

        if (!listedObjects.Contents || listedObjects.Contents.length === 0) return;

        const deleteParams = {
            Bucket: s3Config.bucketName,
            Delete: {
                Objects: listedObjects.Contents.map((obj) => ({ Key: obj.Key! })),
            },
        };

        await s3Client.send(new DeleteObjectsCommand(deleteParams));

        // If results were truncated, continue deleting
        if (listedObjects.IsTruncated) await deleteS3Folder(normalizedPrefix);
    } catch (error) {
        console.error("S3 Folder Delete Error:", error);
    }
};
