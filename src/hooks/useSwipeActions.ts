import { useCallback } from "react";
import { useDispatch } from "react-redux";
import { swipeLikeDisLike } from "../actions/authActions";
import NavigationService from "../navigation/NavigationService";
import { NAVIGATION_SUBSCRIPTION_SCREEN } from "../navigation/routes";
import { removeUserFromFeeds, setStoreSwipesRemaining } from "../slices/loginServices/authSlice";
import { useLatest } from "./useLatest";
import { isDayPassExpired, isPublishLocked } from "../utils/profile";
import { toastAlert } from "../actions/UploadImageActions";
import { useLikeDislikeAnimation } from "./useLikeDislikeAnimation";

interface Options {
  userData: any;
  /** Latest remaining-swipes count (see useSwipeCounters) */
  remainingSwipesRef: { current: number };
  consumeSwipe: () => void;
  removeProfile: (profileId: string) => void;
  /** Called first on every action so an open profile preview can close */
  onActionStart: () => void;
  /** Id sent to the swipe API (default: the profile's `_id`) */
  swipedIdOf?: (item: any) => string;
  /** Sending a crush note also counts as a like for that profile (likes / views screens) */
  crushNoteAlsoLikes?: boolean;
  /** Free likes are used up and the user can verify their face to continue */
  onVerifyForMoreLikes: () => void;
}

/** Like / dislike / crush-note flows: gating, animation, API call and removing the card from the deck. */
export function useSwipeActions({
  userData,
  remainingSwipesRef,
  consumeSwipe,
  removeProfile,
  onActionStart,
  swipedIdOf,
  crushNoteAlsoLikes = false,
  onVerifyForMoreLikes,
}: Options) {
  const dispatch = useDispatch();
  const userDataRef = useLatest(userData);
  const swipedIdOfRef = useLatest(swipedIdOf);
  const animation = useLikeDislikeAnimation();
  const { runLikeAnimation, runDislikeAnimation, crushLikeAnimation, isSwipeAnimatingRef } = animation;

  const onVerifyRef = useLatest(onVerifyForMoreLikes);
  // An ended 1 Day Pass can still carry its perks for up to an hour (until the backend moves the user to FREE)
  const hasUnlimitedLikes = useCallback(
    () => userDataRef.current?.subscription?.perks?.unlimitedLikes === true && !isDayPassExpired(userDataRef.current),
    [userDataRef]
  );
  const swipedIdFor = useCallback(
    (item: any) => (swipedIdOfRef.current ? swipedIdOfRef.current(item) : item._id),
    [swipedIdOfRef]
  );

  /** No free likes left: unverified women can verify their face for more, everyone else sees the plans */
  const showLikeLimit = useCallback(() => {
    const user = userDataRef.current;
    if (user?.gender == "female" && user?.faceVerified === false) {
      onVerifyRef.current();
    } else {
      NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN);
    }
  }, [userDataRef, onVerifyRef]);

  /** Card leaves the deck after a like / dislike */
  const finishSwipe = useCallback(
    (item: any, swipedId: string) => {
      removeProfile(item._id);
      // Liked / disliked from Likes or Views: Home must not offer this person again
      if (swipedId) dispatch(removeUserFromFeeds(String(swipedId)));
    },
    [dispatch, removeProfile]
  );

  /**
   * `request` is a like that was already sent when the user tapped (free-plan likes): the server may answer
   * `limitReached` (an admin lowered the limit, or the phone's count was out of date). Then the like wasn't saved,
   * so the card stays, the count goes to 0 and the same popup as at 0 is shown.
   */
  const swipe = useCallback(
    async (
      item: any,
      type: "like" | "dislike",
      request?: Promise<{ limitReached: boolean }>,
      /** The card leaves even when the like was refused (a crush note was sent to this person anyway) */
      alwaysRemove = false
    ) => {
      if (!item?._id) return;
      const swipedId = swipedIdFor(item);
      const limited = type === "like" && !hasUnlimitedLikes();

      if (!limited) {
        // A like is usually sent already on the tap (see `like`)
        if (!request) dispatch(swipeLikeDisLike({ swipedId, type }));
        finishSwipe(item, swipedId);
        return;
      }

      consumeSwipe();
      if (alwaysRemove) finishSwipe(item, swipedId);
      const result = await (request ?? dispatch(swipeLikeDisLike({ swipedId, type })));
      if (result?.limitReached) {
        dispatch(setStoreSwipesRemaining(0));
        if (!alwaysRemove) showLikeLimit();
        return;
      }
      if (!alwaysRemove) finishSwipe(item, swipedId);
    },
    [dispatch, consumeSwipe, finishSwipe, hasUnlimitedLikes, showLikeLimit, swipedIdFor]
  );

  const dislike = useCallback(
    (item: any) => {
      onActionStart();
      if (isSwipeAnimatingRef.current) return;
      // Men without a paid plan can't dislike (they can only like, with their free likes)
      if (isPublishLocked(userDataRef.current)) {
        NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN);
        return;
      }
      runDislikeAnimation(() => swipe(item, "dislike"));
    },
    [onActionStart, isSwipeAnimatingRef, runDislikeAnimation, swipe, userDataRef]
  );

  const like = useCallback(
    (item: any) => {
      onActionStart();
      if (isSwipeAnimatingRef.current) return;

      if (!item?._id) return;
      // A hidden profile (`isPublish: false`) can't like: men are sent to the plans, everyone else is asked to unhide
      if (userDataRef.current?.isPublish === false) {
        if (userDataRef.current?.gender === "male") NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN);
        else toastAlert.showToastError("Publish your profile to like profiles");
        return;
      }
      // Otherwise likes follow `swipesRemaining` for everyone, also for men without a paid plan (their photos stay
      // blurred). At 0 men go to the Subscription screen (showLikeLimit).
      const unlimited = hasUnlimitedLikes();
      if (!unlimited && remainingSwipesRef.current <= 0) {
        showLikeLimit();
        return;
      }

      // Send the like on the tap, not after the animation: a mutual like then reaches the server (and the "it's a
      // match" popup comes back) sooner, and a free-plan like's answer is usually back when the card would leave
      const request = dispatch(swipeLikeDisLike({ swipedId: swipedIdFor(item), type: "like" }));
      runLikeAnimation(() => swipe(item, "like", request));
    },
    [onActionStart, isSwipeAnimatingRef, runLikeAnimation, swipe, showLikeLimit, hasUnlimitedLikes, remainingSwipesRef, swipedIdFor, dispatch, userDataRef]
  );

  /** After a crush note is sent the card leaves the deck (as a like too, when `crushNoteAlsoLikes`). */
  const crushNoteSent = useCallback(
    (item: any) => {
      onActionStart();
      if (isSwipeAnimatingRef.current) return;
      crushLikeAnimation(() => {
        if (crushNoteAlsoLikes) swipe(item, "like", undefined, true);
        else if (item?._id) removeProfile(item._id);
      });
    },
    [onActionStart, isSwipeAnimatingRef, crushLikeAnimation, removeProfile, swipe, crushNoteAlsoLikes]
  );

  return { like, dislike, crushNoteSent, animation };
}
