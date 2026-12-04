# Where the app gets its like / view counts

Checked in: Home screen, Likes You screen, Viewed You screen, the bottom tab bar, and the shared hooks they use.

There are **two different kinds of "like count"** in the app:

1. **Likes left**: how many more likes the user can send (the free-likes limit). It comes from a number field in the profile API.
2. **Badge counts**: the number on the "Liked You" and "Viewed You" tabs. These are **not** numbers from the server. They are the **length of the list** the API returns.

---

## 1. Likes left (free-likes limit)

| | |
|---|---|
| **API** | `POST dattingApp/users/me` (`getProfileAPI` → `getProfile()` in [authActions.tsx](../src/actions/authActions.tsx)) |
| **Key** | `data.swipesRemaining` |
| **Also read** | `data.swipesPerDay`, `data.superLikesRemaining` |
| **Unlimited check** | `data.subscription.perks.unlimitedLikes === true`: no limit, nothing is counted |
| **Stored in** | Redux `state.auth.userData` (via `setGetProfile`) |
| **Read by** | [useSwipeCounters.ts](../src/hooks/useSwipeCounters.ts), used by **Home** ([HomeScreen.tsx:85](../src/screens/HomeScreens/HomeScreen.tsx#L85)), **Likes You** and **Viewed You** ([EngagementScreen.tsx:74](../src/screens/LikesYouScreens/shared/EngagementScreen.tsx#L74)) |
| **Cache** | AsyncStorage `SWIPES_REMAINING_KEY_<userId>`, `SUPER_LIKES_REMAINING_KEY_<userId>`, `SWIPES_PER_DAY_KEY_<userId>`. Only used until the profile API answers; server values always win. |

**How it changes**

- Each like (on Home, Likes You or Viewed You) lowers it by 1 **on the phone**: `consumeSwipe()` lowers the screen's counter, and `consumeStoreSwipe` lowers `userData.swipesRemaining` in Redux, so all three screens share one count.
- The swipe API (`POST datting-profile/swipe`) answers `data.limitReached: true` when the server refused the like. Then the count goes to 0, the card stays and the limit popup is shown. Otherwise the app doesn't take a new count from it.
- The real server value only comes back when `getProfile()` runs again: at app start / login, after editing the profile, publishing the profile, activating a boost, buying a subscription or crush notes, and after face verification.

**When it reaches 0** ([useSwipeActions.ts:75](../src/hooks/useSwipeActions.ts#L75)):

- a female user with `faceVerified === false` gets the "verify your face for more likes" popup
- everyone else is sent to the Subscription screen

**Not shown as a number anywhere.** `swipesRemaining` is only used to block likes. `superLikesRemaining` and `swipesPerDay` are read and cached but not used anywhere else in the app.

---

## 2. Liked You / Viewed You lists and their badges

The badge is drawn in [CustomTabBarAndroid.tsx:75-76](../src/common/CustomTabBarAndroid.tsx#L75-L76). It shows nothing at 0 and caps at `99+`.

| Screen / tab | API | Action in authActions | Redux key | Badge |
|---|---|---|---|---|
| Likes You → **Liked You** | `POST datting-profile/likesOnProfile` | `likeByOther()` | `likeByOtherData` | **Yes**: `likeByOtherData.length` |
| Likes You → **You Liked** | `POST datting-profile/profilesLiked` | `likeYou()` | `likeYouData` | No |
| Viewed You → **Viewed You** | `POST datting-profile/viewsOnProfile` | `youView()` | `viewByOtherData` | **Yes**: `viewByOtherData.length` |
| Viewed You → **You Viewed** | `POST datting-profile/ViewedProfileByUser` | `viewProfileByOther()` | `viewYouData` | No |

All four store the response's `data` array exactly as it comes. The screens read them through the `selectors` in [LikesYouScreen.tsx](../src/screens/LikesYouScreens/LikesYouScreen.tsx) and [ViewYouScreen.tsx](../src/screens/LikesYouScreens/ViewYouScreen.tsx).

> **Watch out, the names are swapped.** `youView()` loads **Viewed You** (people who viewed me), and `viewProfileByOther()` loads **You Viewed** (people I viewed). The API → Redux key mapping is correct; only the function names are misleading.

**When the lists (and so the badges) are loaded**

- At app start / login: `loadSessionData()` loads all four.
- When the Likes You or Viewed You tab gets focus: it reloads its own two lists (`config.refresh`).
- **Not** when a push notification or socket message arrives. Push only refreshes the chats. So if someone likes or views the user while the app is open, the badge doesn't change until the app restarts or the user opens that tab.

**When the badge goes down without an API call**

- Liking or disliking someone on the **first** tab (Liked You / Viewed You) removes them from that list (`removeIncomingProfile`, matched by the item's `_id`), so the badge drops by 1.
- Reporting or blocking someone removes them from all four lists (`removeUserFromProfileLists`, matched by `userId`).

**Other notes**

- Male users without a publish plan see a paywall instead of the list, but the badge still shows the full count.
- There's no "total" field from the server. If the backend ever limits how many items these APIs return (for example 50), the badge stops at that number.
- On these screens the swipe API is sent `item.userId` ([EngagementScreen.tsx:41](../src/screens/LikesYouScreens/shared/EngagementScreen.tsx#L41)). On Home it's sent the profile's `_id`.

---

## 3. Related counters (not likes, for reference)

| Counter | API | Key | Used in |
|---|---|---|---|
| Chats tab badge | `POST matches/newMatches` | `data[].unreadCount`, counting chats with `unreadCount > 0` (one per chat, not per message) | [CustomTabBarAndroid.tsx:77](../src/common/CustomTabBarAndroid.tsx#L77) |
| Crush notes left | `POST dattingApp/users/me` | `data.crushNotesRemaining` | [CrushNotesSender.tsx](../src/screens/HomeScreens/CrushNotesSender.tsx), [useProfileModals.ts](../src/hooks/useProfileModals.ts) |

---

## Quick summary

| What | API | Key |
|---|---|---|
| Likes left | `dattingApp/users/me` | `swipesRemaining` (+ `subscription.perks.unlimitedLikes`) |
| Super likes left | `dattingApp/users/me` | `superLikesRemaining` (read, not used) |
| Likes per day | `dattingApp/users/me` | `swipesPerDay` (read, not used) |
| Liked You badge | `datting-profile/likesOnProfile` | length of `data` |
| Viewed You badge | `datting-profile/viewsOnProfile` | length of `data` |
| Chats badge | `matches/newMatches` | chats with `unreadCount > 0` |
