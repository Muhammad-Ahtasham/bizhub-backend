/**
 * Application-wide constants
 */

export const SUBSCRIPTION_STATUS = {
  ACTIVE: "active",
  TRIALLING: "trialling",
  EXPIRED: "expired",
} as const;

export type SubscriptionStatus = 
  typeof SUBSCRIPTION_STATUS[keyof typeof SUBSCRIPTION_STATUS];

export const APPRAISAL_STATUS = {
  DRAFT: "DRAFT",
  SUBMITTED: "SUBMITTED",
  EDIT_REQUESTED: "EDIT_REQUESTED",
  FINALIZED: "FINALIZED",
} as const;

export type AppraisalStatus =
  typeof APPRAISAL_STATUS[keyof typeof APPRAISAL_STATUS];

export const OFFER_STATUS = {
  PENDING: "pending",
  ACCEPTED: "accepted",
  DECLINED: "declined",
} as const;

export type OfferStatus =
  typeof OFFER_STATUS[keyof typeof OFFER_STATUS];

// API Configuration
export const API_CONFIG = {
  MAX_PAGE_LIMIT: 100,
  DEFAULT_PAGE_LIMIT: 20,
  MAX_FILE_SIZE_MB: 10,
  JWT_EXPIRATION: "7d",
} as const;

// HTTP Status Codes
export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_SERVER_ERROR: 500,
} as const;
