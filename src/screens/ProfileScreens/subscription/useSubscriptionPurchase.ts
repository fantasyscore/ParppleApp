import { useEffect, useRef, useState } from "react";
import { Alert, Platform } from "react-native";
import { useDispatch } from "react-redux";
import * as RNIap from "../../../utils/iapWrapper";
import { getPurchaseTransactionId, parsePriceFromProduct, priceFromSubscriptionOffer, PurchasePrice, trackSuccessfulPurchase } from "../../../services/analyticsService";
import { addRecoveredTransactionIds, getAlreadyRecoveredTransactionIds } from "../../../services/purchaseRecoveryService";
import { getProfile, subscriptionVerifyAPI } from "../../../actions/authActions";
import { PaymentStage } from "../../../components/Payment/PaymentStatusModal";
import { ALL_SUBSCRIPTION_SKUS, buildSubscriptionPlans, extractPrice, ONE_DAY_PASS_FALLBACK_PRICE, ONE_DAY_PASS_SKU, selectBaseOffer } from "./pricing";
import { dayPassErrorText, dayPassOffer, dayPassPriceOf, finishDayPass, isDayPassProduct, shouldFinishDayPass, verifyDayPassPurchase } from "./dayPass";

/**
 * The subscription purchase flow: loads the plans, starts the store purchase and verifies every
 * purchase update with the backend before acknowledging it.
 */
export function useSubscriptionPurchase() {
  const dispatch = useDispatch();
  const [plans, setPlans] = useState<any[]>([]);
  // 1 Day Pass: a one-time product, loaded apart from the subscriptions
  const [dayPassProduct, setDayPassProduct] = useState<any>(null);
  const [dayPassPrice, setDayPassPrice] = useState(ONE_DAY_PASS_FALLBACK_PRICE);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [verifyVisible, setVerifyVisible] = useState(false);
  const [verifyStage, setVerifyStage] = useState<PaymentStage>("verifying");
  const [verifyError, setVerifyError] = useState("");
  const [verifyResponse, setVerifyResponse] = useState<any>(null);
  const lastVerifiedKeyRef = useRef<string | null>(null);
  const isVerifyingRef = useRef(false);
  const purchaseInitiatedRef = useRef(false);
  /** Price of the offer the user is buying, per product: the purchase event reports exactly what was bought */
  const boughtPriceRef = useRef<Record<string, PurchasePrice | null>>({});
  /** The store's subscriptions as loaded, for a price when the purchase wasn't started on this screen */
  const storeProductsRef = useRef<Record<string, any>>({});

  useEffect(() => {
    let purchaseUpdateSubscription: any;
    let purchaseErrorSubscription: any;

    const initializeIAP = async () => {
      try {
        setLoading(true);
        await RNIap.initConnection();
        const rawProducts = await RNIap.getSubscriptions({ skus: ALL_SUBSCRIPTION_SKUS });
        const availableProducts = Array.isArray(rawProducts) ? rawProducts : [];
        availableProducts.forEach((prod: any) => {
          const id = prod?.productId || prod?.id;
          if (id) storeProductsRef.current[id] = prod;
        });
        if (availableProducts.length > 0) {
          setPlans(buildSubscriptionPlans(availableProducts));
        }

        // The pass: a prepaid subscription on Android (Play), a one-time product on iOS
        try {
          const passProducts =
            Platform.OS === "android"
              ? await RNIap.getSubscriptions({ skus: [ONE_DAY_PASS_SKU] })
              : await RNIap.getProducts({ skus: [ONE_DAY_PASS_SKU] });
          const pass = (Array.isArray(passProducts) ? passProducts : []).find(
            (prod: any) => (prod?.productId || prod?.id) === ONE_DAY_PASS_SKU
          );
          if (pass) {
            storeProductsRef.current[ONE_DAY_PASS_SKU] = pass;
            setDayPassProduct(pass);
            const price = extractPrice(pass);
            if (price && price !== "N/A") setDayPassPrice(price);
          } else {
            console.warn(`[Subscription] The store returned no one-time product "${ONE_DAY_PASS_SKU}"`);
          }
        } catch (passErr) {
          console.warn("[Subscription] Loading the 1 Day Pass failed:", passErr);
        }

      } catch (err) {
        console.warn("IAP Initialization Error:", err);
      } finally {
        setLoading(false);
      }
    };

    /**
     * A 1 Day Pass purchase: verified with subscription/verify. Never consumed / acknowledged on Android (the backend
     * consumes it); on iOS finished only once the backend is done with it.
     */
    const handleDayPassPurchase = async (purchase: any) => {
      // Pending (e.g. a cash payment not completed yet): sent once it becomes 'purchased'
      if (purchase?.purchaseState === "pending") {
        console.log("[Day Pass] Purchase pending, waiting for completion");
        return;
      }
      const key = getPurchaseTransactionId(purchase);
      if (isVerifyingRef.current) return;
      if (key && lastVerifiedKeyRef.current === key) return;
      isVerifyingRef.current = true;
      lastVerifiedKeyRef.current = key || null;

      const isInitiated = purchaseInitiatedRef.current;
      purchaseInitiatedRef.current = false;
      if (isInitiated) {
        setVerifyVisible(true);
        setVerifyStage("verifying");
        setVerifyError("");
        setVerifyResponse(null);
        setProcessing(ONE_DAY_PASS_SKU);
      }
      try {
        const result = await verifyDayPassPurchase(purchase);
        if (shouldFinishDayPass(result)) await finishDayPass(purchase);
        if (result.ok) {
          // Same purchase sent again is fine: "already verified" counts as success (analytics are deduped by order).
          // Reported as a one-time purchase (af_purchase, day_pass): it doesn't renew.
          await trackSuccessfulPurchase(purchase, "in-app", dayPassPriceOf(storeProductsRef.current[ONE_DAY_PASS_SKU]));
          if (key) await addRecoveredTransactionIds([key]);
          dispatch(getProfile(true));
          if (isInitiated) {
            setVerifyResponse(result.response);
            setVerifyStage("success");
          }
        } else {
          // Left unfinished (iOS) / unconsumed (Android) unless expired, so the app-start retry can send it again
          console.warn("[Day Pass] Verification failed:", result.kind, result.message);
          if (isInitiated) {
            setVerifyStage("error");
            setVerifyError(dayPassErrorText(result.kind, result.message));
          }
          // Lets the same purchase be tried again later in this session (e.g. once a pending payment completes)
          if (result.kind === "pending" || result.kind === "temporary" || result.kind === "notFound") {
            lastVerifiedKeyRef.current = null;
          }
        }
      } finally {
        setProcessing(null);
        isVerifyingRef.current = false;
      }
    };

    purchaseUpdateSubscription = RNIap.purchaseUpdatedListener(async (purchase: any) => {
      if (isDayPassProduct(purchase?.productId)) {
        await handleDayPassPurchase(purchase);
        return;
      }
      // The listener hears every purchase in the app: only subscriptions are handled here. A chat pack bought while
      // this screen was still mounted used to be verified, reported (af_subscribe, 0 USD) and acknowledged as a
      // subscription, which also left the pack unconsumed.
      if (!ALL_SUBSCRIPTION_SKUS.includes(purchase?.productId)) return;
      let isInitiated = false;
      try {
        // Pending (e.g. slow payment method): not paid yet. Don't verify or acknowledge, and keep
        // purchaseInitiatedRef so the later 'purchased' update still shows the verify modal.
        if (purchase?.purchaseState === "pending") {
          console.log("[Subscription] Purchase pending, waiting for completion");
          return;
        }
        const key = getPurchaseTransactionId(purchase);

        // Duplicate protection check
        const alreadyVerified = await getAlreadyRecoveredTransactionIds();
        if (key && alreadyVerified.has(key)) {
          console.log(`[Subscription] Transaction ${key} already verified. Skipping duplicate.`);
          try {
            await RNIap.finishTransaction({ purchase, isConsumable: false });
          } catch (e) {
            console.warn("[Subscription] Duplicate finishTransaction skipped/failed:", e);
          }
          return;
        }

        if (isVerifyingRef.current) return;
        if (key && lastVerifiedKeyRef.current === key) return;

        isVerifyingRef.current = true;
        lastVerifiedKeyRef.current = key || null;

        isInitiated = purchaseInitiatedRef.current;
        purchaseInitiatedRef.current = false;

        if (isInitiated) {
          setVerifyVisible(true);
          setVerifyStage("verifying");
          setVerifyError("");
          setVerifyResponse(null);
          setProcessing(purchase?.productId || "verifying");
        }

        // iOS verifies with the receipt; Android with the purchase token
        const iosReceipt = await RNIap.getIosReceipt(purchase);
        const payload = {
          productId: purchase.productId,
          purchaseToken: Platform.OS === "ios" ? iosReceipt : purchase.purchaseToken,
          platform: Platform.OS === "ios" ? "ios" : "android",
          transactionReceipt: Platform.OS === "ios" ? iosReceipt : purchase?.transactionReceipt,
        };
        const response: any = await dispatch(subscriptionVerifyAPI(payload));

        if (response?.statusCode !== 200) {
          throw new Error(response?.message || response?.data?.message || "Subscription verification failed");
        }

        // Track the purchase after verification, before persisting the recovery id
        // The offer the user bought (set when the purchase started); otherwise the product's own price
        const storeProduct = storeProductsRef.current[purchase.productId];
        const boughtPrice =
          boughtPriceRef.current[purchase.productId] ?? (storeProduct ? parsePriceFromProduct(storeProduct, "subs") : null);
        await trackSuccessfulPurchase(purchase, "subs", boughtPrice);

        if (key) {
          await addRecoveredTransactionIds([key]);
        }

        if (isInitiated) {
          setVerifyResponse(response);
          setVerifyStage("success");
        }
        try {
          await RNIap.finishTransaction({ purchase, isConsumable: false });
        } catch (finishErr) {
          console.warn("[Subscription] Client finishTransaction failed:", finishErr);
        }
        dispatch(getProfile(true));
      } catch (err) {
        console.error("[Subscription] Purchase handler error:", err);
        if (isInitiated) {
          setVerifyStage("error");
          setVerifyError((err as any)?.message || "Something went wrong while verifying your subscription.");
        }
      } finally {
        setProcessing(null);
        isVerifyingRef.current = false;
      }
    });

    purchaseErrorSubscription = RNIap.purchaseErrorListener((error: any) => {
      setProcessing(null);
      purchaseInitiatedRef.current = false;
      if (!error.message?.toLowerCase().includes("cancel")) {
        Alert.alert("Errors", error.message || "An error occurred during purchase.");
      }
    });

    initializeIAP();

    return () => {
      if (purchaseUpdateSubscription) purchaseUpdateSubscription.remove();
      if (purchaseErrorSubscription) purchaseErrorSubscription.remove();
      RNIap.endConnection();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Starts the store checkout for a plan from `plans`. */
  const startPurchase = async (plan: any) => {
    if (processing) return;
    if (plan?.isOneDayPass) {
      await startDayPassPurchase();
      return;
    }
    if (!plan?.rawSubscription) return;

    const productId = plan.id;
    if (!productId) return;

    try {
      setProcessing(productId);
      purchaseInitiatedRef.current = true;

      if (Platform.OS === "ios") {
        boughtPriceRef.current[productId] = parsePriceFromProduct(plan.rawSubscription, "subs");
        await RNIap.requestSubscription({ sku: productId, andDangerouslyFinishTransactionAutomaticallyIOS: false });
      } else {
        const offer = selectBaseOffer(plan.rawSubscription);
        if (!offer?.offerToken) {
          throw new Error("No subscription offer token found for this product");
        }
        // This offer's price is what the user pays: the purchase event reports it
        boughtPriceRef.current[productId] = priceFromSubscriptionOffer(offer);
        console.log("[Subscription] Purchasing", { productId, basePlanId: offer.basePlanId, offerId: offer.offerId, phases: offer.pricingPhases?.pricingPhaseList });
        await RNIap.requestSubscription({ subscriptionOffers: [{ sku: productId, offerToken: offer.offerToken }] });
      }
    } catch (err: any) {
      setProcessing(null);
      purchaseInitiatedRef.current = false;
      if (!err?.message?.toLowerCase?.().includes("cancel")) {
        console.log("[Subscription] Purchase error:", err);
      }
    }
  };

  /** Buys the 1 Day Pass: Android as a subscription with the prepaid plan's offer, iOS as a one-time purchase */
  const startDayPassPurchase = async () => {
    if (!dayPassProduct) {
      Alert.alert("Not available", "The 1 Day Pass isn't available right now. Please try again later.");
      return;
    }
    try {
      setProcessing(ONE_DAY_PASS_SKU);
      purchaseInitiatedRef.current = true;
      if (Platform.OS === "ios") {
        await RNIap.requestPurchase({ sku: ONE_DAY_PASS_SKU, andDangerouslyFinishTransactionAutomaticallyIOS: false });
      } else {
        const offer = dayPassOffer(dayPassProduct);
        if (!offer?.offerToken) throw new Error("No offer token found for the 1 Day Pass prepaid plan");
        await RNIap.requestSubscription({ subscriptionOffers: [{ sku: ONE_DAY_PASS_SKU, offerToken: offer.offerToken }] });
      }
    } catch (err: any) {
      setProcessing(null);
      purchaseInitiatedRef.current = false;
      if (!err?.message?.toLowerCase?.().includes("cancel")) {
        console.log("[Day Pass] Purchase error:", err);
      }
    }
  };

  return {
    plans,
    dayPassPrice,
    dayPassAvailable: !!dayPassProduct,
    loading,
    processing,
    startPurchase,
    verify: {
      visible: verifyVisible,
      stage: verifyStage,
      error: verifyError,
      transactionId: verifyResponse?.data?.transactionId as string | undefined,
      close: () => setVerifyVisible(false),
    },
  };
}
