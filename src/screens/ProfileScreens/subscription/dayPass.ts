import { Platform } from "react-native";
import * as RNIap from "../../../utils/iapWrapper";
import { appOperation } from "../../../appOperation";
import { ONE_DAY_PASS_SKU } from "./pricing";
import { parsePriceFromProduct, priceFromSubscriptionOffer, PurchasePrice } from "../../../services/analyticsService";

/**
 * 1 Day Pass (₹99, 24 hours, no renewal):
 * - Android: a Play SUBSCRIPTION with a PREPAID base plan (it doesn't renew), loaded and bought as a subscription
 *   with that plan's offer token. The backend must read it as a subscription (purchases.subscriptionsv2).
 * - iOS: a non-renewing product, bought as a one-time purchase.
 * - Verified with POST subscription/verify (same endpoint as the subscriptions); the result rules (success, already
 *   verified, errors) follow the backend's "1 Day Pass: App Integration" document.
 * - Finished only after the backend is done with it: iOS finishes the transaction; Android acknowledges the purchase
 *   (a prepaid plan that isn't acknowledged within 3 days is refunded by Google).
 */

/** How the store sells the pass: a prepaid subscription on Android, a one-time product on iOS */
export const DAY_PASS_STORE_TYPE: "subs" | "in-app" = Platform.OS === "android" ? "subs" : "in-app";

/** Android: the prepaid plan's offer (the product has only this one); null on iOS */
export const dayPassOffer = (product: any) => {
  const offers: any[] = product?.subscriptionOfferDetails ?? product?.subscriptionOfferDetailsAndroid ?? [];
  return offers[0] ?? null;
};

/** The pass's real price and currency from the store product (prepaid plan's price on Android) */
export const dayPassPriceOf = (product: any): PurchasePrice | null => {
  if (!product) return null;
  if (Platform.OS === "android") return priceFromSubscriptionOffer(dayPassOffer(product));
  return parsePriceFromProduct(product, "in-app");
};

export const isDayPassProduct = (productId?: string | null) => productId === ONE_DAY_PASS_SKU;

/** What a failed verify means, from the message the backend sends (document, section 3 "Errors") */
export type DayPassErrorKind = "pending" | "refunded" | "expired" | "consumed" | "notFound" | "temporary";

export const classifyDayPassError = (message?: string | null): DayPassErrorKind => {
  const text = String(message ?? "").toLowerCase();
  if (text.includes("invalid purchase state")) return "pending";
  if (text.includes("refunded or revoked")) return "refunded";
  if (text.includes("already expired")) return "expired";
  if (text.includes("already consumed")) return "consumed";
  if (text.includes("pass transaction not found")) return "notFound";
  return "temporary";
};

/** Text shown to the user for each failure */
export const dayPassErrorText = (kind: DayPassErrorKind, message?: string) => {
  switch (kind) {
    case "pending":
      return "Your payment is still being processed. The pass will start as soon as it's complete.";
    case "refunded":
      return "This purchase was refunded, so the pass can't be activated.";
    case "expired":
      return "This pass has already expired (it lasts 24 hours from purchase).";
    case "consumed":
      return "We couldn't activate this pass. Please contact support with your order details.";
    case "notFound":
      return "We couldn't find this purchase yet. Please try again in a moment.";
    default:
      return message || "We couldn't verify your pass right now. We'll try again automatically.";
  }
};

/**
 * Body for subscription/verify. Android: the purchase token. iOS: the StoreKit 2 signed transaction (JWS), which needs
 * nothing else; without one, the app receipt plus this purchase's transactionId (the receipt lists every pass bought).
 */
export const buildDayPassVerifyBody = async (purchase: any) => {
  if (Platform.OS !== "ios") {
    return {
      productId: ONE_DAY_PASS_SKU,
      platform: "android",
      purchaseToken: purchase?.purchaseToken ?? purchase?.purchaseTokenAndroid,
    };
  }
  const jws = purchase?.purchaseToken;
  if (jws) {
    return { productId: ONE_DAY_PASS_SKU, platform: "ios", purchaseToken: jws };
  }
  return {
    productId: ONE_DAY_PASS_SKU,
    platform: "ios",
    purchaseToken: await RNIap.getIosReceipt(purchase),
    transactionId: purchase?.transactionId ?? purchase?.id,
  };
};

export type DayPassVerifyResult =
  | { ok: true; alreadyVerified: boolean; response: any }
  | { ok: false; kind: DayPassErrorKind; message: string };

const sendVerify = async (purchase: any): Promise<DayPassVerifyResult> => {
  try {
    const response: any = await appOperation.customer.subscriptionverifyAPI(await buildDayPassVerifyBody(purchase));
    const succeeded = response?.statusCode == 200 && response?.success !== false && response?.data?.success !== false;
    if (succeeded) {
      return { ok: true, alreadyVerified: !!response?.data?.alreadyVerified, response };
    }
    const message = response?.message || response?.data?.message || "";
    return { ok: false, kind: classifyDayPassError(message), message };
  } catch (error: any) {
    const message = error?.message || "";
    return { ok: false, kind: classifyDayPassError(message), message };
  }
};

/**
 * Verifies a pass purchase with the backend. On iOS a "Pass transaction not found" gets one more try after refreshing
 * the app receipt (only the receipt flow can miss a new purchase).
 */
export const verifyDayPassPurchase = async (purchase: any): Promise<DayPassVerifyResult> => {
  const first = await sendVerify(purchase);
  if (first.ok || first.kind !== "notFound" || Platform.OS !== "ios") return first;
  try {
    await RNIap.requestReceiptRefreshIOS();
  } catch {
    // The retry below reports what happens
  }
  return sendVerify(purchase);
};

/**
 * Once the backend is done with the purchase (success, already verified, or already expired): iOS finishes the
 * transaction, Android acknowledges the prepaid subscription (not consumed: it isn't a consumable).
 */
export const finishDayPass = async (purchase: any) => {
  try {
    await RNIap.finishTransaction({ purchase, isConsumable: false });
  } catch (error) {
    // Already acknowledged / finished (e.g. by the backend, or on an earlier launch)
    console.warn("[Day Pass] finishTransaction failed:", error);
  }
};

/** Whether the backend is done with this purchase and it can be finished / acknowledged */
export const shouldFinishDayPass = (result: DayPassVerifyResult) => result.ok || result.kind === "expired";

// Showing the pass (active / expired / time left) lives in utils/profile, next to the other plan checks
export { dayPassTimeLeft, isDayPassActive, isDayPassExpired } from "../../../utils/profile";
