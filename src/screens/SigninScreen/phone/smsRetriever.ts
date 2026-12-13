import { Platform } from "react-native";

/**
 * Android reads the login code from the SMS by itself (Google's SMS Retriever, no SMS permission needed). It only
 * hands over an SMS that ends with this app's 11-character hash, so the backend's OTP text must end with it, e.g.:
 *
 *   123456 is your Parpple verification code. It expires in 5 minutes.
 *   Q3pSTiZWNhp
 *
 * The hash comes from the package name and the Play app-signing key, so it is the same for every Play Store build
 * (internal testing / production). Debug builds and APKs signed with another key have a different hash and won't
 * autofill (typing the code still works).
 */
export const APP_SMS_HASH = "Q3pSTiZWNhp";

/** Loaded only on Android, and never allowed to throw: without it the code is simply typed in */
const loadOtpVerify = (): any | null => {
  if (Platform.OS !== "android") return null;
  try {
    return require("react-native-otp-verify");
  } catch (error) {
    if (__DEV__) console.log("[SMS Retriever] react-native-otp-verify not available:", error);
    return null;
  }
};

/** The 6-digit code in an SMS, or null */
export const otpFromSms = (message: unknown): string | null => {
  if (typeof message !== "string") return null;
  const match = /(?:^|\D)(\d{6})(?!\d)/.exec(message);
  return match ? match[1] : null;
};

/**
 * Starts waiting for the code SMS (the wait lasts 5 minutes). Called right before the code is requested, so an SMS
 * that arrives quickly isn't missed; the code screen then listens for it.
 */
export const armSmsRetriever = () => {
  const lib = loadOtpVerify();
  if (!lib) return;
  try {
    lib.getOtp?.().catch((error: any) => {
      if (__DEV__) console.log("[SMS Retriever] could not start:", error?.message ?? error);
    });
  } catch (error) {
    if (__DEV__) console.log("[SMS Retriever] could not start:", error);
  }
};

/**
 * Listens for the code SMS and calls `onCode` with its 6 digits. Returns a function that stops listening.
 * Does nothing on iOS (there the keyboard offers the code from the SMS itself).
 */
export const listenForOtpSms = (onCode: (code: string) => void): (() => void) => {
  const lib = loadOtpVerify();
  if (!lib) return () => {};
  let active = true;

  const handleSms = (message: string) => {
    if (!active || message === "Timeout Error.") return;
    const code = otpFromSms(message);
    if (code) onCode(code);
    else if (__DEV__) console.log("[SMS Retriever] SMS without a 6-digit code");
  };

  try {
    lib.startOtpListener(handleSms).catch((error: any) => {
      if (__DEV__) console.log("[SMS Retriever] could not listen:", error?.message ?? error);
    });
    if (__DEV__) {
      lib.getHash?.()
        .then((hashes: string[]) => {
          const ok = Array.isArray(hashes) && hashes.includes(APP_SMS_HASH);
          console.log(`[SMS Retriever] app hash ${JSON.stringify(hashes)} ${ok ? "matches" : `differs from the Play build's ${APP_SMS_HASH} (normal for debug builds)`}`);
        })
        .catch(() => {});
    }
  } catch (error) {
    if (__DEV__) console.log("[SMS Retriever] could not listen:", error);
  }

  return () => {
    active = false;
    try {
      lib.removeListener();
    } catch {
      // already gone
    }
  };
};
