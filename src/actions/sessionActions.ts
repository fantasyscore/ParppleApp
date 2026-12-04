import AsyncStorage from "@react-native-async-storage/async-storage";
import { appOperation } from "../appOperation";
import { disconnectAllSockets } from "../common/Socket";
import {
  SUPER_LIKES_REMAINING_KEY,
  SWIPES_PER_DAY_KEY,
  SWIPES_REMAINING_KEY,
  USER_TOKEN_KEY,
} from "../helper/Constants";
import NavigationService from "../navigation/NavigationService";
import { NAVIGATION_WELCOME_SCREEN } from "../navigation/routes";
import { setAnalyticsUserId } from "../services/analyticsService";
import { clearAppsFlyerUserData } from "../services/appsFlyerService";
import { clearChatHistoryCache } from "./authActions";
import { logout } from "../slices/loginServices/authSlice";
import { clearModerationLock } from "../moderation/moderationState";

/**
 * Ends the signed-in session on the phone. The single place that knows everything a logout
 * (and the tail of "delete account") has to tear down; screens only dispatch it.
 *
 * Order matters: the token is dropped first so no request leaves with it any more, then sockets so nothing
 * reacts to the cleared state, then the store reset, then stored credentials, and finally back to the Welcome
 * (login) screen with the history cleared, which happens even if clearing storage fails, so the user is never
 * left signed in on a half-cleared session.
 */
export const endSession: any = () => async (dispatch: any) => {
  appOperation.setCustomerToken("");
  // A blocked / warned user may log out from the lock screen: the next account starts unlocked
  clearModerationLock();
  // Closes every socket for good and removes its listeners; with no token none of them reconnects
  disconnectAllSockets();
  clearChatHistoryCache();
  dispatch(logout());
  try {
    await AsyncStorage.multiRemove([
      USER_TOKEN_KEY,
      SWIPES_REMAINING_KEY,
      SUPER_LIKES_REMAINING_KEY,
      SWIPES_PER_DAY_KEY,
    ]);
    await setAnalyticsUserId(null);
    await clearAppsFlyerUserData();
  } catch (error) {
    console.warn("[Session] Cleanup after logout failed:", error);
  } finally {
    NavigationService.reset(NAVIGATION_WELCOME_SCREEN);
  }
};

// Set while a logout is running, so a logout tap plus several 401s at the same moment end the session once
let isLoggingOut = false;

/**
 * The user tapped "Log out" (Settings, Account blocked, Photo warning). Tells the server first, while the token is
 * still set (it drops this phone's push token, expires the auth token and closes the socket), then logs out on the
 * phone whatever the answer was: no internet, a timeout or a 401 must never leave the user stuck.
 */
export const logoutUser: any = () => async (dispatch: any) => {
  if (isLoggingOut) return;
  isLoggingOut = true;
  try {
    if (appOperation.customerToken) {
      try {
        await appOperation.customer.logoutAPI();
      } catch (error: any) {
        console.log("[Session] Logout API failed, logging out on the phone anyway:", error?.message);
      }
    }
    await dispatch(endSession());
  } finally {
    isLoggingOut = false;
  }
};

/**
 * Any API answered 401: the token no longer works (logged out elsewhere, expired). Logs out on the phone without
 * calling the logout API. Ignored when there is no token any more (late answers to requests sent before a logout)
 * or a logout is already running.
 */
export const handleUnauthorized: any = () => async (dispatch: any) => {
  if (isLoggingOut || !appOperation.customerToken) return;
  isLoggingOut = true;
  try {
    console.log("[Session] 401 from the server: ending the session");
    await dispatch(endSession());
  } finally {
    isLoggingOut = false;
  }
};
