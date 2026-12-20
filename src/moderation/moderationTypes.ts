/** Error / socket codes the backend uses to lock the app. */
export const ACCOUNT_BLOCKED_CODE = "ACCOUNT_BLOCKED";
export const PHOTO_WARNING_CODE = "PHOTO_WARNING_PENDING";
export const ACCOUNT_SUSPENDED_CODE = 'ACCOUNT_SUSPENDED';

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
  /** Timed suspension (see SuspensionStatus): set by the same status call and the login accountStatus */
  isSuspended?: boolean;
  suspendedUntil?: string | null;
  suspensionReason?: string | null;
  suspendedAt?: string | null;
  isPermanent?: boolean;
}

/**
 * The admin suspended the account for some days (data of a 403 ACCOUNT_SUSPENDED and the account_suspended socket
 * event). It ends by itself at suspendedUntil; the user can't appeal. Matches and chats stay.
 */
export interface SuspensionStatus {
  isSuspended: boolean;
  suspendedUntil?: string | null;
  suspensionReason?: string | null;
  suspendedAt?: string | null;
  /** Suspended with no end (stored as 99 years): only the admin lifts it. No date or countdown is shown. */
  isPermanent?: boolean;
}

/** The suspension fields of a block status / login accountStatus (which also carry the block fields) */
export const suspensionFrom = (status: any): SuspensionStatus => ({
  isSuspended: true,
  suspendedUntil: status?.suspendedUntil ?? null,
  suspensionReason: status?.suspensionReason ?? null,
  suspendedAt: status?.suspendedAt ?? null,
  isPermanent: status?.isPermanent === true,
});

// A permanent suspension is stored as 99 years: an end this far away also counts as permanent
const PERMANENT_AFTER_YEARS = 50;

/** No end date to show: isPermanent, or an end decades away */
export const isPermanentSuspension = (status: SuspensionStatus | null | undefined, now = Date.now()): boolean => {
  if (status?.isPermanent === true) {
    return true;
  }
  const end = status?.suspendedUntil ? new Date(status.suspendedUntil).getTime() : NaN;
  return isFinite(end) && end - now > PERMANENT_AFTER_YEARS * 365 * 24 * 60 * 60 * 1000;
};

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

/** The bio an admin flagged on a warning: "flagged" until the user writes a new one, then "replaced" */
export interface WarningBio {
  text?: string;
  reason?: string;
  reasonLabel?: string;
  flaggedAt?: string;
  status: 'flagged' | 'replaced';
  replacement?: { text?: string; bio?: string } | null;
}

/**
 * GET api/v1/photo-warning/active → data.warning (also the data of a 403 PHOTO_WARNING_PENDING and the photo_warning
 * socket event). One warning can flag photos, the bio, or both: photos is [] for a bio-only warning, bio is null when
 * the bio isn't flagged.
 */
export interface PhotoWarning {
  _id: string;
  warningNumber: number;
  maxWarnings: number;
  status: "pending" | "resolved";
  photos: WarningPhoto[];
  bio?: WarningBio | null;
  rules?: string[];
  bioRules?: string[];
  createdAt?: string;
  expiresAt?: string;
}

export type ModerationLock =
  | { kind: "blocked"; status: BlockStatus }
  | { kind: 'suspended'; status: SuspensionStatus }
  | { kind: "photoWarning"; warning: PhotoWarning }
  | null;
