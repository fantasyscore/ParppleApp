import analytics from '@react-native-firebase/analytics';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as RNIap from '../utils/iapWrapper';
import { logMetaEvent, logMetaPurchase, META_EVENTS } from '../utils/MetaEvents';
import { setAppsFlyerCustomerUserId, trackAppsFlyerPurchase, trackAppsFlyerRegistration } from './appsFlyerService';
import { ONE_DAY_PASS_SKU, purchaseTypeOf, selectBaseOffer } from '../screens/ProfileScreens/subscription/pricing';

const TRACKED_ANALYTICS_IDS_KEY = '@parpple_tracked_analytics_transaction_ids';
const PENDING_ANALYTICS_PURCHASES_KEY = '@parpple_pending_analytics_purchases';
const MAX_TRACKED_IDS = 200;
const MAX_PENDING_PURCHASES = 50;

/** In-memory guard against concurrent duplicate logging for the same transaction */
const inFlightTransactionIds = new Set<string>();

export type PurchaseAnalyticsType = 'in-app' | 'subs';

export interface PendingAnalyticsPurchase {
  transactionId: string;
  productId: string;
  type: PurchaseAnalyticsType;
  savedAt: number;
  /** Price the purchase screen already knew (kept so a retry sends the same value) */
  price?: number;
  currency?: string;
}

/** A price we can report: a real amount and a 3-letter currency code such as "INR" */
export interface PurchasePrice {
  price: number;
  currency: string;
}

export const isValidPurchasePrice = (value?: Partial<PurchasePrice> | null): value is PurchasePrice =>
  !!value &&
  typeof value.price === 'number' &&
  Number.isFinite(value.price) &&
  value.price > 0 &&
  /^[A-Z]{3}$/.test(String(value.currency ?? ''));

/** Price of a Play subscription offer (the one the user bought): its first pricing phase */
export const priceFromSubscriptionOffer = (offer: any): PurchasePrice | null => {
  const phase = offer?.pricingPhases?.pricingPhaseList?.[0];
  const micros = parseFloat(phase?.priceAmountMicros);
  if (!(micros > 0)) return null;
  const price = { price: micros / 1_000_000, currency: String(phase?.priceCurrencyCode ?? '').toUpperCase() };
  return isValidPurchasePrice(price) ? price : null;
};

/**
 * Returns a stable transaction identifier for deduplication and GA4 transaction_id.
 * Never falls back to productId — that would collapse distinct purchases.
 */
export const getPurchaseTransactionId = (purchase: any): string => {
  const id =
    purchase?.transactionId ||
    purchase?.orderId ||
    purchase?.transactionIdentifier ||
    purchase?.purchaseToken ||
    '';
  return id ? String(id) : '';
};

/**
 * Checks if a transaction has already been logged to Firebase Analytics.
 */
export const hasBeenTracked = async (transactionId: string): Promise<boolean> => {
  if (!transactionId) return false;
  try {
    const raw = await AsyncStorage.getItem(TRACKED_ANALYTICS_IDS_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw);
    return Array.isArray(list) && list.includes(transactionId);
  } catch {
    return false;
  }
};

/**
 * Marks a transaction as successfully tracked in persistent storage.
 */
export const markAsTracked = async (transactionId: string): Promise<void> => {
  if (!transactionId) return;
  try {
    const raw = await AsyncStorage.getItem(TRACKED_ANALYTICS_IDS_KEY);
    let list: string[] = [];
    if (raw) {
      list = JSON.parse(raw);
      if (!Array.isArray(list)) list = [];
    }
    if (!list.includes(transactionId)) {
      list.push(transactionId);
      if (list.length > MAX_TRACKED_IDS) {
        list = list.slice(-MAX_TRACKED_IDS);
      }
      await AsyncStorage.setItem(TRACKED_ANALYTICS_IDS_KEY, JSON.stringify(list));
    }
  } catch (error) {
    console.warn('[AnalyticsService] Failed to mark transaction as tracked:', error);
  }
};

async function savePendingAnalyticsPurchase(entry: PendingAnalyticsPurchase): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_ANALYTICS_PURCHASES_KEY);
    let list: PendingAnalyticsPurchase[] = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) list = [];
    const exists = list.some((p) => p.transactionId === entry.transactionId);
    if (!exists) {
      list.push(entry);
      if (list.length > MAX_PENDING_PURCHASES) {
        list = list.slice(-MAX_PENDING_PURCHASES);
      }
      await AsyncStorage.setItem(PENDING_ANALYTICS_PURCHASES_KEY, JSON.stringify(list));
    }
  } catch (error) {
    console.warn('[AnalyticsService] Failed to persist pending analytics purchase:', error);
  }
}

async function removePendingAnalyticsPurchase(transactionId: string): Promise<void> {
  if (!transactionId) return;
  try {
    const raw = await AsyncStorage.getItem(PENDING_ANALYTICS_PURCHASES_KEY);
    if (!raw) return;
    const list: PendingAnalyticsPurchase[] = JSON.parse(raw);
    if (!Array.isArray(list)) return;
    const next = list.filter((p) => p.transactionId !== transactionId);
    await AsyncStorage.setItem(PENDING_ANALYTICS_PURCHASES_KEY, JSON.stringify(next));
  } catch {
    // non-fatal
  }
}

/**
 * Price and currency of a store product (Play ProductDetails / App Store product). price 0 / currency '' when the
 * product doesn't say: callers must check isValidPurchasePrice and never report a made-up 0 USD.
 */
export function parsePriceFromProduct(product: any, type: PurchaseAnalyticsType): PurchasePrice {
  let price = 0;
  let currency = '';

  if (Platform.OS === 'ios') {
    const rawPrice = product?.price ?? product?.localizedPrice ?? product?.displayPrice;
    if (typeof rawPrice === 'number') {
      price = rawPrice;
    } else if (typeof rawPrice === 'string') {
      price = parseFloat(rawPrice.replace(/[^0-9.]/g, '')) || 0;
    }
    currency = product?.currency || product?.currencyCode || '';
  } else {
    const androidProduct = product as any;
    if (type === 'subs') {
      // Fallback only (the purchase screen passes the offer that was bought): the plain base plan, not offer [0],
      // which may be another billing period or a trial
      const offer = selectBaseOffer({
        ...androidProduct,
        subscriptionOfferDetails:
          androidProduct.subscriptionOfferDetailsAndroid || androidProduct.subscriptionOfferDetails,
      });
      const offerPrice = priceFromSubscriptionOffer(offer);
      if (offerPrice) {
        price = offerPrice.price;
        currency = offerPrice.currency;
      }
    } else {
      // react-native-iap 15 returns a list in oneTimePurchaseOfferDetailsAndroid; older versions an object in
      // oneTimePurchaseOfferDetails. Reading only the old field gave every chat pack a price of 0 USD.
      const offers = androidProduct.oneTimePurchaseOfferDetailsAndroid;
      const offer = (Array.isArray(offers) ? offers[0] : offers) || androidProduct.oneTimePurchaseOfferDetails;
      const micros = parseFloat(offer?.priceAmountMicros);
      if (micros > 0) {
        price = micros / 1_000_000;
        currency = offer?.priceCurrencyCode || androidProduct.currency || '';
      } else if (typeof androidProduct.price === 'number' && androidProduct.price > 0) {
        price = androidProduct.price;
        currency = androidProduct.currency || '';
      }
    }
  }

  return { price, currency: String(currency).toUpperCase() };
}

/**
 * Initialize Firebase Analytics (call once on app startup).
 */
export const initializeAnalytics = async (): Promise<void> => {
  try {
    await analytics().setAnalyticsCollectionEnabled(true);
    console.log('[AnalyticsService] Analytics collection enabled');
  } catch (error) {
    console.warn('[AnalyticsService] Failed to initialize analytics:', error);
  }
};

/**
 * Log a screen view (GA4 recommended screen_view event).
 */
export const logScreenView = async (screenName: string, screenClass?: string): Promise<void> => {
  if (!screenName) return;
  try {
    await analytics().logScreenView({
      screen_name: screenName,
      screen_class: screenClass || screenName,
    });
  } catch (error) {
    console.warn('[AnalyticsService] logScreenView failed:', error);
  }
};

/**
 * Log a login event (GA4 recommended login event).
 */
export const logLogin = async (method: string): Promise<void> => {
  try {
    await analytics().logLogin({ method });
  } catch (error) {
    console.warn('[AnalyticsService] logLogin failed:', error);
  }
};

/**
 * Log a sign-up event (GA4 recommended sign_up event).
 */
export const logSignUp = async (method: string): Promise<void> => {
  trackAppsFlyerRegistration(method);
  try {
    await analytics().logSignUp({ method });
    await logMetaEvent(META_EVENTS.CompletedRegistration, undefined, { registration_method: method });
  } catch (error) {
    console.warn('[AnalyticsService] logSignUp failed:', error);
  }
};

/**
 * Log one of our own events (onboarding steps, feature use, purchase clicks). Never throws.
 */
export const logCustomEvent = (name: string, params?: Record<string, string | number | boolean>): void => {
  analytics()
    .logEvent(name, params)
    .catch((error: any) => console.warn(`[AnalyticsService] logEvent ${name} failed:`, error));
};

/**
 * Associate analytics events with the authenticated user.
 */
export const setAnalyticsUserId = async (userId: string | null | undefined): Promise<void> => {
  try {
    // Awaited so an event logged right after (e.g. the registration) already carries the user id
    await setAppsFlyerCustomerUserId(userId);
    await analytics().setUserId(userId ? String(userId) : null);
  } catch (error) {
    console.warn('[AnalyticsService] setUserId failed:', error);
  }
};

/**
 * Set a user property on the analytics user.
 */
export const setAnalyticsUserProperty = async (name: string, value: string | null): Promise<void> => {
  try {
    await analytics().setUserProperty(name, value);
  } catch (error) {
    console.warn('[AnalyticsService] setUserProperty failed:', error);
  }
};

/**
 * Re-process purchases that were verified but whose analytics event was not yet sent
 * (e.g. app killed mid-flight). Called on app startup.
 */
export const flushPendingPurchaseAnalytics = async (): Promise<void> => {
  try {
    const raw = await AsyncStorage.getItem(PENDING_ANALYTICS_PURCHASES_KEY);
    if (!raw) return;
    const list: PendingAnalyticsPurchase[] = JSON.parse(raw);
    if (!Array.isArray(list) || list.length === 0) return;

    for (const pending of list) {
      if (!pending?.transactionId || !pending?.productId) continue;
      const alreadyTracked = await hasBeenTracked(pending.transactionId);
      if (alreadyTracked) {
        await removePendingAnalyticsPurchase(pending.transactionId);
        continue;
      }

      await trackSuccessfulPurchase(
        {
          productId: pending.productId,
          transactionId: pending.transactionId,
          orderId: pending.transactionId,
        },
        pending.type,
        isValidPurchasePrice({ price: pending.price, currency: pending.currency })
          ? { price: pending.price as number, currency: pending.currency as string }
          : null
      );
    }
  } catch (error) {
    console.warn('[AnalyticsService] flushPendingPurchaseAnalytics failed:', error);
  }
};

/**
 * Tracks a verified successful purchase: Firebase `purchase_verified` (not `purchase`, see below), Meta and AppsFlyer.
 * Must only be called AFTER backend verification succeeds.
 *
 * @param purchase - The native purchase object from react-native-iap
 * @param type - Product type: 'in-app' (one-time purchase) or 'subs' (subscription)
 */
export const trackSuccessfulPurchase = async (
  purchase: any,
  type: PurchaseAnalyticsType,
  /** Price from the ProductDetails the purchase screen loaded (and, for a subscription, the offer bought) */
  knownPrice?: PurchasePrice | null
): Promise<void> => {
  const productId = purchase?.productId || purchase?.productIdentifier || purchase?.id || '';
  const transactionId = getPurchaseTransactionId(purchase);

  if (!productId || !transactionId) {
    console.warn('[AnalyticsService] Missing productId or transactionId, cannot track purchase.');
    return;
  }

  if (inFlightTransactionIds.has(transactionId)) {
    console.log(`[AnalyticsService] Purchase tracking already in-flight for: ${transactionId}`);
    return;
  }

  const alreadyTracked = await hasBeenTracked(transactionId);
  if (alreadyTracked) {
    console.log(`[AnalyticsService] Purchase already tracked for transaction: ${transactionId}`);
    await removePendingAnalyticsPurchase(transactionId);
    return;
  }

  inFlightTransactionIds.add(transactionId);
  const passedPrice = isValidPurchasePrice(knownPrice) ? knownPrice : null;
  await savePendingAnalyticsPurchase({
    transactionId,
    productId,
    type,
    savedAt: Date.now(),
    ...(passedPrice ? { price: passedPrice.price, currency: passedPrice.currency } : {}),
  });

  try {
    let resolvedPrice: PurchasePrice | null = passedPrice;
    let itemName = productId;

    // No price from the screen: read the store's ProductDetails (as the right kind of product)
    if (!resolvedPrice) {
      try {
        // The retry of a pending purchase runs at app start, before anything has opened the store connection
        try {
          await RNIap.initConnection();
        } catch {
          // Already connected, or the fetch below reports the problem
        }
        // The 1 Day Pass is sold as a prepaid subscription on Android: it has to be read as one
        const fetchType: PurchaseAnalyticsType =
          productId === ONE_DAY_PASS_SKU && Platform.OS === 'android' ? 'subs' : type;
        const storeProducts = await RNIap.fetchProducts({
          skus: [productId],
          type: fetchType,
        });
        const product = storeProducts?.find?.((p: any) => (p?.id || p?.productId) === productId) ?? storeProducts?.[0];
        if (product) {
          itemName = product.title || product.displayName || productId;
          const parsed = parsePriceFromProduct(product, fetchType);
          if (isValidPurchasePrice(parsed)) resolvedPrice = parsed;
        }
      } catch (fetchErr) {
        console.warn(`[AnalyticsService] Failed to fetch product details for ${productId}:`, fetchErr);
      }
    }

    // Still no real price: send nothing rather than 0 USD. The purchase stays pending and is retried on the next
    // app start (flushPendingPurchaseAnalytics), when the store can be read again.
    if (!resolvedPrice) {
      console.warn(`[AnalyticsService] No price for ${productId}; purchase event kept for a retry`);
      return;
    }
    const { price, currency } = resolvedPrice;

    // Firebase: no `purchase` event. Firebase already logs every Play / App Store purchase itself (`in_app_purchase`,
    // with the product ID), and GA4 adds both events to revenue, so each purchase was counted twice. This event only
    // says the backend verified it, with its kind; it has no `value` param, so it never counts as revenue.
    logCustomEvent('purchase_verified', {
      purchase_type: purchaseTypeOf(productId, type),
      product_id: productId,
      transaction_id: transactionId,
      amount: price,
      currency,
    });

    // Meta's standard purchase event with fb_currency (logPurchase), not a custom 'Purchase' event
    await logMetaPurchase(price, currency, {
      content_id: productId,
      content_type: purchaseTypeOf(productId, type),
    });

    if (type === 'subs') {
      await logMetaEvent(META_EVENTS.Subscribe, price, {
        content_id: productId,
        currency,
      });
    }

    trackAppsFlyerPurchase({ productId, orderId: transactionId, revenue: price, currency, type, description: itemName });

    console.log('[AnalyticsService] Logged purchase event:', {
      transaction_id: transactionId,
      product_id: productId,
      value: price,
      currency,
    });

    await markAsTracked(transactionId);
    await removePendingAnalyticsPurchase(transactionId);
  } catch (err) {
    console.error('[AnalyticsService] Error logging purchase to Firebase:', err);
  } finally {
    inFlightTransactionIds.delete(transactionId);
  }
};
