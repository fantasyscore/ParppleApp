import { appOperation } from "../appOperation";
import { disconnectAllSockets } from "../common/Socket";
import NavigationService from "../navigation/NavigationService";
import {
  NAVIGATION_ACCOUNT_BLOCKED_SCREEN,
  NAVIGATION_ACCOUNT_SUSPENDED_SCREEN,
  NAVIGATION_PHOTO_WARNING_SCREEN,
} from "../navigation/routes";
import {
  getModerationLock,
  isAppLocked,
  setModerationLock,
  setModerationReportHandler,
} from "./moderationState";
import { BlockStatus, ModerationLock, PhotoWarning, SuspensionStatus, suspensionFrom } from "./moderationTypes";

/**
 * Locks the app while the account is blocked, suspended or a photo warning is open, and unlocks it when that is over.
 * Precedence: blocked, then suspended, then the photo / bio warning.
 *
 * Everything that can find out reports here: a 403 from any API (appOperation), the account_blocked /
 * account_suspended / photo_warning socket events (Socket.tsx), the login response, pushes and the check on every return to the
 * foreground. Locking closes the sockets and shows the lock screen as the only screen; the navigation guard then
 * drops every other navigation until the lock is lifted.
 */

const lockRoute = (lock: ModerationLock) =>
  lock?.kind === "blocked"
    ? NAVIGATION_ACCOUNT_BLOCKED_SCREEN
    : lock?.kind === 'suspended'
      ? NAVIGATION_ACCOUNT_SUSPENDED_SCREEN
      : NAVIGATION_PHOTO_WARNING_SCREEN;

function showLockScreen(lock: ModerationLock) {
  const route = lockRoute(lock);
  if (NavigationService.getCurrentRouteName() !== route) {
    NavigationService.reset(route);
  }
}

export function lockForBlock(status: BlockStatus) {
  const next: ModerationLock = { kind: "blocked", status: { ...status, isBlocked: true } };
  setModerationLock(next);
  // The server refuses blocked sockets anyway; don't keep reconnecting
  disconnectAllSockets();
  showLockScreen(next);
}

// ---- Timed suspension: ends by itself at suspendedUntil, so the app asks the server again right after that ----
const SUSPENSION_RECHECK_DELAY_MS = 5 * 1000;
const SUSPENSION_MIN_WAIT_MS = 60 * 1000;
// Long timers are not reliable (and setTimeout can't wait more than ~24 days): check again at least this often
const SUSPENSION_MAX_WAIT_MS = 6 * 60 * 60 * 1000;
let suspensionTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSuspensionCheck(until?: string | null) {
  if (suspensionTimer) {
    clearTimeout(suspensionTimer);
  }
  const end = until ? new Date(until).getTime() : NaN;
  const wait = isFinite(end) ? end - Date.now() + SUSPENSION_RECHECK_DELAY_MS : SUSPENSION_MAX_WAIT_MS;
  suspensionTimer = setTimeout(() => {
    suspensionTimer = null;
    if (getModerationLock()?.kind === 'suspended') {
      refreshModerationStatus();
    }
  }, Math.min(Math.max(wait, SUSPENSION_MIN_WAIT_MS), SUSPENSION_MAX_WAIT_MS));
}

/** Suspended for some days: the user stays signed in and sees only the Suspended screen until it ends */
export function lockForSuspension(status: SuspensionStatus) {
  const current = getModerationLock();
  // A blocked account outranks a suspension
  if (current?.kind === 'blocked') {
    return;
  }
  setModerationLock({ kind: 'suspended', status: { ...status, isSuspended: true } });
  // The server disconnects suspended sockets anyway; don't keep reconnecting
  if (!current) {
    disconnectAllSockets();
  }
  scheduleSuspensionCheck(status?.suspendedUntil);
  showLockScreen(getModerationLock());
}

export function lockForPhotoWarning(warning: PhotoWarning) {
  const current = getModerationLock();
  // A blocked or suspended account outranks a photo warning (the 3rd warning blocks the account)
  if (current?.kind === "blocked" || current?.kind === 'suspended') return;
  if (warning?.status === "resolved") {
    if (current?.kind === "photoWarning") unlock();
    return;
  }
  setModerationLock({ kind: "photoWarning", warning });
  if (!current) disconnectAllSockets();
  showLockScreen(getModerationLock());
}

/** The admin unblocked the account, or every flagged photo was replaced: back to the normal app. */
export function unlock() {
  if (!isAppLocked()) return;
  setModerationLock(null);
  // Sockets made while locked never connected: close them so their owners open fresh ones
  disconnectAllSockets();
  // Loaded lazily: authActions imports this module
  const { loadSessionData } = require("../actions/authActions");
  const store = require("../store/store").default;
  // Loads the profile and the feed, and moves the user into the main tabs
  store.dispatch(loadSessionData());
}

const isMissingEndpoint = (error: any) => error?.code === 404;

/** Asks the server whether a photo warning is open. Never throws. */
export async function checkPhotoWarning() {
  if (!appOperation.customerToken) return;
  try {
    const res: any = await appOperation.customer.activePhotoWarningAPI();
    const data = res?.data;
    if (data?.hasActiveWarning && data?.warning?._id) {
      lockForPhotoWarning(data.warning);
    } else if (getModerationLock()?.kind === "photoWarning") {
      unlock();
    }
  } catch (error: any) {
    // A 403 PHOTO_WARNING_PENDING / ACCOUNT_BLOCKED was already handled by the API client
    if (!isMissingEndpoint(error)) console.log("[Moderation] photo warning check failed:", error?.message);
  }
}

/** Re-reads every lock from the server (app back in the foreground, moderation push). Never throws. */
export async function refreshModerationStatus() {
  if (!appOperation.customerToken) return;
  try {
    const res: any = await appOperation.customer.accountBlockStatusAPI();
    const status: BlockStatus | undefined = res?.data;
    if (status?.isBlocked) {
      lockForBlock(status);
      return;
    }
    if (status?.isSuspended) {
      // The server says suspended, not blocked any more: the block lock would make lockForSuspension ignore it
      if (getModerationLock()?.kind === "blocked") {
        setModerationLock(null);
      }
      lockForSuspension(suspensionFrom(status));
      return;
    }
    const kind = getModerationLock()?.kind;
    // Unblocked, or the suspension ended (or was lifted early): unlock() reloads the app and checks the photo warning
    if (kind === "blocked" || kind === 'suspended') {
      unlock();
      return;
    }
  } catch (error: any) {
    if (!isMissingEndpoint(error)) console.log("[Moderation] block status check failed:", error?.message);
  }
  await checkPhotoWarning();
}

/** Push types that mean the lock may have changed */
export const MODERATION_PUSH_TYPES = [
  "ACCOUNT_BLOCKED",
  "ACCOUNT_UNBLOCKED",
  "ACCOUNT_REVOKE_REJECTED",
  'ACCOUNT_SUSPENDED',
  'ACCOUNT_UNSUSPENDED',
  "PHOTO_WARNING",
];

let installed = false;
/** Called once at app start. */
export function installModerationController() {
  if (installed) return;
  installed = true;
  setModerationReportHandler((report) => {
    if (report.kind === "blocked") {
      lockForBlock(report.status);
    } else if (report.kind === 'suspended') {
      lockForSuspension(report.status);
    } else {
      lockForPhotoWarning(report.warning);
    }
  });
  NavigationService.setNavigationGuard((routeName) => {
    const lock = getModerationLock();
    if (!lock) return true;
    // Only the screen for the current lock; going back is not allowed
    return routeName === lockRoute(lock);
  });
}
