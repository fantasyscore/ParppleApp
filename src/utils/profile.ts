/** Plans that let a man publish / hide his profile */
export const PUBLISH_PLANS = ["publish_one_week", "publish_one_month", "publish_six_months"];

export const hasPublishPlan = (userData: any): boolean => PUBLISH_PLANS.includes(userData?.subscription?.plan);

/** True when the user is on a paid plan (anything other than FREE) */
export const hasPaidSubscription = (userData: any): boolean => {
  const plan = userData?.subscription?.plan;
  return !!plan && String(plan).toUpperCase() !== "FREE";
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
