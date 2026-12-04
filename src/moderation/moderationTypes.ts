/** Error / socket codes the backend uses to lock the app. */
export const ACCOUNT_BLOCKED_CODE = "ACCOUNT_BLOCKED";
export const PHOTO_WARNING_CODE = "PHOTO_WARNING_PENDING";

export type RevokeRequestStatus = "pending" | "approved" | "rejected" | "superseded";

export interface RevokeRequest {
  _id: string;
  message?: string | null;
  status: RevokeRequestStatus;
  adminNote?: string | null;
  createdAt?: string;
  reviewedAt?: string | null;
}

/** GET api/v1/account-block/status (also the data of a 403 ACCOUNT_BLOCKED and the account_blocked socket event) */
export interface BlockStatus {
  isBlocked: boolean;
  reason?: string | null;
  blockedAt?: string | null;
  canRequestRevoke?: boolean;
  nextRevokeRequestAt?: string | null;
  latestRevokeRequest?: RevokeRequest | null;
}

export type WarningPhotoStatus = "flagged" | "removed" | "replaced";

export interface WarningPhoto {
  _id: string;
  imageId?: string;
  url?: string;
  reason?: string;
  reasonLabel?: string;
  flaggedAt?: string;
  status: WarningPhotoStatus;
  replacement?: { imageId?: string; url?: string } | null;
}

/** GET api/v1/photo-warning/active → data.warning (also the data of a 403 PHOTO_WARNING_PENDING and the photo_warning socket event) */
export interface PhotoWarning {
  _id: string;
  warningNumber: number;
  maxWarnings: number;
  status: "pending" | "resolved";
  photos: WarningPhoto[];
  rules?: string[];
  createdAt?: string;
  expiresAt?: string;
}

export type ModerationLock =
  | { kind: "blocked"; status: BlockStatus }
  | { kind: "photoWarning"; warning: PhotoWarning }
  | null;
