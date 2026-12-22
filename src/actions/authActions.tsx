import { InteractionManager } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { appOperation } from "../appOperation";
import { USER_TOKEN_KEY } from "../helper/Constants";
import NavigationService from "../navigation/NavigationService";
import { NAVIGATION_BOTTOMTAB_SCREEN, NAVIGATION_CHATS_SCREEN, NAVIGATION_GANDER_SCREEN, NAVIGATION_OTP_SCREEN, NAVIGATION_PROCCED_SCREEN, NAVIGATION_SUBSCRIPTION_SCREEN, NAVIGATION_TAKING_SCREEN, NAVIGATION_USER_EDIT_PROFILE_SCREEN, NAVIGATION_WELCOME_SCREEN } from "../navigation/routes";
import { areChatsLocked } from '../utils/profile';
import { toastAlert } from "./UploadImageActions";
import Toast from "react-native-toast-message";
import { chatHistoryDetails, matchChatDetails, setAttributes, setDiscoverData, setGetProfile, setLikeByOther, setLikeYou, setListProfiles, removeUserFromProfileLists, setFilterFeed, setBlockedUsers, removeBlockedUser, restoreBlockedUser, blockedUserIdOf, setNewMatches, setOtherUserProfile, setRecentMatches, removeMatch, setTurnOnData, setViewByOhter, setViewYou } from "../slices/loginServices/authSlice";
import { logCustomEvent, logLogin, logSignUp, setAnalyticsUserId } from "../services/analyticsService";
import { rememberAppsFlyerLoginMethod, setAppsFlyerUserData, trackAppsFlyerFirstChat } from "../services/appsFlyerService";
import store from "../store/store";
import { isModerationLockError, reportModeration } from "../moderation/moderationState";
import { suspensionFrom } from '../moderation/moderationTypes';
import { checkPhotoWarning } from "../moderation/moderationController";

/**
 * Loads everything the signed-in app needs: profile, discovery feed, matches, likes, views and
 * turn-ons. Used on app start, after login and after onboarding. `listProfiles()` also moves the
 * user into the main tabs once the feed arrives.
 */
export const loadSessionData: any = () => (dispatch: any) => {
    // The feed and the profile decide what the first screen shows (and the feed moves the user into the tabs)
    const feed = dispatch(listProfiles());
    dispatch(getProfile(true));
    // The chats cached on disk by this sign-in: the first chats opened show their messages at once
    restoreChatHistoryCache();
    // Photos flagged by the admin lock the app until they are replaced (a blocked account shows up as a 403 above)
    checkPhotoWarning();
    // Everything else only fills badges and the other tabs: start it once the screen transition has finished so
    // its store updates and re-renders don't compete with the animation.
    InteractionManager.runAfterInteractions(() => {
        dispatch(discoverProfile());
        dispatch(getNewMatches());
        dispatch(getRecentMatches());
        dispatch(likeByOther());
        dispatch(likeYou());
        dispatch(viewProfileByOther());
        dispatch(youView());
        dispatch(turnOn({}));
    });
    // Resolves with the feed result so the caller can tell whether the user reached the main tabs
    return feed;
};

/** The server rejected the saved token: the user has to sign in again. */
export const isSessionExpiredError = (error: any) =>
    (error?.code === 401 || error?.code === 403) && !isModerationLockError(error);
/**
 * Login answer for an existing user who is blocked or suspended: the token is still issued (the user stays signed in),
 * but the app opens on the Account blocked / Account suspended screen instead of the feed. Missing accountStatus =
 * neither.
 */
const lockIfBlocked = (response: any) => {
    const accountStatus = response?.data?.accountStatus;
    if (accountStatus?.isBlocked) {
        reportModeration({ kind: "blocked", status: accountStatus });
        return true;
    }
    if (accountStatus?.isSuspended) {
        reportModeration({ kind: 'suspended', status: suspensionFrom(accountStatus) });
        return true;
    }
    return false;
};
/**
 * The server couldn't be reached (timeout, no internet) or a gateway in front of it is down (502/503/504): worth
 * retrying, the session itself may be fine. Not plain 500: the backend also uses it for real refusals, e.g.
 * "Your profile is not cleared" for an account that never finished sign-up.
 */
export const isConnectionError = (error: any) => !error?.code || [502, 503, 504].includes(error.code);
/**
 * After a login the server accepted (auth/registerUser or auth/verifyOtp, same answer): keep the token, then a blocked
 * account goes to its lock screen, a finished profile loads the feed (which opens the tabs), and anyone else goes on to
 * the sign-up steps via `startSignUp`.
 */
const completeLogin = async (response: any, dispatch: any, method: string, startSignUp: () => void) => {
    rememberAppsFlyerLoginMethod(method);
    toastAlert.showToastError(response.message);
    appOperation.setCustomerToken(response?.data?.tokenData?.token);
    await AsyncStorage.setItem(USER_TOKEN_KEY, response?.data?.tokenData?.token);
    if (lockIfBlocked(response)) return;
    if (response?.data?.profileCleared) {
        const userId = response?.data?.userData?.id || response?.data?.userData?._id || response?.data?.id;
        if (userId) {
            await setAnalyticsUserId(String(userId));
        }
        await logLogin(method);
        dispatch(loadSessionData());
    } else {
        startSignUp();
    }
};

export const userLogin: any = (data: any, gmail: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.guest.login(data);
        // Debug builds only: the response carries the login token
        if (__DEV__) console.log("[Login API] auth/registerUser response:", JSON.stringify(response, null, 2));

        if (response?.statusCode == 200) {
            await completeLogin(response, dispatch, data?.googleToken ? 'google' : data?.iosToken ? 'apple' : 'phone', () => {
                if (gmail) {
                    NavigationService.navigate(NAVIGATION_GANDER_SCREEN);
                } else {
                    NavigationService.navigate(NAVIGATION_OTP_SCREEN, { PhoneNumber: data?.phoneNumber })
                }
            });
            return true;
        } else {
            toastAlert.showToastError(response?.message || "Login failed. Please try again.");
            return false;
        }
    } catch (error: any) {
        if (__DEV__) console.log("[Login API] auth/registerUser failed:", { code: error?.code, message: error?.message });
        toastAlert.showToastError(loginErrorMessage(error, !!data?.googleToken));
        return false;
    }
};

/**
 * The message for a refused login. Google: the server checks the token with Google now. A 401 (expired / not for our
 * app / email not verified) means signing in again; the account chooser always opens fresh (the SDK is signed out
 * before every Google sign-in). A 503 is a server setup problem.
 */
const loginErrorMessage = (error: any, google: boolean): string => {
    if (google && error?.code === 401) return "Google sign-in didn't work. Please sign in with Google again.";
    if (google && error?.code === 503) return "Google sign-in isn't available right now. Please try again later.";
    return error?.message || "Login failed. Please try again.";
};
/** Result of a phone-login call: ok, or the message to show (and the HTTP status, 0 when offline) */
export type PhoneOtpResult = { ok: true; expiresInSeconds?: number } | { ok: false; message: string; status: number };

const phoneOtpFailure = (error: any, fallback: string): PhoneOtpResult => ({
    ok: false,
    message: error?.message || error?.msg || fallback,
    status: typeof error?.code === "number" ? error.code : Number(error?.statusCode) || 0,
});

/** Phone login, step 1: texts a code to a 10-digit Indian number. Never throws. */
export const sendPhoneOtpAPI: any = (phoneNumber: string) => async (): Promise<PhoneOtpResult> => {
    try {
        const response: any = await appOperation.guest.sendPhoneOtp(phoneNumber);
        if (response?.statusCode == 200 && response?.success !== false) {
            const expiresInSeconds = Number(response?.data?.expiresInSeconds);
            return { ok: true, expiresInSeconds: Number.isFinite(expiresInSeconds) && expiresInSeconds > 0 ? expiresInSeconds : 300 };
        }
        return phoneOtpFailure(response, "Couldn't send the code. Please try again.");
    } catch (error: any) {
        if (__DEV__) console.log("[Phone Login] sendOtp failed:", { code: error?.code, message: error?.message });
        return phoneOtpFailure(error, "Couldn't send the code. Please try again.");
    }
};

/**
 * Phone login, step 2: checks the code. On success the login continues exactly like Google / Apple (token, then the
 * feed for an existing profile or the sign-up steps for a new one). Never throws.
 */
export const verifyPhoneOtpAPI: any = (data: { phoneNumber: string; otp: string; fcmtoken?: string }) => async (dispatch: any): Promise<PhoneOtpResult> => {
    try {
        const response: any = await appOperation.guest.verifyPhoneOtp(data);
        if (response?.statusCode == 200 && response?.data?.tokenData?.token) {
            await completeLogin(response, dispatch, 'phone_otp', () => NavigationService.navigate(NAVIGATION_GANDER_SCREEN));
            return { ok: true };
        }
        return phoneOtpFailure(response, "Couldn't verify the code. Please try again.");
    } catch (error: any) {
        if (__DEV__) console.log("[Phone Login] verifyOtp failed:", { code: error?.code, message: error?.message });
        return phoneOtpFailure(error, "Couldn't verify the code. Please try again.");
    }
};

export const sendOtpApi: any = (data: any, gmail: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.guest.sendOtp(data);
        if (response?.statusCode == 200) {
            NavigationService.navigate(NAVIGATION_OTP_SCREEN, { PhoneNumber: data?.phoneNumber })
        } else {
        }
    } catch (error: any) {
        // toastAlert.showToastError(error);
    }
};
export const otpVerifyAPIOne: any = (data: any, gmail: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.guest.otpVerifyAPI(data);
        if (response?.success == true) {
            rememberAppsFlyerLoginMethod('phone_otp');
            toastAlert.showToastError(response.message);
            appOperation.setCustomerToken(response?.data?.token);
            await AsyncStorage.setItem(USER_TOKEN_KEY, response?.data?.token);
            if (lockIfBlocked(response)) return;
            if (response?.data?.profileCleared) {
                const userId = response?.data?.userData?.id || response?.data?.userData?._id || response?.data?.id;
                if (userId) {
                    await setAnalyticsUserId(String(userId));
                }
                await logLogin('phone_otp');
                dispatch(listProfiles());
                dispatch(getProfile(true));
                dispatch(discoverProfile())
            } else {
                NavigationService.navigate(NAVIGATION_PROCCED_SCREEN, { comming: "OTP" })
            }
        } else {
            toastAlert.showToastError(response.message);
        }
    } catch (error: any) {
        // toastAlert.showToastError(error);
    }
};
export const addProfile: any = (data: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.addProfileAPI(data);
        if (response?.statusCode == 200) {
            // The registration event must carry the user id, but a new user's id is only set once the profile is
            // loaded: fetch it first. In the background, so the user isn't kept waiting on the way to Home.
            void (async () => {
                try {
                    const me: any = await appOperation.customer.getProfileAPI();
                    const userId = me?.data?.id || me?.data?._id || me?.data?.userId;
                    if (userId) await setAnalyticsUserId(String(userId));
                } catch {
                    // Still log the registration, just without the user id
                }
                await logSignUp('profile_complete');
            })();
            dispatch(listProfiles(true));
            NavigationService.reset(NAVIGATION_BOTTOMTAB_SCREEN)
        } else {
            Toast.show({
                type: "error",
                text2: response?.message || "Unable to save your profile. Please try again.",
            });
        }
        return response;
    } catch (error: any) {
        // Non-2xx responses (e.g. a 400 validation error) arrive here, not in the else branch above
        Toast.show({
            type: "error",
            text2: error?.message || "Unable to save your profile. Please try again.",
        });
        return { statusCode: error?.code || 500, message: String(error?.message ?? error ?? "") };
    }
};
export const listProfiles: any = (navigate: any, skip?: number, limit?: number, merge?: boolean, filterData?: any) => async (dispatch: any, getState: any) => {
    // Prevent accidental rapid duplicate calls from multiple screens mounting.
    // (e.g. AuthLoading + Home focus effect)
    // Note: we only guard "in flight", not "already cached".
    if ((listProfiles as any)._inFlight) return { skipped: true };
    (listProfiles as any)._inFlight = true;
    try {
        const payload: any = {};
        if (skip !== undefined) payload.skip = skip;
        if (limit !== undefined) payload.limit = limit;
        // "All" tab: the city is sent empty, unless the user picked a city in the filter sheet
        payload.city = filterData?.global === false ? filterData?.city : "";
        payload.minAge = filterData?.preferredAgeRange?.min;
        payload.maxAge = filterData?.preferredAgeRange?.max;
        payload.photosOnly = filterData?.onlyImage;
        payload.anywhere = filterData?.global

        const response: any = await appOperation.customer.datingProfileAPI(payload);
        if (response?.statusCode == 200) {
            const responseData = Array.isArray(response?.data) ? response.data : [];
            const dataWithIndex = responseData.map((item: any) => ({
                ...item,
                index: Number.isFinite(Number(item?.index)) ? Number(item.index) : 0,
            }));

            if (merge && getState) {
                // Merge with existing profiles, avoiding duplicates
                const state = getState();
                const existingProfiles = state?.auth?.listProfiles || [];
                const existingIds = new Set(existingProfiles.map((p: any) => p._id));
                const newProfiles = dataWithIndex.filter((item: any) => !existingIds.has(item._id));
                if (newProfiles.length === 0) {
                    !navigate && NavigationService.reset(NAVIGATION_BOTTOMTAB_SCREEN)
                    return { data: dataWithIndex, newProfiles, mergedProfiles: existingProfiles };
                }
                const mergedProfiles = [...existingProfiles, ...newProfiles];
                dispatch(setListProfiles(mergedProfiles));
                !navigate && NavigationService.reset(NAVIGATION_BOTTOMTAB_SCREEN)
                return { data: dataWithIndex, newProfiles, mergedProfiles };
            } else {
                // Fresh fetch - replace all profiles
                dispatch(setListProfiles(dataWithIndex));
                !navigate && NavigationService.reset(NAVIGATION_BOTTOMTAB_SCREEN)
                return { data: dataWithIndex, newProfiles: dataWithIndex, mergedProfiles: dataWithIndex };
            }
        }
        return { data: [], newProfiles: [], mergedProfiles: [] };
    } catch (error: any) {
        // Only an expired/rejected session goes back to Welcome. A timeout, a dropped network or a server error
        // keeps the user where they are (they are still signed in) and says why. Other refusals (e.g. "Your profile
        // is not cleared" for an account that never finished sign-up) are left to the caller, without a toast.
        if (isSessionExpiredError(error)) {
            NavigationService.navigate(NAVIGATION_WELCOME_SCREEN);
        } else if (isConnectionError(error)) {
            toastAlert.showToastError(error?.message || "Couldn't load profiles. Please try again.");
        }
        return { data: [], newProfiles: [], mergedProfiles: [], error };
    } finally {
        (listProfiles as any)._inFlight = false;
    }
};
export type HomeFilterTab = "nearby" | "verified" | "online";
export const FILTER_FEED_LIMIT = 20;

/**
 * Loads one Home filter tab (Near By / Verified / Online) from showProfiles into auth.filterFeeds.
 * Resolves the number of profiles received, so callers know when a tab has no more pages.
 */
export const fetchFilterFeed: any =
    (tab: HomeFilterTab, options: { city?: string; skip?: number; append?: boolean } = {}) => async (dispatch: any) => {
        const { city, skip = 0, append = false } = options;
        try {
            const payload: any = { [tab]: true, skip, limit: FILTER_FEED_LIMIT };
            // Only Near By sends the city; Verified and Online do not
            if (tab === "nearby" && city) payload.city = city;
            
            const response: any = await appOperation.customer.datingProfileAPI(payload);
            // Debug: what the Verified tab's request sent and what the server answered
            if (tab === "verified") {
                console.log("[VerifiedFeed] request:", JSON.stringify(payload));
                console.log("[VerifiedFeed] response:", JSON.stringify({
                    statusCode: response?.statusCode,
                    message: response?.message,
                    count: Array.isArray(response?.data) ? response.data.length : response?.data,
                    firstProfile: Array.isArray(response?.data) ? response.data[0] : undefined,
                }));
            }
            if (response?.statusCode == 200) {
                const data: any[] = Array.isArray(response?.data) ? response.data : [];
                dispatch(setFilterFeed({ tab, profiles: data, append }));
                return data.length;
            }
        } catch (error: any) {
            console.log(error, `${tab} feed error`);
            if (tab === "verified") console.log("[VerifiedFeed] request failed:", String(error?.message ?? error));
        }
        // A failed first load still ends the tab's "loading" state with an empty list
        if (!append) dispatch(setFilterFeed({ tab, profiles: [], append: false }));
        return 0;
    };

/**
 * Sends a like / dislike. Resolves `{ limitReached: true }` when the server refused a like because the user's free
 * likes for today are used up (it answers 200 with `data.limitReached` and doesn't save the like).
 */
export const swipeLikeDisLike: any = (data: any) => async (dispatch: any): Promise<{ limitReached: boolean }> => {
    try {
        const response: any = await appOperation.customer.swipeLikeDisLikeAPI(data);
        if (response?.statusCode == 200) {
            if (response?.data?.limitReached === true) return { limitReached: true };
            logCustomEvent('profile_swipe', { action: String(data?.type ?? '') });
        }
    } catch (error: any) {
        // toastAlert.showToastError(error);
    }
    return { limitReached: false };
};
export const turnOn: any = (data: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.turnOnAPI(data);
        console.log(response, "responseresponseresponse");

        if (response?.statusCode == 200) {
            dispatch(setTurnOnData(response?.data))
        }
    } catch (error: any) {
        // toastAlert.showToastError(error);
    }
};
export const likeByOther: any = () => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.likesLikeYouAPI();
        if (response?.statusCode == 200) {
            dispatch(setLikeByOther(response?.data))
        }
    } catch (error: any) {
        // toastAlert.showToastError(error);
    }
};
export const likeYou: any = () => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.youLikedAPI();
        if (response?.statusCode == 200) {
            dispatch(setLikeYou(response?.data))
        }
    } catch (error: any) {
        // toastAlert.showToastError(error);
    }
};
// The session load right after login and the View tab's focus refresh can ask at the same moment: the second
// caller shares the request already running instead of sending the same POST again.
const viewProfileByOtherInFlight: { current: Promise<void> | null } = { current: null };
export const viewProfileByOther: any = () => (dispatch: any) => {
    if (viewProfileByOtherInFlight.current) return viewProfileByOtherInFlight.current;
    viewProfileByOtherInFlight.current = (async () => {
        try {
            const response: any = await appOperation.customer.viewProfileByOtherAPI();
            if (response?.statusCode === 200) {
                dispatch(setViewYou(response?.data));
            }
        } catch (error: any) {
            // toastAlert.showToastError(error);
        } finally {
            viewProfileByOtherInFlight.current = null;
        }
    })();
    return viewProfileByOtherInFlight.current;
};
const youViewInFlight: { current: Promise<void> | null } = { current: null };
/** POST datting-profile/viewsOnProfile */
export const youView: any = () => (dispatch: any) => {
    if (youViewInFlight.current) return youViewInFlight.current;
    youViewInFlight.current = (async () => {
        try {
            const response: any = await appOperation.customer.youViewAPI();
            if (response?.statusCode === 200) {
                dispatch(setViewByOhter(response?.data));
            }
        } catch (error: any) {
            // toastAlert.showToastError(error);
        } finally {
            youViewInFlight.current = null;
        }
    })();
    return youViewInFlight.current;
};
/**
 * POST datting-profile/registerView: tells the backend the signed-in user opened this person's full profile, which
 * feeds their "Viewed You" and our "You Viewed". Fire and forget: never throws and never shows an error.
 * Accepts a feed or a list item: lists carry the person's id in `userId`, the feed in `_id`.
 */
export const registerProfileView = (profile: any): void => {
    const viewedId = profile?.userId || profile?._id || profile?.id;
    const me: any = store.getState().auth.userData;
    // Only a published profile leaves a view; a hidden one browses without being seen
    if (me?.isPublish !== true) return;
    if (!viewedId || String(viewedId) === String(me?._id)) return;
    Promise.resolve(appOperation.customer.registerViewAPI(String(viewedId))).catch((error: any) =>
        console.log("[registerView] failed:", String(error?.message ?? error))
    );
};
export const getOtherProfile: any =(data: any, setCurrentProfileData: any, setOtherUserProfile: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.otherDataProfileAPI(data);

        if (response?.statusCode == 200) {
            setCurrentProfileData(response?.data);
            setOtherUserProfile(true)
        }
    } catch (error: any) {
        console.log(error, "error");
    }
};
/** Loads the signed-in user's profile. Resolves true when it arrived, false when it failed, "skipped" when one was already loading. */
export const getProfile: any = (navigate: any, profile: any) => async (dispatch: any): Promise<boolean | "skipped"> => {
    if ((getProfile as any)._inFlight) return "skipped";
    (getProfile as any)._inFlight = true;
    try {
        const response: any = await appOperation.customer.getProfileAPI();
        if (response?.statusCode == 200) {
            dispatch(setGetProfile(response?.data));
            dispatch(setOtherUserProfile(response?.data));
            const userId = response?.data?.id || response?.data?._id || response?.data?.userId;
            if (userId) {
                await setAnalyticsUserId(String(userId));
            }
            // Hashed identifiers for ad matching. Google sign-in fills the gaps the profile leaves (surname)
            const profileData = response?.data ?? {};
            const googleUser = (store.getState() as any)?.auth?.emailAuth?.data?.user;
            setAppsFlyerUserData({
                email: profileData.email || googleUser?.email,
                phoneNumber: profileData.phoneNumber ?? profileData.phone,
                countryCode: profileData.countryCode,
                firstName: profileData.firstName || googleUser?.givenName,
                lastName: profileData.lastName || googleUser?.familyName,
            });
            !navigate && NavigationService.navigate(NAVIGATION_USER_EDIT_PROFILE_SCREEN, { other: false, profile: profile })
            return true;
        }
        return false;
    } catch (error: any) {
        // toastAlert.showToastError(error);
        return false;
    } finally {
        (getProfile as any)._inFlight = false;
    }
};
let isEditing = false;
export const editProfile: any = (data: any, navigate: any) => async (dispatch: any) => {
    if (isEditing) {
        console.log("Edit already in progress — skipping...");
        return;
    }
    isEditing = true;
    try {
        const response: any = await appOperation.customer.editProfileAPI(data);
        if (response?.statusCode == 200) {
            dispatch(getProfile(true));
            // navigate ? console.log() : NavigationService.goBack();
        } else {
            toastAlert.showToastError(response?.message || "Something went wrong!");
        }
    } catch (error: any) {
        console.log(error, "error");
        // A 400 is a rule the server enforces (e.g. "Please add at least 3 photos to your profile"): show it as-is
        if (error?.code === 400 && error?.message) toastAlert.showToastError(error.message);
    } finally {
        isEditing = false;
    }
};

export const attributesGet: any = () => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.attributesAPI();
        if (response?.statusCode == 200) {
            dispatch(setAttributes(response?.data));
        }
    } catch (error: any) {
        // toastAlert.showToastError(error);
    }
};
export const editFilter: any = (data: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.editFilterAPI(data);
        if (response?.statusCode == 200) {
            NavigationService.goBack()
        }
    } catch (error: any) {
        // toastAlert.showToastError(error);
    }
};
export const discoverProfile: any = () => async (dispatch: any) => {
    if ((discoverProfile as any)._inFlight) return;
    (discoverProfile as any)._inFlight = true;
    try {
        const response: any = await appOperation.customer.discoverAPI();
        if (response?.statusCode == 200) {
            dispatch(setDiscoverData(response?.data))
        }
    } catch (error: any) {
    } finally {
        (discoverProfile as any)._inFlight = false;
    }
};
/** Page size of the chats list and the new matches (sent as `limit`, with `skip`, in the request body) */
export const MATCHES_PAGE_LIMIT = 10;

/**
 * Body for a matches request. A next page asks from the end of what is loaded. A reload (screen focus, socket,
 * notification) asks from the start for as many as are already loaded (at least one page), so it never cuts a list
 * the user scrolled down back to its first page.
 */
const matchesPageBody = (loaded: number, append: boolean) =>
    append
        ? { skip: loaded, limit: MATCHES_PAGE_LIMIT }
        : { skip: 0, limit: Math.max(MATCHES_PAGE_LIMIT, Math.ceil(loaded / MATCHES_PAGE_LIMIT) * MATCHES_PAGE_LIMIT) };

/** Adds a next page to a list, leaving out what it already has (same matchId) */
const appendMatches = (current: any[], page: any[]) => {
    const known = new Set(current.map((item: any) => String(item?.matchId ?? item?._id)));
    return [...current, ...page.filter((item: any) => !known.has(String(item?.matchId ?? item?._id)))];
};

/**
 * A reloaded list, where every item that didn't change is the very object already in the store. Memoized rows then
 * skip re-rendering, and a reload that changed nothing returns `current` itself (the caller then doesn't update the
 * store at all), so a background refresh doesn't make the list flicker or move under the user's finger.
 */
const keepUnchangedItems = (current: any[], fresh: any[]) => {
    const known = new Map<string, any>();
    current.forEach((item: any) => known.set(String(item?.matchId ?? item?._id), item));
    let same = current.length === fresh.length;
    const merged = fresh.map((item: any, index: number) => {
        const old = known.get(String(item?.matchId ?? item?._id));
        let result = item;
        if (old) {
            try {
                if (JSON.stringify(old) === JSON.stringify(item)) result = old;
            } catch {
                // Not comparable: use the new item
            }
        }
        if (result !== current[index]) same = false;
        return result;
    });
    return same ? current : merged;
};

/**
 * When each chat in the chats list was last changed on this phone (a message arrived over the socket, or one was sent),
 * by this phone's clock. A list refresh that was requested before such a change answers with older data for that chat,
 * so the chat keeps its local version (see getNewMatches). Only this phone's clock is compared, never the server's.
 */
const chatListLocalUpdates = new Map<string, number>();
/** When a change here also moved the chat to the top of the list (a message arrived or was sent) */
const chatListLocalMoves = new Map<string, number>();
/**
 * `movedToTop`: the change put the chat at the top (a new message). Otherwise (read, a new preview after leaving or
 * deleting) the chat keeps its place: a refresh keeps its local version where the server lists it.
 */
export const noteChatListLocalUpdate = (matchId: string, movedToTop = false) => {
    if (!matchId) {
        return;
    }
    const key = String(matchId);
    const now = Date.now();
    chatListLocalUpdates.set(key, now);
    if (movedToTop) {
        chatListLocalMoves.set(key, now);
    }
};

/**
 * When the chat screen was last left. The chats screen waits for the slide back only right after that (on a plain tab
 * switch there is no slide to wait for).
 */
let chatScreenLeftAt = 0;
export const noteChatScreenLeft = () => {
    chatScreenLeftAt = Date.now();
};
export const wasChatScreenJustLeft = (withinMs = 1000) => Date.now() - chatScreenLeftAt < withinMs;

/** When a chat's newest message was sent, for comparing two versions of the same chat */
const lastMessageTime = (chat: any) => new Date(chat?.lastMessage?.createdAt ?? 0).getTime() || 0;

/**
 * Loads the chats list (`append`: its next page). Resolves how many items the server sent (fewer than the limit:
 * nothing more to load), or null when the request failed.
 */
export const getNewMatches: any = (options: { append?: boolean } = {}) => async (dispatch: any, getState: any) => {
    const append = !!options.append;
    try {
        const current: any[] = getState?.()?.auth?.newMatches ?? [];
        const body = matchesPageBody(current.length, append);
        const requestedAt = Date.now();
        const response: any = await appOperation.customer.newMatchesAPI(body);

        if (response?.statusCode == 200) {
            const page: any[] = Array.isArray(response?.data) ? response.data : [];
            const latest: any[] = getState?.()?.auth?.newMatches ?? [];
            // Chats changed here after this request left keep their local version: the answer was made before that
            // change and would bring back an old preview or unread count. Those a new message moved to the top stay on
            // top (in their local order); the others (read, a new preview after leaving or deleting) stay where the
            // server lists them, so reading a chat never moves it up.
            let fresh = page;
            if (!append) {
                const changedSince = latest.filter((chat: any) => (chatListLocalUpdates.get(String(chat?.matchId)) ?? 0) > requestedAt);
                if (changedSince.length > 0) {
                    const localById = new Map(changedSince.map((chat: any) => [String(chat?.matchId), chat]));
                    const movedToTop = changedSince.filter((chat: any) => (chatListLocalMoves.get(String(chat?.matchId)) ?? 0) > requestedAt);
                    const movedIds = new Set(movedToTop.map((chat: any) => String(chat?.matchId)));
                    fresh = [
                        ...movedToTop,
                        ...page
                            .filter((chat: any) => !movedIds.has(String(chat?.matchId)))
                            .map((chat: any) => localById.get(String(chat?.matchId)) ?? chat),
                    ];
                }
            }
            const next = append ? appendMatches(latest, page) : keepUnchangedItems(latest, fresh);
            // Nothing changed (a refresh that brought the same chats): leave the store, and the list, as they are
            if (next !== latest) {
                dispatch(setNewMatches(next));
            }
            if (!append) {
                // A chat whose newest message is a different one now has a cached history that may lack it
                const before = new Map(latest.map((chat: any) => [String(chat?.matchId), chat]));
                next.forEach((chat: any) => {
                    const old = before.get(String(chat?.matchId));
                    if (old && old !== chat && lastMessageTime(old) !== lastMessageTime(chat)) {
                        markChatHistoryStale(chat.matchId);
                    }
                });
                // The top chats' histories are fetched ahead (from wherever the list was loaded, not only the chats screen)
                prefetchChatHistories(next);
            }
            return page.length;
        }
    } catch (error: any) {
    }
    return null;
};
export const publishProfileEveryone: any = (data: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.publishProfileAPI(data);

        if (response?.statusCode == 200) {
            dispatch(getProfile(true) as any);
            // dispatch(setNewMatches(response?.data))
        }
    } catch (error: any) {
    }
};
/** Loads the new matches (`append`: their next page). Resolves how many the server sent, or null on failure. */
export const getRecentMatches: any = (options: { append?: boolean } = {}) => async (dispatch: any, getState: any) => {
    const append = !!options.append;
    try {
        const current: any[] = getState?.()?.auth?.recentMatches ?? [];
        const body = matchesPageBody(current.length, append);
        const response: any = await appOperation.customer.recentMatchesAPI(body);

        if (response?.statusCode == 200) {
            const page: any[] = Array.isArray(response?.data) ? response.data : [];
            const latest: any[] = getState?.()?.auth?.recentMatches ?? [];
            const next = append ? appendMatches(latest, page) : keepUnchangedItems(latest, page);
            // Nothing changed (a refresh that brought the same matches): the store, and the new-matches row, stay as they are
            if (next !== latest) {
                dispatch(setRecentMatches(next));
            }
            return page.length;
        }
    } catch (error: any) {
    }
    return null;
};
/** `userId` is only used to drop the user from the local lists; the API itself just needs the matchId */
export const userUnmatchAPI: any = (data: any, userId?: string) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.userUnMatchApi(data);
        if (response?.statusCode == 200) {
            // Gone from both lists at once; the Chats screen skips refetching for a few seconds after a visit
            dispatch(removeMatch({ matchId: data?.matchId, userId }))
            dispatch(getNewMatches())
            dispatch(getRecentMatches())
            return NavigationService.navigate(NAVIGATION_CHATS_SCREEN)
        }
    } catch (error: any) {
    }
};
export const userBlockAPI: any = (data: any, options: { navigateToChats?: boolean } = {}) => async (dispatch: any) => {
    const { navigateToChats = true } = options;
    try {
        const response: any = await appOperation.customer.userBlockAPI(data);
        if (response?.statusCode == 200) {
            dispatch(getNewMatches())
            dispatch(getRecentMatches())
            if (navigateToChats) NavigationService.navigate(NAVIGATION_CHATS_SCREEN)
            return true;
        }
        return false;
    } catch (error: any) {
        console.log(error, "errorerrorerror");

    }
};
// ---- Chat history cache ----
// The first page of each chat's history, so opening a chat paints its messages at once (like WhatsApp) while the fresh
// page loads in the background. Kept in memory, and the most recently updated chats also on disk, so this works right
// after the app starts too.
const chatHistoryCache = new Map<string, any[]>();
/**
 * Chats whose history is kept in memory: the most recently updated ones. Without a limit every chat opened or
 * prefetched stayed in memory for the whole session (up to 50 messages each).
 */
const CHAT_CACHE_MEMORY_CHATS = 30;
/** Bumped whenever a chat's cached history is replaced, so a slower background answer never overwrites newer data */
const chatHistoryVersions = new Map<string, number>();
/** Chats whose cached history may be missing newer messages (a message arrived after it was cached) */
const staleChatHistoryIds = new Set<string>();
/** First-page requests on their way, per chat: opening that chat meanwhile uses the same answer instead of asking again */
const firstPageRequests = new Map<string, Promise<{ ok: boolean; data: any }>>();
/** Bumped when the session ends: answers to requests sent before that are not cached */
let cacheGeneration = 0;

/** How many chats at the top of the chats list get their history fetched ahead of time */
export const PREFETCH_TOP_CHATS = 8;
/** Prefetch requests sent side by side */
const PREFETCH_PARALLEL = 4;
const CHAT_CACHE_STORAGE_KEY = '@parpple_chat_history_cache_v1';
/** Chats kept on disk (the most recently updated ones) */
const CHAT_CACHE_DISK_CHATS = 10;
const CHAT_CACHE_SAVE_DELAY_MS = 1000;
let chatCacheSaveTimer: ReturnType<typeof setTimeout> | null = null;

/** Which sign-in the cache on disk belongs to: the end of the login token (different for every sign-in) */
const chatCacheOwner = () => String(appOperation.customerToken || '').slice(-24);

/** Writes the most recently updated chats to disk, a moment after the last change */
const saveChatCacheSoon = () => {
    if (chatCacheSaveTimer) {
        clearTimeout(chatCacheSaveTimer);
    }
    chatCacheSaveTimer = setTimeout(() => {
        chatCacheSaveTimer = null;
        const owner = chatCacheOwner();
        if (!owner) {
            return;
        }
        // Map order is "least recently updated first": the last ones are kept
        const chats = Array.from(chatHistoryCache.entries()).slice(-CHAT_CACHE_DISK_CHATS);
        AsyncStorage.setItem(CHAT_CACHE_STORAGE_KEY, JSON.stringify({ owner, chats })).catch(() => undefined);
    }, CHAT_CACHE_SAVE_DELAY_MS);
};

/**
 * Stores a chat's first page. `fresh`: it is up to date (a server answer, or what the chat screen showed when it was
 * left), so the chat is no longer stale.
 */
const putChatHistory = (matchId: string, items: any[], fresh: boolean) => {
    // Signed out: nothing is cached any more. On logout the open chat screen unmounts only after the cache was cleared,
    // and its "remember what was on screen" would otherwise put the previous account's messages back into the cache
    // (and the next account's session would then save them to disk).
    if (!appOperation.customerToken) {
        return;
    }
    const key = String(matchId);
    chatHistoryCache.delete(key);
    chatHistoryCache.set(key, items);
    // Over the limit: the least recently updated chats go (Map order: least recently updated first). The open chat is
    // never dropped; a dropped chat simply loads again when it is opened or prefetched.
    if (chatHistoryCache.size > CHAT_CACHE_MEMORY_CHATS) {
        const openMatchId = String((store.getState() as any)?.inAppNotification?.activeChatMatchId ?? '');
        for (const oldKey of chatHistoryCache.keys()) {
            if (chatHistoryCache.size <= CHAT_CACHE_MEMORY_CHATS) {
                break;
            }
            if (oldKey !== key && oldKey !== openMatchId) {
                chatHistoryCache.delete(oldKey);
                staleChatHistoryIds.delete(oldKey);
            }
        }
    }
    chatHistoryVersions.set(key, (chatHistoryVersions.get(key) ?? 0) + 1);
    if (fresh) {
        staleChatHistoryIds.delete(key);
    }
    saveChatCacheSoon();
};

/** Logout: everything cached for the account is dropped, in memory and on disk */
export const clearChatHistoryCache = () => {
    cacheGeneration += 1;
    chatListLocalUpdates.clear();
    chatListLocalMoves.clear();
    shownHistorySeq.clear();
    chatHistoryCache.clear();
    chatHistoryVersions.clear();
    staleChatHistoryIds.clear();
    firstPageRequests.clear();
    if (chatCacheSaveTimer) {
        clearTimeout(chatCacheSaveTimer);
        chatCacheSaveTimer = null;
    }
    AsyncStorage.removeItem(CHAT_CACHE_STORAGE_KEY).catch(() => undefined);
};

/**
 * App start (signed in): the chats cached on disk by this sign-in are loaded into memory, so the first chats opened
 * show their messages at once. They may be out of date, so they are refreshed in the background (marked stale).
 */
export const restoreChatHistoryCache = async () => {
    const owner = chatCacheOwner();
    if (!owner) {
        return;
    }
    const generation = cacheGeneration;
    try {
        const raw = await AsyncStorage.getItem(CHAT_CACHE_STORAGE_KEY);
        if (!raw || generation !== cacheGeneration) {
            return;
        }
        const saved = JSON.parse(raw);
        if (saved?.owner !== owner || !Array.isArray(saved?.chats)) {
            // Left by another sign-in: not this account's
            AsyncStorage.removeItem(CHAT_CACHE_STORAGE_KEY).catch(() => undefined);
            return;
        }
        saved.chats.forEach((entry: any) => {
            const [matchId, items] = Array.isArray(entry) ? entry : [];
            const key = String(matchId ?? '');
            // What is already in memory is newer than the disk
            if (!key || !Array.isArray(items) || chatHistoryCache.has(key)) {
                return;
            }
            chatHistoryCache.set(key, items);
            staleChatHistoryIds.add(key);
        });
    } catch {
        // Nothing usable stored: the chats load as before
    }
};

/** A message arrived in a chat after its history was cached: the cache is refreshed before (or when) it is opened */
export const markChatHistoryStale = (matchId: string) => {
    const key = String(matchId ?? '');
    if (!key) {
        return;
    }
    if (chatHistoryCache.has(key)) {
        staleChatHistoryIds.add(key);
    }
    // A first-page request already on its way was sent before this message, so its answer lacks it: it is no longer
    // shared with anyone who asks next, and its answer is not cached (the version moves on)
    firstPageRequests.delete(key);
    chatHistoryVersions.set(key, (chatHistoryVersions.get(key) ?? 0) + 1);
};

/**
 * Loads the first page of a chat's history. `reuseRunning`: a request for it already on its way is shared (opening a
 * chat that is being prefetched); otherwise a new request is sent, for callers that need what the server has now (a
 * reply whose quote is missing, coming back to the app, a push). The answer is cached unless something newer was cached
 * meanwhile (the chat was left, which caches what it showed), a message arrived after it was sent, or the session ended.
 */
const requestFirstPage = (otherUserId: string, matchId: string, reuseRunning: boolean): Promise<{ ok: boolean; data: any }> => {
    const key = String(matchId);
    const running = firstPageRequests.get(key);
    if (running && reuseRunning) {
        return running;
    }
    if (running) {
        // The request already on its way is older than this one: its answer must not be cached over this one's
        chatHistoryVersions.set(key, (chatHistoryVersions.get(key) ?? 0) + 1);
    }
    const generation = cacheGeneration;
    const version = chatHistoryVersions.get(key) ?? 0;
    const entry: { request?: Promise<{ ok: boolean; data: any }> } = {};
    entry.request = (async () => {
        // Always asynchronous, so the request is registered below before it can finish
        await Promise.resolve();
        try {
            const response: any = await appOperation.customer.chatHistortAPI(
                { otherUserId, matchId },
                { page: 1, limit: CHAT_HISTORY_PAGE_SIZE }
            );
            if (Number(response?.statusCode) !== 200) {
                return { ok: false, data: null };
            }
            if (Array.isArray(response.data) && generation === cacheGeneration && (chatHistoryVersions.get(key) ?? 0) === version) {
                putChatHistory(key, response.data, true);
            }
            return { ok: true, data: response.data };
        } catch {
            return { ok: false, data: null };
        } finally {
            if (firstPageRequests.get(key) === entry.request) {
                firstPageRequests.delete(key);
            }
        }
    })();
    firstPageRequests.set(key, entry.request);
    return entry.request;
};

/**
 * Loads the first page of history of the top chats in the background (those not cached yet, or stale), a few at a
 * time, so opening one of them shows its messages at once instead of a loader or messages popping in.
 */
export const prefetchChatHistories = async (chats: any[], limit = PREFETCH_TOP_CHATS) => {
    // The open chat keeps its own history up to date
    const openMatchId = String((store.getState() as any)?.inAppNotification?.activeChatMatchId ?? '');
    const targets = (chats ?? [])
        .slice(0, limit)
        .filter((chat: any) => {
            if (!chat?.matchId || !chat?.userId || !chat?.lastMessage) {
                return false;
            }
            const key = String(chat.matchId);
            if (key === openMatchId || firstPageRequests.has(key)) {
                return false;
            }
            return !chatHistoryCache.has(key) || staleChatHistoryIds.has(key);
        });
    for (let index = 0; index < targets.length; index += PREFETCH_PARALLEL) {
        await Promise.all(
            targets.slice(index, index + PREFETCH_PARALLEL).map((chat: any) => requestFirstPage(chat.userId, chat.matchId, true))
        );
    }
};

/**
 * Messages arrived in chats that are not open: their cached histories are refreshed shortly after (once per burst of
 * messages), so opening them shows the new messages at once.
 */
const STALE_REFRESH_DELAY_MS = 1200;
let staleRefreshTimer: ReturnType<typeof setTimeout> | null = null;
export const scheduleChatHistoryRefresh = () => {
    if (staleRefreshTimer) {
        return;
    }
    staleRefreshTimer = setTimeout(() => {
        staleRefreshTimer = null;
        prefetchChatHistories((store.getState() as any)?.auth?.newMatches ?? []);
    }, STALE_REFRESH_DELAY_MS);
};

/** Replaces the cached history of a chat (the chat screen saves what it shows when it is left). */
export const setChatHistoryCache = (matchId: string, items: any[]) => {
    putChatHistory(matchId, items, true);
};
/** A deleted message must not come back from the cached history the next time the chat opens. */
export const removeMessageFromChatHistoryCache = (matchId: string, messageId: string) => {
    const cached = chatHistoryCache.get(String(matchId));
    if (!cached) {
        return;
    }
    putChatHistory(
        String(matchId),
        cached.filter((message: any) => String(message?._id ?? message?.messageId ?? message?.id) !== String(messageId)),
        false
    );
};

/** Messages per chat-history request (first load and each older page; the server allows up to 100) */
export const CHAT_HISTORY_PAGE_SIZE = 50;
/** The chat whose history was asked for last: an answer for any other chat is not shown (the user moved on) */
let latestHistoryMatchId: string | null = null;
/**
 * Every history request gets a number. Per chat, the number of the answer shown last: an answer that comes back after
 * a newer request's answer was already shown is older, so it is not shown over it.
 */
let historyCallSeq = 0;
const shownHistorySeq = new Map<string, number>();
/**
 * Loads (and shows) a chat's history. `options.reuseRunning`: share a first-page request for this chat that is already
 * on its way (only for opening a chat, which may be being prefetched); every other caller gets a new request.
 */
export const chatHistoryAPI: any = (data: any, params: any, shouldNavigate: boolean = true, options: { reuseRunning?: boolean } = {}) => async (dispatch: any) => {
    const matchKey = data?.matchId ? String(data.matchId) : null;
    const generation = cacheGeneration;
    historyCallSeq += 1;
    const callSeq = historyCallSeq;
    if (matchKey) {
        latestHistoryMatchId = matchKey;
    }
    try {
        let ok = false;
        let items: any = null;
        if (matchKey && data?.otherUserId && params?.page === 1 && (params?.limit ?? CHAT_HISTORY_PAGE_SIZE) === CHAT_HISTORY_PAGE_SIZE) {
            // The first page: cached, and (when opening a chat) shared with a prefetch of it that is already on its way
            ({ ok, data: items } = await requestFirstPage(data.otherUserId, matchKey, !!options.reuseRunning));
        } else {
            const response: any = await appOperation.customer.chatHistortAPI(data, params);
            ok = Number(response?.statusCode) === 200;
            items = response?.data;
        }
        // Failed, or the session ended meanwhile (logout): nothing to show
        if (!ok || generation !== cacheGeneration) {
            return;
        }
        // A late answer for a chat the user has already left for another one: it is cached, but must not replace the
        // history of the chat on screen
        if (matchKey && latestHistoryMatchId && latestHistoryMatchId !== matchKey) {
            return;
        }
        if (matchKey) {
            // A newer request for this chat has already been answered and shown: this older answer is dropped
            if ((shownHistorySeq.get(matchKey) ?? 0) > callSeq) {
                return;
            }
            shownHistorySeq.set(matchKey, callSeq);
        }
        dispatch(chatHistoryDetails(items))
        if (shouldNavigate) {
            NavigationService.navigate(NAVIGATION_TAKING_SCREEN)
        }
    } catch (error: any) {
    }
};
/** Taps on a chat while another chat is still sliding in are ignored for at most this long */
const CHAT_OPEN_GUARD_MS = 800;
let chatOpeningUntil = 0;
/** The chat screen has finished sliding in: the next tap on a chat opens it at once */
export const markChatOpenSettled = () => {
    chatOpeningUntil = 0;
};
/**
 * Opens the chat for a match: resets the chat state, navigates to the chat screen and loads the first page of history.
 * Shared by every screen that lists matches so the flow stays identical.
 */
export const openMatchChat: any = (item: any, options: { force?: boolean } = {}) => (dispatch: any, getState: any) => {
    // A man without a subscription can't open a chat (see areChatsLocked). Every way into a chat comes through here
    // (the chats list, All Matches, the in-app banner, a notification tap), so none of them gets past the lock: they
    // open the subscription instead.
    if (areChatsLocked(getState?.()?.auth?.userData)) {
        NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN);
        return;
    }
    // A second tap, or a tap on another chat, while a chat is still sliding in is ignored (like WhatsApp): it used to
    // send a second history request, or open the other chat with the first one's messages. `force`: an in-app banner
    // or a notification tap always opens (the banner is gone by then, so an ignored tap couldn't be repeated).
    if (!options.force && Date.now() < chatOpeningUntil) {
        return;
    }
    // A forced open doesn't start the guard: a banner tap from inside a chat reuses that screen (no slide-in to end the
    // guard), so the chats list ignored taps for the whole guard time afterwards
    if (!options.force) {
        chatOpeningUntil = Date.now() + CHAT_OPEN_GUARD_MS;
    }
    const forEmptyChat = item?.lastMessage === null;
    const cached = chatHistoryCache.get(String(item.matchId));
    dispatch(chatHistoryDetails(cached ?? []));
    dispatch(matchChatDetails(item));
    // historyCached: the chat can show its messages right away; otherwise it shows a loader until the history arrives
    NavigationService.navigate(NAVIGATION_TAKING_SCREEN, { forEmptyChat, historyCached: forEmptyChat || cached !== undefined });
    dispatch(chatHistoryAPI({ otherUserId: item.userId, matchId: item.matchId }, { page: 1, limit: CHAT_HISTORY_PAGE_SIZE }, false, { reuseRunning: true }));
};
export const subscriptionVerifyAPI: any = (data: any, params: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.subscriptionverifyAPI(data);
        if (response?.statusCode == 200) {
            toastAlert.showToastError(response?.message || "Subscription verified and activated");
        }
        return response;
    } catch (error: any) {
        throw error;
    }
};
export const verifyconsumableitemsAPI: any = (data: any, params: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.verifyconsumableAPI(data);
        if (response?.statusCode == 200) {
            toastAlert.showToastError(response?.message || "Subscription verified and activated");
        }
        return response;
    } catch (error: any) {
        throw error;
    }
};
export const sendCrushNotesAPI: any = (data: any, params: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.crushnotesSenderAPI(data);
        if (response?.statusCode == 200) {
            toastAlert.showToastError(response.message)
            trackAppsFlyerFirstChat((store.getState() as any)?.auth?.userData?._id);
        }
        return response;
    } catch (error: any) {
        toastAlert.showToastError("You can only send one crush note to this user per 24 hours")
        throw error;
    }
};

export const activateBoostAPI: any = () => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.boostActivateAPI();
        if (response?.statusCode == 200) {
            dispatch(getProfile(true));
        }
        return true;
    } catch (error: any) {
        // toastAlert.showToastError(error?.message || "Failed to activate boost");
        throw error;
    }
};
export const sendAdvanceFilter: any = (data: any, params: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.advanceFilterAPI(data);
        if (response?.statusCode == 200) {
        }
        return response;
    } catch (error: any) {
        throw error;
    }
};
export const objectSendAPI: any = (data: any, params: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.sendObject(data);
        if (response?.statusCode == 200) {
        }
        return response;
    } catch (error: any) {
        throw error;
    }
};
export const crushNoteAccecptAPI: any = (data: any, matchChatUserDetails: any, notNavigate: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.crushNoteAccecpt(data);
        console.log(response, "response");

        if (response?.statusCode == 200) {
            if (notNavigate) {
                NavigationService.goBack()
            } else {
                const data = {
                    otherUserId: matchChatUserDetails.userId,
                    matchId: response.data,
                };
                const params = {
                    page: 1,
                    limit: CHAT_HISTORY_PAGE_SIZE,
                };
                dispatch(chatHistoryDetails([]));
                dispatch(matchChatDetails(matchChatUserDetails));
                NavigationService.replace(NAVIGATION_TAKING_SCREEN);
                dispatch(chatHistoryAPI(data, params, false));
            }
        }
    } catch (error: any) {
        console.log(error, "errorerrorerrorerrorerror");
        throw error;
    }
};
export const deleteAccountAPI: any = () => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.deleteAccount();
        if (response?.statusCode == 200) {
            console.log(response, "responseresponseresponse");

        }
        return response;
    } catch (error: any) {
        throw error;
    }
};
export const iosPucrchesAPIIs: any = (data: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.iosPurchesAPI(data);
        if (response?.statusCode == 200) {
            console.log(response, "responseresponseresponse");

        }
        return response;
    } catch (error: any) {
        throw error;
    }
};


export const reportUserAPI: any =
    (payload: { reportedUserId: string; subject: string; body: string }) => async (dispatch: any) => {
        try {
            const response: any = await appOperation.customer.reportUserAPI(payload);
            if (response?.statusCode == 200) {
                // The reported profile disappears from Home / Likes / Views right away
                dispatch(removeUserFromProfileLists(payload.reportedUserId));
                return response;
            }
            // Toast.show({
            //     type: "error",
            //     text2: response?.message || "Unable to submit report. Please try again.",
            // });
            return response;
        } catch (error: any) {
            // Toast.show({
            //     type: "error",
            //     text2: "Unable to submit report. Please try again.",
            // });
            return { statusCode: 500, message: String(error ?? "") };
        }
    };

/** Loads the users you have blocked into the store (auth.blockedUsers). */
export const getBlockedUsersAPI: any = () => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.blockedUsersAPI();
        if (response?.statusCode == 200) {
            const list = response?.data?.blockedUsers ?? response?.data?.users ?? response?.data;
            dispatch(setBlockedUsers(Array.isArray(list) ? list : []));
            return;
        }
    } catch (error: any) {
        console.log(error, "blocked users error");
    }
    // Loading failed: show an empty list rather than a spinner forever
    dispatch(setBlockedUsers([]));
};

/** Unblocks a user: removes them from auth.blockedUsers at once and puts them back if the server refuses. */
export const unblockUserAPI: any = (user: any) => async (dispatch: any) => {
    const userId = blockedUserIdOf(user);
    if (!userId) return false;
    dispatch(removeBlockedUser(userId));
    const unblocked = await dispatch(blockByIdAPIUser({ blockedId: userId }, { navigateToChats: false }));
    if (unblocked) {
        toastAlert.showToastError(`${user?.username || user?.name || "User"} has been unblocked.`);
    } else {
        dispatch(restoreBlockedUser(user));
        toastAlert.showToastError("Couldn't unblock this user. Please try again.");
    }
    return unblocked;
};

/** Blocks a user by their user id (no match needed). Resolves true on success. */
export const blockByIdAPIUser: any = (data: any, options: { navigateToChats?: boolean } = {}) => async (dispatch: any) => {
    const { navigateToChats = true } = options;
    try {
        const response: any = await appOperation.customer.blockByIdAPI(data);
        console.log(response, "responseresponseresponse");
        if (response?.statusCode == 200) {
            dispatch(getNewMatches())
            dispatch(getRecentMatches())
            if (navigateToChats) NavigationService.navigate(NAVIGATION_CHATS_SCREEN)
            return true;
        }
        return false;
    } catch (error: any) {
        console.log(error, "responseresponseresponse");
        return false;
    }
};


export const uploadImagesPhotoAPI: any = (data: any, params: any) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.uplaodPhotoAPI(data);
        console.log(response, "responseresponseresponseresponse")

        if (response?.statusCode == 200) {
            console.log(response, "responseresponseresponseresponse")
        }
        return response;
    } catch (error: any) {
        throw error;
    }
};

export const deletePhotoAPI: any = (data: { imageId: string }) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.deletePhotoAPI(data);
        console.log(response, "deletePhotoAPI response");
        return response;
    } catch (error: any) {
        throw error;
    }
};

