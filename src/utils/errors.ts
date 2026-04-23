import type { Response } from "express";
import { z } from "zod";
import { HTTP_STATUS } from "./constants.js";

// Prisma error codes
const PRISMA_ERROR_CODES = {
  P2002: "Unique constraint violation",
  P2003: "Foreign key constraint violation",
  P2025: "Record not found",
  P2000: "Value too long for column",
  P2014: "Required relation violation",
} as const;

interface ApiErrorResponse {
  error: string | string[];
  code?: string;
  details?: Record<string, any>;
}

/**
 * Standardized error handler for API responses
 */
export const handleApiError = (
  error: any,
  res: Response,
  defaultStatus: number = HTTP_STATUS.BAD_REQUEST,
  logger?: any
): Response => {
  const errorLog = {
    message: error.message,
    code: error.code,
    name: error.name,
    stack: error.stack,
  };

  if (logger) {
    logger.error(errorLog);
  } else {
    console.error("[API Error]:", errorLog);
  }

  // Zod validation errors
  if (error instanceof z.ZodError) {
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      error: "Validation failed",
      details: error.issues.map((e: any) => ({
        path: e.path.join("."),
        message: e.message,
      })),
    } as ApiErrorResponse);
  }

  // Prisma-specific errors
  if (error.code in PRISMA_ERROR_CODES) {
    let status: number = HTTP_STATUS.BAD_REQUEST;
    let message: string = PRISMA_ERROR_CODES[error.code as keyof typeof PRISMA_ERROR_CODES];

    if (error.code === "P2025") {
      status = HTTP_STATUS.NOT_FOUND;
      message = "Record not found";
    } else if (error.code === "P2002") {
      status = HTTP_STATUS.CONFLICT;
      message = "Unique constraint violation";
    } else if (error.code === "P2003") {
      status = HTTP_STATUS.BAD_REQUEST;
      message = "Foreign key constraint violation";
    }

    return res.status(status).json({
      error: message,
      code: error.code,
    } as ApiErrorResponse);
  }

  // Custom application errors
  if (error.message) {
    const message = String(error.message);

    // Unauthorized errors
    if (
      message.includes("not found") ||
      message.includes("Access denied") ||
      message.includes("unauthorized")
    ) {
      const status = message.includes("Access denied")
        ? HTTP_STATUS.FORBIDDEN
        : message.includes("not found")
          ? HTTP_STATUS.NOT_FOUND
          : HTTP_STATUS.UNAUTHORIZED;
      return res.status(status).json({ error: message } as ApiErrorResponse);
    }

    // Conflict errors
    if (message.includes("Conflict:") || message.includes("already exists")) {
      return res.status(HTTP_STATUS.CONFLICT).json({ error: message } as ApiErrorResponse);
    }

    // Generic error
    return res.status(defaultStatus).json({ error: message } as ApiErrorResponse);
  }

  // Fallback
  return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
    error: "An unexpected error occurred",
  } as ApiErrorResponse);
};

/**
 * Create a typed error for known error scenarios
 */
export class AppError extends Error {
  constructor(
    message: string,
    public statusCode: number = HTTP_STATUS.BAD_REQUEST,
    public code?: string
  ) {
    super(message);
    this.name = "AppError";
  }
}

/**
 * Unauthorized error
 */
export class UnauthorizedError extends AppError {
  constructor(message: string = "Unauthorized") {
    super(message, HTTP_STATUS.UNAUTHORIZED);
    this.name = "UnauthorizedError";
  }
}

/**
 * Forbidden error
 */
export class ForbiddenError extends AppError {
  constructor(message: string = "Access denied") {
    super(message, HTTP_STATUS.FORBIDDEN);
    this.name = "ForbiddenError";
  }
}

/**
 * Not found error
 */
export class NotFoundError extends AppError {
  constructor(message: string = "Resource not found") {
    super(message, HTTP_STATUS.NOT_FOUND);
    this.name = "NotFoundError";
  }
}

/**
 * Conflict error
 */
export class ConflictError extends AppError {
  constructor(message: string = "Resource already exists") {
    super(message, HTTP_STATUS.CONFLICT);
    this.name = "ConflictError";
  }
}

/**
 * Validation error
 */
export class ValidationError extends AppError {
  constructor(message: string = "Validation failed") {
    super(message, HTTP_STATUS.BAD_REQUEST);
    this.name = "ValidationError";
  }
}
