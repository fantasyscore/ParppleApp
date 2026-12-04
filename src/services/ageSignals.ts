import { NativeModules, Platform } from "react-native";

/**
 * Play Age Signals API (beta) for Android: https://developer.android.com/google/play/age-signals/overview
 *
 * Terms of service: the information "may only" be used "to provide age-appropriate content and experiences in
 * compliance with laws" - never for advertising, marketing, user profiling or analytics. So the result here only
 * decides whether someone may sign up for this 18+ app; it is not logged, tracked or sent anywhere.
 */
type NativeAgeSignals = {
  status: "SHARED" | "NOT_SHARED" | "VERIFICATION_REQUIRED" | "ERROR" | "NO_ACTIVITY";
  ageLower?: number | null;
  ageUpper?: number | null;
  ageRangeSource?: string | null;
  errorCode?: number;
};

/** What the sign-up should do */
export type AgeDecision =
  /** Google says 18+: carry on (the date of birth step still runs) */
  | "adult"
  /** Google says under 18: this 18+ app can't be used */
  | "minor"
  /** The user is in a region where age verification is mandatory and hasn't verified yet: send them to the Play Store */
  | "verification_required"
  /** No signal (not shared, not available, iOS, error...): the app's own date-of-birth check decides, as before */
  | "unknown";

// https://developer.android.com/google/play/age-signals/handle-errors : retryable codes ("retry with a maximum number
// of attempts as the exit condition"); APP_NOT_OWNED (-9), SDK_VERSION_OUTDATED (-10) and INTERNAL_ERROR (-100) are not
const RETRYABLE_ERRORS = [-1, -2, -3, -4, -5, -6, -7, -8];
const MAX_ATTEMPTS = 3;
const ADULT_AGE = 18;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const native: { check: () => Promise<NativeAgeSignals> } | undefined = NativeModules.AgeSignals;

/** Asks Google Play for the user's age range (Play may show its own sharing prompt) and turns it into a decision. */
export const checkAgeWithPlay = async (): Promise<AgeDecision> => {
  if (Platform.OS !== "android" || !native?.check) return "unknown";

  let result: NativeAgeSignals | null = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      result = await native.check();
    } catch {
      result = { status: "ERROR", errorCode: -100 };
    }
    const retry = result.status === "ERROR" && RETRYABLE_ERRORS.includes(result.errorCode ?? 0) && attempt < MAX_ATTEMPTS;
    if (!retry) break;
    // Exponential backoff (the docs ask for it for CANNOT_BIND_TO_SERVICE)
    await wait(500 * 2 ** (attempt - 1));
  }

  if (!result) return "unknown";
  if (result.status === "VERIFICATION_REQUIRED") return "verification_required";
  if (result.status !== "SHARED") return "unknown";

  const { ageLower, ageUpper } = result;
  // Closed band [ageLower, ageUpper] (e.g. [13, 15]) or the open top band [ageLower, null] (e.g. [18, null]);
  // both null: the user is not sharing their age
  if (ageLower == null && ageUpper == null) return "unknown";
  if (ageUpper != null && ageUpper < ADULT_AGE) return "minor";
  if (ageLower != null && ageLower >= ADULT_AGE) return "adult";
  if (ageLower != null && ageLower < ADULT_AGE && ageUpper == null) {
    // A custom top band that starts below 18 can't tell: the date of birth decides
    return "unknown";
  }
  return "unknown";
};
