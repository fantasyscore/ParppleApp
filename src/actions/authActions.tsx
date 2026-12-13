import { InteractionManager } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { appOperation } from "../appOperation";
import { USER_TOKEN_KEY } from "../helper/Constants";
import NavigationService from "../navigation/NavigationService";
import { NAVIGATION_BOTTOMTAB_SCREEN, NAVIGATION_CHATS_SCREEN, NAVIGATION_GANDER_SCREEN, NAVIGATION_OTP_SCREEN, NAVIGATION_PROCCED_SCREEN, NAVIGATION_TAKING_SCREEN, NAVIGATION_USER_EDIT_PROFILE_SCREEN, NAVIGATION_WELCOME_SCREEN } from "../navigation/routes";
import { toastAlert } from "./UploadImageActions";
import Toast from "react-native-toast-message";
import { chatHistoryDetails, matchChatDetails, setAttributes, setDiscoverData, setGetProfile, setLikeByOther, setLikeYou, setListProfiles, removeUserFromProfileLists, setFilterFeed, setBlockedUsers, removeBlockedUser, restoreBlockedUser, blockedUserIdOf, setNewMatches, setOtherUserProfile, setRecentMatches, removeMatch, setTurnOnData, setViewByOhter, setViewYou } from "../slices/loginServices/authSlice";
import { logCustomEvent, logLogin, logSignUp, setAnalyticsUserId } from "../services/analyticsService";
import { rememberAppsFlyerLoginMethod, setAppsFlyerUserData, trackAppsFlyerFirstChat } from "../services/appsFlyerService";
import store from "../store/store";
import { isModerationLockError, reportModeration } from "../moderation/moderationState";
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
 * Login answer for an existing user who is blocked: the token is still issued (so they can ask for a review), but
 * the app opens on the Account blocked screen instead of the feed. Missing accountStatus = not blocked.
 */
const lockIfBlocked = (response: any) => {
    const accountStatus = response?.data?.accountStatus;
    if (!accountStatus?.isBlocked) return false;
    reportModeration({ kind: "blocked", status: accountStatus });
    return true;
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
 * Loads the chats list (`append`: its next page). Resolves how many items the server sent (fewer than the limit:
 * nothing more to load), or null when the request failed.
 */
export const getNewMatches: any = (options: { append?: boolean } = {}) => async (dispatch: any, getState: any) => {
    const append = !!options.append;
    try {
        const current: any[] = getState?.()?.auth?.newMatches ?? [];
        const body = matchesPageBody(current.length, append);
        const response: any = await appOperation.customer.newMatchesAPI(body);

        if (response?.statusCode == 200) {
            const page: any[] = Array.isArray(response?.data) ? response.data : [];
            const latest: any[] = getState?.()?.auth?.newMatches ?? [];
            dispatch(setNewMatches(append ? appendMatches(latest, page) : page));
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
            dispatch(setRecentMatches(append ? appendMatches(latest, page) : page));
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
// Last fetched first page per match, so reopening a chat paints instantly (like WhatsApp) while the
// fresh page loads in the background.
const chatHistoryCache = new Map<string, any[]>();
export const clearChatHistoryCache = () => chatHistoryCache.clear();

/**
 * Loads the first page of history of the top chats in the background (one at a time, only those not cached yet), so
 * opening one of them shows its messages at once instead of an empty chat that fills a moment later.
 */
const prefetchingMatchIds = new Set<string>();
export const prefetchChatHistories = async (chats: any[], limit = 6) => {
    const targets = (chats ?? [])
        .filter((chat: any) => chat?.matchId && chat?.userId && chat?.lastMessage && !chatHistoryCache.has(String(chat.matchId)))
        .slice(0, limit);
    for (const chat of targets) {
        const matchId = String(chat.matchId);
        if (prefetchingMatchIds.has(matchId) || chatHistoryCache.has(matchId)) continue;
        prefetchingMatchIds.add(matchId);
        try {
            const response: any = await appOperation.customer.chatHistortAPI(
                { otherUserId: chat.userId, matchId: chat.matchId },
                { page: 1, limit: CHAT_HISTORY_PAGE_SIZE }
            );
            // Opened meanwhile: the chat's own request filled the cache with the same (or fresher) data
            if (response?.statusCode == 200 && Array.isArray(response.data) && !chatHistoryCache.has(matchId)) {
                chatHistoryCache.set(matchId, response.data);
            }
        } catch {
            // Only a head start: the chat loads its history itself when opened
        } finally {
            prefetchingMatchIds.delete(matchId);
        }
    }
};
/** Replaces the cached history of a chat (the chat screen saves what it shows when it is left). */
export const setChatHistoryCache = (matchId: string, items: any[]) => {
    chatHistoryCache.set(String(matchId), items);
};
/** A deleted message must not come back from the cached history the next time the chat opens. */
export const removeMessageFromChatHistoryCache = (matchId: string, messageId: string) => {
    const cached = chatHistoryCache.get(String(matchId));
    if (!cached) return;
    chatHistoryCache.set(
        String(matchId),
        cached.filter((message: any) => String(message?._id ?? message?.messageId ?? message?.id) !== String(messageId))
    );
};

/** Messages per chat-history request (first load and each older page; the server allows up to 100) */
export const CHAT_HISTORY_PAGE_SIZE = 50;
export const chatHistoryAPI: any = (data: any, params: any, shouldNavigate: boolean = true) => async (dispatch: any) => {
    try {
        const response: any = await appOperation.customer.chatHistortAPI(data, params);

        if (response?.statusCode == 200) {
            if (data?.matchId && params?.page === 1 && Array.isArray(response.data)) {
                chatHistoryCache.set(String(data.matchId), response.data);
            }
            dispatch(chatHistoryDetails(response.data))
            if (shouldNavigate) {
                NavigationService.navigate(NAVIGATION_TAKING_SCREEN)
            }
        }
    } catch (error: any) {
    }
};
/**
 * Opens the chat for a match: resets the chat state, navigates to the chat screen and loads the first page of history.
 * Shared by every screen that lists matches so the flow stays identical.
 */
export const openMatchChat: any = (item: any) => (dispatch: any) => {
    const forEmptyChat = item?.lastMessage === null;
    const cached = chatHistoryCache.get(String(item.matchId));
    dispatch(chatHistoryDetails(cached ?? []));
    dispatch(matchChatDetails(item));
    // historyCached: the chat can show its messages right away; otherwise it shows a loader until the history arrives
    NavigationService.navigate(NAVIGATION_TAKING_SCREEN, { forEmptyChat, historyCached: forEmptyChat || cached !== undefined });
    dispatch(chatHistoryAPI({ otherUserId: item.userId, matchId: item.matchId }, { page: 1, limit: CHAT_HISTORY_PAGE_SIZE }, false));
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

