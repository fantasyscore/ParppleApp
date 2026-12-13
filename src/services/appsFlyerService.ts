import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { config } from '../config/config';
import { ONE_DAY_PASS_SKU } from '../screens/ProfileScreens/subscription/pricing';

/**
 * AppsFlyer attribution (Android only for now: the iOS app has no App Store ID yet, and the native module is not
 * linked on iOS, see react-native.config.js). Every function is fire-and-forget and never throws, so tracking can't
 * break a login, a purchase or a chat.
 */
const IS_ENABLED = Platform.OS === 'android';

// Required lazily: the package's entry point looks up its native module as soon as it is evaluated
const getSdk = (): typeof import('react-native-appsflyer').default | null =>
  IS_ENABLED ? require('react-native-appsflyer').default : null;

let started: Promise<boolean> | null = null;

/** Initialises and starts the SDK once per process. Resolves false when it could not start. */
export const initAppsFlyer = (): Promise<boolean> => {
  if (started) return started;
  started = new Promise<boolean>((resolve) => {
    const sdk = getSdk();
    if (!sdk || !config.APPSFLYER_DEV_KEY) return resolve(false);
    try {
      sdk.init({ devKey: config.APPSFLYER_DEV_KEY }).catch((error) => {
        console.warn('[AppsFlyer] init failed:', error);
        resolve(false);
      });
      if (__DEV__) sdk.enableDebug({ enabled: true }).catch(() => {});
      // Native never starts on its own: start() belongs inside the session-ready callback
      sdk.registerSessionReadyListener(() => {
        sdk.start().then(
          () => resolve(true),
          (error) => {
            console.warn('[AppsFlyer] start failed:', error);
            resolve(false);
          }
        );
      });
    } catch (error) {
      console.warn('[AppsFlyer] setup failed:', error);
      resolve(false);
    }
  });
  return started;
};

/** Links AppsFlyer's data to our user id (the same id the backend and Firebase use). */
export const setAppsFlyerCustomerUserId = async (userId: string | null | undefined) => {
  const sdk = getSdk();
  if (!sdk || !userId) return;
  try {
    // Callers await this before logging events; never let a stuck native call hold up login or sign-up
    await Promise.race([
      sdk.setCustomerUserId({ customerId: String(userId) }),
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]);
  } catch (error) {
    console.warn('[AppsFlyer] setCustomerUserId failed:', error);
  }
};

const clean = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * User identifiers for ad-network matching (Snapchat "customer parameters": email, phone, first name, surname).
 * The SDK hashes them (SHA-256) before they leave the device; they are attached to every event logged afterwards.
 * Empty values are skipped, so a later call with partial data doesn't wipe what was set before.
 */
export const setAppsFlyerUserData = async (user: {
  email?: string | null;
  phoneNumber?: string | null;
  countryCode?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}) => {
  const sdk = getSdk();
  if (!sdk) return;
  const email = clean(user.email).toLowerCase();
  const firstName = clean(user.firstName).toLowerCase();
  const lastName = clean(user.lastName).toLowerCase();
  // Digits only; the country code without "+" (e.g. "91")
  const phoneNumber = clean(user.phoneNumber).replace(/\D/g, '');
  const countryCode = clean(user.countryCode).replace(/\D/g, '');
  const calls: Promise<unknown>[] = [];
  if (email) calls.push(sdk.setUserEmail({ email }));
  if (phoneNumber && countryCode) calls.push(sdk.setUserPhone({ countryCode, phoneNumber }));
  if (firstName) calls.push(sdk.setUserFirstName({ firstName }));
  if (lastName) calls.push(sdk.setUserLastName({ lastName }));
  const results = await Promise.allSettled(calls);
  results.forEach((result) => {
    if (result.status === 'rejected') console.warn('[AppsFlyer] setting user data failed:', result.reason);
  });
};

/** Logout: forget the previous user's identifiers so the next account's events aren't matched to them. */
export const clearAppsFlyerUserData = async () => {
  const sdk = getSdk();
  if (!sdk) return;
  try {
    await sdk.clearUserPii();
  } catch (error) {
    console.warn('[AppsFlyer] clearUserPii failed:', error);
  }
};

const logAppsFlyerEvent = async (eventName: string, eventValues?: Record<string, unknown>) => {
  const sdk = getSdk();
  if (!sdk) return;
  try {
    // Events wait for the session start, so the first ones of a launch aren't lost
    if (!(await initAppsFlyer())) return;
    await sdk.logEvent({ eventName, eventValues: eventValues ?? {} });
  } catch (error) {
    console.warn(`[AppsFlyer] logEvent ${eventName} failed:`, error);
  }
};

// How the user signed in during this launch ("google" / "apple" / "phone"), reported with the registration
let loginMethod: string | null = null;
export const rememberAppsFlyerLoginMethod = (method: string) => {
  loginMethod = method;
};

/** Profile finished: the user is registered. `fallback` is used when the sign-in happened in an earlier launch. */
export const trackAppsFlyerRegistration = (fallback: string) =>
  logAppsFlyerEvent('af_complete_registration', { af_registration_method: loginMethod ?? fallback, af_success: true });

/**
 * A purchase the backend has verified. Subscriptions are logged as af_subscribe, chat packs as af_purchase;
 * both carry the revenue so AppsFlyer can report it per campaign.
 */
export const trackAppsFlyerPurchase = (params: {
  productId: string;
  orderId: string;
  revenue: number;
  currency: string;
  type: 'in-app' | 'subs';
  /** Store title of the product, e.g. "Gold Weekly" */
  description?: string;
}) => {
  const { productId, orderId, revenue, currency, type, description } = params;
  // One purchase = one pack or one plan: af_quantity is always 1. How many chats a pack gives ("10_chats") goes in
  // chat_count instead (it was sent as the quantity for some packs only).
  const isChatPack = /^\d+_chats?$/.test(productId);
  const chatCount = isChatPack ? parseInt(productId, 10) || undefined : undefined;
  // One-time products: chat packs, or the 1 Day Pass (24 hours of the paid perks)
  const contentType = type === 'subs' ? 'subscription' : productId === ONE_DAY_PASS_SKU ? 'day_pass' : 'chat_pack';
  return logAppsFlyerEvent(type === 'subs' ? 'af_subscribe' : 'af_purchase', {
    af_revenue: revenue,
    af_price: revenue,
    af_currency: currency,
    af_content_id: productId,
    af_content_type: contentType,
    af_description: description || productId,
    af_quantity: 1,
    ...(chatCount ? { chat_count: chatCount } : {}),
    af_order_id: orderId,
    // Only verified purchases reach this point, paid through Google Play
    af_success: true,
    af_payment_info_available: true,
  });
};

// Custom milestones, logged once per user on this device
const MILESTONE_KEY_PREFIX = '@appsflyer_milestone_';

const trackMilestoneOnce = async (eventName: string, userId: string | null | undefined) => {
  if (!IS_ENABLED || !userId) return;
  const key = `${MILESTONE_KEY_PREFIX}${eventName}_${userId}`;
  try {
    if (await AsyncStorage.getItem(key)) return;
    await AsyncStorage.setItem(key, '1');
  } catch {
    return;
  }
  await logAppsFlyerEvent(eventName);
};

/** The user's first match */
export const trackAppsFlyerFirstMatch = (userId: string | null | undefined) => trackMilestoneOnce('first_match', userId);

/** The first message (or paid chat) the user sends */
export const trackAppsFlyerFirstChat = (userId: string | null | undefined) => trackMilestoneOnce('first_chat', userId);
