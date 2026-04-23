import { z } from "zod";

/**
 * Validates UUID format
 */
export const isValidUUID = (id: string): boolean => {
  return z.string().uuid().safeParse(id).success;
};

/**
 * Validates file paths to prevent directory traversal attacks
 */
export const isValidFilePath = (path: string): boolean => {
  if (!path || typeof path !== "string") return false;
  
  // Reject absolute paths
  if (path.startsWith("/") || path.startsWith("\\")) return false;
  
  // Reject directory traversal attempts
  if (path.includes("..") || path.includes("\\")) return false;
  
  // Reject null bytes and other control characters
  if (/[\x00-\x1f]/.test(path)) return false;
  
  return true;
};

/**
 * Validates pagination parameters
 */
export const validatePagination = (
  limit?: string | number,
  skip?: string | number,
  maxLimit: number = 100
): { limit: number; skip: number } => {
  let parsedLimit = 20;
  let parsedSkip = 0;

  if (limit !== undefined) {
    parsedLimit = Math.min(
      Math.max(parseInt(String(limit)) || 20, 1),
      maxLimit
    );
  }

  if (skip !== undefined) {
    parsedSkip = Math.max(parseInt(String(skip)) || 0, 0);
  }

  return { limit: parsedLimit, skip: parsedSkip };
};

/**
 * Sanitizes search queries to prevent injection
 */
export const sanitizeSearchQuery = (query: string, maxLength: number = 255): string => {
  if (!query || typeof query !== "string") return "";
  return query.trim().slice(0, maxLength);
};

/**
 * Validates JWT secret is properly configured
 */
export const validateJWTSecret = (): string => {
  const secret = process.env.JWT_SECRET?.trim();
  
  if (!secret || secret.length === 0) {
    throw new Error(
      "FATAL: JWT_SECRET environment variable is not configured. " +
      "Please set a strong, random secret (minimum 32 characters) in your .env file before starting the server."
    );
  }

  if (secret.length < 32) {
    throw new Error(
      "FATAL: JWT_SECRET must be at least 32 characters long for security. " +
      "Please set a stronger secret in your .env file."
    );
  }

  return secret;
};

/**
 * Validates S3 configuration
 */
export const validateS3Config = (): {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  bucketName: string;
} => {
  const config = {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID?.trim(),
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY?.trim(),
    region: process.env.AWS_REGION?.trim(),
    bucketName: process.env.AWS_BUCKET_NAME?.trim(),
  };

  const missingKeys = Object.entries(config)
    .filter(([_, v]) => !v)
    .map(([k]) => k);

  if (missingKeys.length > 0) {
    throw new Error(
      `FATAL: AWS S3 is not configured. Missing environment variables: ${missingKeys.join(", ")}. ` +
      `Please set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, and AWS_BUCKET_NAME in your .env file.`
    );
  }

  return config as any;
};

/**
 * Validates SMTP configuration for email
 */
export const validateSMTPConfig = (): {
  host: string;
  port: number;
  user: string;
  pass: string;
  secure: boolean;
} => {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const port = parseInt(process.env.SMTP_PORT || "587");

  if (!host || !user || !pass) {
    throw new Error(
      "FATAL: SMTP configuration incomplete. " +
      "Please set SMTP_HOST, SMTP_USER, and SMTP_PASS in your .env file."
    );
  }

  return {
    host,
    port,
    user,
    pass,
    secure: process.env.SMTP_SECURE === "true",
  };
};
