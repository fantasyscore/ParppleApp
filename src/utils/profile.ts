import { ONE_DAY_PASS_SKU } from "../screens/ProfileScreens/subscription/pricing";

// ---- 1 Day Pass: same perks as a paid plan for 24 hours from purchase ----
const passExpiresAtMs = (userData: any): number | null => {
  const value = userData?.subscription?.expiresAt;
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
};

/** On the pass and it hasn't ended yet (the backend can take up to an hour to move an ended pass back to FREE) */
export const isDayPassActive = (userData: any, now = Date.now()): boolean => {
  if (userData?.subscription?.plan !== ONE_DAY_PASS_SKU) return false;
  const expires = passExpiresAtMs(userData);
  return expires !== null && expires > now;
};

/** Still marked as on the pass, but its 24 hours are over: treated exactly like FREE */
export const isDayPassExpired = (userData: any, now = Date.now()): boolean =>
  userData?.subscription?.plan === ONE_DAY_PASS_SKU && !isDayPassActive(userData, now);

/** "5h 12m" left on the pass; null when it isn't active */
export const dayPassTimeLeft = (userData: any, now = Date.now()): string | null => {
  if (!isDayPassActive(userData, now)) return null;
  const minutes = Math.max(1, Math.floor(((passExpiresAtMs(userData) as number) - now) / 60000));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
};

/** Plans that let a man publish / hide his profile. An active 1 Day Pass gives the same perks. */
export const PUBLISH_PLANS = ["publish_one_week", "publish_one_month", "publish_six_months"];

/**
 * A plan the server already reports as over (`hasSubscription: false`) and whose end date has passed, while the plan
 * name is still there: e.g. a plan an admin gave for free, before the hourly job moves the user back to FREE. Both
 * must hold, so a running store subscription is never cut off by a missing or stale field.
 */
const isPlanOver = (userData: any, now = Date.now()): boolean => {
  if (userData?.hasSubscription !== false) {
    return false;
  }
  const expires = passExpiresAtMs(userData);
  return expires !== null && expires <= now;
};

export const hasPublishPlan = (userData: any): boolean =>
  (PUBLISH_PLANS.includes(userData?.subscription?.plan) && !isPlanOver(userData)) || isDayPassActive(userData);

/** True when the user is on a paid plan (anything other than FREE). An ended pass or plan counts as FREE. */
export const hasPaidSubscription = (userData: any): boolean => {
  const plan = userData?.subscription?.plan;
  if (!plan || String(plan).toUpperCase() === "FREE") return false;
  return !isDayPassExpired(userData) && !isPlanOver(userData);
};

/**
 * Whether the 1 Day Pass can be offered: not while a paid plan (or another pass) is active. The perks are the same, so
 * a subscriber gains nothing, and a second pass doesn't add the time left on the first one.
 * Never again once the user has bought a pass (`hasPurchasedPass` from the profile), and not while the profile says a
 * subscription is running (`hasSubscription`): no Home badge, not on Subscription.
 */
export const canBuyDayPass = (userData: any, now = Date.now()): boolean => {
  // Bought a pass before, or the profile says a subscription is running: no pass offered
  if (userData?.hasPurchasedPass === true || userData?.hasSubscription === true) {
    return false;
  }
  const subscription = userData?.subscription;
  const plan = subscription?.plan;
  if (!plan || String(plan).toUpperCase() === "FREE") return true;
  if (plan === ONE_DAY_PASS_SKU) return !isDayPassActive(userData, now);
  // A subscription: active unless its expiresAt (when sent) is already over
  const expires = passExpiresAtMs(userData);
  return expires !== null && expires <= now;
};

/**
 * Men without a paid plan see blurred photos and can't dislike, send crush notes or use filters, even when the admin
 * shows FREE men in the feed (`isPublish: true`). Likes are not blocked by this: they follow `swipesRemaining` for
 * everyone (see useSwipeActions). A man whose profile is hidden (`isPublish: false`) stays locked as before.
 */
export const isPublishLocked = (userData: any): boolean =>
  userData?.gender === "male" && (userData?.isPublish === false || !hasPaidSubscription(userData));
export const isPublishLockedNew = (userData: any): boolean =>
  userData?.gender === "male" && userData?.isPublish === false

/**
 * How other people's profiles look to a man (women always see them clearly): blurred and locked (lock icon, taps open
 * the paywall) only while his own profile is hidden (`isPublish: false`); otherwise clear and unlocked, with or without
 * a subscription.
 */
export const arePhotosBlurred = (userData: any): boolean => isPublishLockedNew(userData);
export const areProfilesLocked = (userData: any): boolean => isPublishLockedNew(userData);

/**
 * "Liked You" / "Viewed You" (the people who came to me): a man without a subscription sees them blurred and locked,
 * and liking, disliking, a crush note or opening the profile sends him to the subscription. With one, all is open.
 */
export const isIncomingListLocked = (userData: any): boolean =>
  userData?.gender === "male" && !hasPaidSubscription(userData);

export const capitalizeFirstLetter = (text: string) => {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/**
 * A man without a subscription (an active 1 Day Pass counts as one) sees only the first FREE_MALE_PROFILE_LIMIT
 * profiles of the Home feed: the list ends there and no further pages are loaded.
 */
export const isHomeFeedLimited = (userData: any): boolean =>
  userData?.gender === 'male' && !hasPaidSubscription(userData);

/**
 * Chats for a man without a subscription (an active 1 Day Pass counts as one): who he is chatting with stays hidden
 * (blurred photo, no name or message) and opening a chat leads to the subscription. The Parpple welcome chat, shown
 * while he has no chats, stays as it is.
 */
/** Shown instead of the other person's name on a locked chat (chats list, in-app banner) */
export const LOCKED_CHAT_NAME = 'Mysterious Girl';
export const areChatsLocked = (userData: any): boolean =>
  userData?.gender === 'male' && !hasPaidSubscription(userData);
