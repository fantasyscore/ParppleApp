# `swipesRemaining`: where it comes from and where it's used

`swipesRemaining` is the number of likes the user can still send (the free-likes limit). The app doesn't show it as a number anywhere. It is only used to decide whether a like is allowed.

---

## 1. Which API it comes from

| | |
|---|---|
| **Method** | `POST` |
| **Path** | `dattingApp/users/me` |
| **Staging URL** | `http://13.201.74.29/dattingApp/users/me` |
| **Production URL** | `https://api.parpple.com/dattingApp/users/me` |
| **Headers** | `Authorization: <token>`, `Content-Type: application/json` |
| **Body** | `{}` |
| **Key** | **`data.swipesRemaining`** (number) |
| **Defined in** | `getProfileAPI` in [customer/index.ts](../src/appOperation/lib/customer/index.ts) |
| **Called by** | `getProfile()` in [authActions.tsx](../src/actions/authActions.tsx) |

Response (only the fields this feature reads):

```json
{
  "statusCode": 200,
  "success": true,
  "data": {
    "_id": "...",
    "gender": "female",
    "faceVerified": false,
    "swipesRemaining": 5,
    "subscription": { "perks": { "unlimitedLikes": false } }
  }
}
```

Other keys from the same response that go with it:

| Key | Use |
|---|---|
| `data.subscription.perks.unlimitedLikes` | `true` = no limit: `swipesRemaining` is ignored and not counted down |
| `data.gender`, `data.faceVerified` | Decide what happens when it reaches 0 (see section 3) |
| `data.swipesPerDay`, `data.superLikesRemaining` | Read and cached next to it, but **not used** anywhere else |
| `data.dailyLikeLimit` | Today's total allowance (set by the admin per gender). Sent by the backend, **not used** by the app yet |

`getProfile()` saves the whole `data` object to Redux as `state.auth.userData` (via `setGetProfile`). Every screen reads `userData.swipesRemaining` from there.

---

## 2. Where it is used

| File | What it does |
|---|---|
| [useSwipeCounters.ts](../src/hooks/useSwipeCounters.ts) | Reads `userData.swipesRemaining` into a local counter (`remainingSwipes`). Caches it in AsyncStorage as `SWIPES_REMAINING_KEY_<userId>` so the value is there before the API answers; the server value always wins. Gives `remainingSwipesRef` and `consumeSwipe()` to the screens. |
| [HomeScreen.tsx:85](../src/screens/HomeScreens/HomeScreen.tsx#L85) | Home cards: `useSwipeCounters(userData)` |
| [EngagementScreen.tsx:74](../src/screens/LikesYouScreens/shared/EngagementScreen.tsx#L74) | **Likes You** and **Viewed You** screens (both use this shared screen): `useSwipeCounters(userData)` |
| [useSwipeActions.ts:75](../src/hooks/useSwipeActions.ts#L75) | The check before a like: `remainingSwipesRef.current <= 0` (and not unlimited) blocks the like |
| [authSlice.ts:140](../src/slices/loginServices/authSlice.ts#L140) | `consumeStoreSwipe`: lowers `userData.swipesRemaining` in Redux by 1. `setStoreSwipesRemaining`: sets it (to 0 on `limitReached`) |

Home, Likes You and Viewed You all share **one** count. A like on any of them lowers the same Redux value.

---

## 3. How the count changes

**On every like** (Home, Likes You, Viewed You), when `unlimitedLikes` isn't `true`:

1. `consumeSwipe()` lowers the screen's local counter by 1.
2. `consumeStoreSwipe` lowers `userData.swipesRemaining` in Redux by 1, so the other screens see it too.
3. The like is sent with `POST datting-profile/swipe` (`http://13.201.74.29/datting-profile/swipe`), body `{ "swipedId": "...", "type": "like" }`. For free-plan users it is sent as soon as they tap, while the like animation plays.
4. The app reads **`data.limitReached`** from the response (status is 200 either way). When it is `true`, the server didn't save the like (for example an admin lowered the limit), so:
   - the count goes to 0 (`setStoreSwipesRemaining(0)` in Redux, which every screen follows)
   - the card stays in the list
   - the same popup as at 0 is shown (see below)

   A like sent together with a crush note still removes the card, because the note was sent anyway.

A dislike doesn't change the count.

**When it reaches 0** and the user taps like:

- a female user with `faceVerified === false` gets the "verify your face for more likes" popup
- everyone else is sent to the Subscription screen

**When the real server value comes back.** Lowering the count happens only on the phone. The server value replaces it only when `dattingApp/users/me` is called again:

| When | Where |
|---|---|
| App start / login | `loadSessionData()` in authActions |
| Home opens with no profile loaded | [useProfileFeed.ts](../src/screens/HomeScreens/home/hooks/useProfileFeed.ts) |
| After editing the profile, publishing it, or activating a boost | `editProfile()`, `publishProfileEveryone()`, `activateBoostAPI()` in authActions |
| After buying a subscription or crush notes | [useSubscriptionPurchase.ts](../src/screens/ProfileScreens/subscription/useSubscriptionPurchase.ts), [useCrushNotePurchase.ts](../src/screens/ProfileScreens/crushNote/useCrushNotePurchase.ts) |
| After face verification | [useFaceVerification.ts](../src/hooks/useFaceVerification.ts), [useFaceVerificationGate.ts](../src/screens/ProfileScreens/subscription/useFaceVerificationGate.ts) |
| Edit profile screen, photo or turn-on changes, filters, crush note sender | each of those screens calls `getProfile()` |

---

## Summary

| | |
|---|---|
| API | `POST http://13.201.74.29/dattingApp/users/me` (production: `https://api.parpple.com/dattingApp/users/me`) |
| Key | `data.swipesRemaining` |
| Saved at | Redux `state.auth.userData.swipesRemaining` + AsyncStorage `SWIPES_REMAINING_KEY_<userId>` |
| Used on | Home, Likes You, Viewed You (one shared count) |
| Goes down | By 1 per like on the phone; set to 0 when the swipe API answers `data.limitReached: true` |
| Ignored when | `data.subscription.perks.unlimitedLikes === true` |
| At 0 | Unverified female → face verification popup; others → Subscription screen |
