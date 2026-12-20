import {
  ACCOUNT_BLOCKED_CODE,
  ACCOUNT_SUSPENDED_CODE,
  BlockStatus,
  ModerationLock,
  PHOTO_WARNING_CODE,
  PhotoWarning,
  SuspensionStatus,
} from "./moderationTypes";

/**
 * Whether the signed-in user is locked out of the app (account blocked by the admin, suspended for some days, or
 * photos / bio to fix after a warning). Deliberately has no app imports, so the API client, the socket wrapper and navigation can all read it
 * without import cycles. The controller (moderationController.ts) owns the side effects.
 */

let lock: ModerationLock = null;
const listeners = new Set<(lock: ModerationLock) => void>();

export const getModerationLock = (): ModerationLock => lock;
export const isAppLocked = (): boolean => lock !== null;

export function setModerationLock(next: ModerationLock) {
  lock = next;
  listeners.forEach((listener) => {
    try {
      listener(lock);
    } catch (e) {
      console.warn("[Moderation] listener failed:", e);
    }
  });
}

export function subscribeModerationLock(listener: (lock: ModerationLock) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Logout: the next user who signs in starts unlocked. */
export const clearModerationLock = () => setModerationLock(null);

// The API client and the socket report what the server said; the controller registers the handler.
type Report =
  | { kind: "blocked"; status: BlockStatus }
  | { kind: 'suspended'; status: SuspensionStatus }
  | { kind: "photoWarning"; warning: PhotoWarning };
let reportHandler: ((report: Report) => void) | null = null;

export function setModerationReportHandler(handler: (report: Report) => void) {
  reportHandler = handler;
}

export function reportModeration(report: Report) {
  try {
    reportHandler?.(report);
  } catch (e) {
    console.warn("[Moderation] report handler failed:", e);
  }
}

/** Called by the API client with the body of every failed response. Returns the lock code it recognised, if any. */
export function reportApiErrorBody(statusCode: number, body: any): string | undefined {
  const code = body?.code;
  if (statusCode !== 403 || typeof code !== "string") return undefined;
  if (code === ACCOUNT_BLOCKED_CODE) {
    reportModeration({ kind: "blocked", status: { ...(body?.data || {}), isBlocked: true } });
    return code;
  }
  if (code === ACCOUNT_SUSPENDED_CODE) {
    reportModeration({ kind: 'suspended', status: { ...(body?.data || {}), isSuspended: true } });
    return code;
  }
  if (code === PHOTO_WARNING_CODE && body?.data?._id) {
    reportModeration({ kind: "photoWarning", warning: body.data });
    return code;
  }
  return undefined;
}

/** True for an API error the moderation lock already handled: callers must not treat it as an expired session. */
export const isModerationLockError = (error: any) =>
  error?.errorCode === ACCOUNT_BLOCKED_CODE ||
  error?.errorCode === ACCOUNT_SUSPENDED_CODE ||
  error?.errorCode === PHOTO_WARNING_CODE;
