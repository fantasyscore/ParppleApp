# Play Console issues (v1.2.0, build 101): code review

Input: `~/Downloads/Parpple-Android-Issues.md` (Play Console snapshot, 18 Dec 2026).
Reviewed: the Android project (`android/`), app start-up (`index.js`, `src/App.tsx`, `src/hooks/useAppStartup.ts`,
`src/screens/AuthLoding.tsx`), the image, list and status bar code under `src/`, and `package.json`.
**No code was changed.** The crash and ANR groups come without full stack traces, so for those this review names the
code in this app that matches the reported method, plus the check that confirms it. It is not a final diagnosis.

Confidence: **High** = the code shows it directly. **Medium** = a known cause in these libraries that matches the
report. **Low** = possible, needs the trace.

---

## Priority list (do first)

| # | What | Area | Confidence | Effort |
|---|------|------|------------|--------|
| P1 | Release keystore **and its password** are committed to git | Security | High | Small |
| P2 | 16 KB page-size check switched off; native libs not verified (Play requirement for targetSdk 35+) | Policy / crash | High (config) | Medium |
| P3 | Splash: unmaintained `react-native-splash-screen` Dialog shown before `super.onCreate`, with a full-screen 1170×2532 PNG | ANR #5, cold/warm start, memory | Medium-High | Medium |
| P4 | Unused native libraries still built in (maps, video, lottie, vector-icons, …) plus **JSC bundled next to Hermes** | DEX / R8 / size / start | High | Small |
| P5 | Back button closes the activity, so every return is a warm start through splash and a full bootstrap | Warm start | High | Small |
| P6 | Glide 4.12 via `react-native-fast-image` 8.6.3 (unmaintained) | Crash #15, bitmaps | Medium | Medium |
| P7 | Deprecated status-bar calls come from `<StatusBar backgroundColor=… / hidden={false}>` and `StatusBar.setTranslucent` | Deprecated APIs | High | Small |
| P8 | `compileSdk 35` with `targetSdk 36`, old AGP classpath (8.3.2), Gradle 8.10.2, RN 0.79.2 (not the latest patch) | Build / R8 / Fabric crashes | High (config) | Medium |
| P9 | Two image pipelines (Glide + Fresco), many full-screen WebP backgrounds decoded at full size, lists that never free rows | Memory / bitmaps | Medium | Medium |
| P10 | Chats are being locked for men without a subscription (working tree, not yet shipped) while daily user loss is already 23% | User loss | High (code) | Product decision |

---

## 1. Crashes

### #1 `SurfaceMountingManager.getViewState`: `RetryableMountingLayerException` (3 users)
Fabric tried to update or add a view whose tag is no longer mounted. In this app:
- `index.js`: `enableFreeze(true)` (react-freeze) combined with Fabric, plus screens kept mounted under others
  (Chats tabs hidden with `opacity: 0`, `ChatsScreen.tsx` `paneHidden`).
- Lists with `removeClippedSubviews` on Fabric. FlatList's default on Android is `true`, and the chat library's FlatList
  fallback sets it too. There is a known class of Fabric `addViewAt` / `getViewState` crashes with it.
- Delayed scroll commands to lists that may be gone by then: `TakingScreen.tsx` (`scrollAfterSendRef` setTimeout,
  `onScrollToIndexFailed` 300ms retry), `ChatsScreen.tsx` (`requestAnimationFrame(... scrollToOffset)`), the
  library patch's `scrollTo`.
- RN **0.79.2**: later 0.79.x patches and 0.80+ contain Fabric mounting fixes.

**Action:** get the full stack from Crashlytics (the mapping is uploaded, `mappingFileUploadEnabled true`) and look at
which mount item failed: `addViewAt` (add/remove order) vs `updateProps` / `receiveCommand` (commands to a gone view).
Upgrade to the latest 0.79.x patch first. Test with `enableFreeze(false)` while navigating quickly between Chats ↔ chat.
**Confidence: Low-Medium.**

### #2 `ReactRootView.drawChild`: `IllegalStateException` (null child at index 2)
A root-level child disappeared while it was being drawn. Things in this app that add or remove views at the root or
run exit animations:
- `GlobalNotificationBanner` is mounted and unmounted (`if (!notification) return null`) directly at the
  `NavigationContainer` level, with `elevation: 24`, during screen transitions.
- Reanimated `exiting={FadeOut}` in `src/screens/ChatScreens/components/ReplyParts.tsx:162`. Exit animations keep
  "disappearing" views that are drawn after removal.
- react-native-screens' transitions (native stack).

**Action:** confirm with the stack. A cheap test: keep the banner mounted (hide it with opacity/translate instead of
unmounting) and remove the `exiting` animation, then compare. **Confidence: Low.**

### #9 `ReactScrollView.onTouchEvent`: `IllegalArgumentException` (pointerIndex out of range)
Thrown by Android's `ScrollView.onTouchEvent` on an inconsistent pointer stream: a second finger, or a gesture that
gesture-handler cancelled. `ReactScrollView.onTouchEvent` (RN 0.79.2) calls `super.onTouchEvent(ev)` without a guard.
The app mixes ScrollViews with RNGH gestures (swipe-to-reply in the chat, the banner pan, list swipes).
**Action:** use the common patch (patch-package): wrap `super.onTouchEvent` / `onInterceptTouchEvent` in
`ReactScrollView` (and `ReactHorizontalScrollView`) with `try { … } catch (IllegalArgumentException e) { return false; }`.
**Confidence: Medium.**

### #15 `com.bumptech.glide.request.SingleRequest.clear`: `IllegalStateException`
"You can't start or clear loads in RequestListener or Target callbacks." Glide **4.12.0** comes from
`react-native-fast-image@8.6.3` (in `android/deps.txt`), which is no longer maintained. FastImage is used in
164 places, including recycled list rows (FlashList in the chat, chat rows), where a row is reused or removed during a
load callback.
**Action:** move to the maintained fork `@d11/react-native-fast-image` (newer Glide, this fix included), or patch
FastImage's clear-on-drop. **Confidence: Medium.**

---

## 2. ANRs (11). 7 of them have "No focused window"

"No focused window" means input arrived while the app had no focused window: usually during launch or a window
change (a splash dialog, the activity not yet drawn).

| ANR | Matching code / likely cause | Action |
|-----|------------------------------|--------|
| **#5** `MainActivity.onCreate` | `MainActivity.kt`: `SplashScreen.show(this)` **before** `super.onCreate`. The `react-native-splash-screen` Dialog (last released 2019) inflates `launch_screen.xml` with `@drawable/splash` = **1170×2532 RGBA PNG in `drawable-nodpi`**, about **11.8 MB** decoded on the main thread before the activity has a window. The dialog then holds focus until JS calls `SplashScreen.hide()` (`AuthLoding.tsx`, ≥ first render, 1s fallback). | Switch to the AndroidX **core-splashscreen** API (or `react-native-bootsplash`): a theme-based splash with a small logo and no Dialog. At least use a small centred logo on a colour instead of the full-screen bitmap. |
| **#8** `ConditionVariable::WaitHoldingLocks` (attachBaseContext / AppCompat `getServiceInfo`) | A Binder call during launch inside AppCompat. Several AppCompat versions are resolved (1.0.2 … 1.7.0 in `deps.txt`). | Force `androidx.appcompat:appcompat` to the latest 1.7.x. Also remove the unused `AppCompatDelegate` import (harmless, just noise). |
| **#4** `installreferrer … endConnection` (background) | Two SDKs read the Install Referrer at start: **AppsFlyer** (`initAppsFlyer()` runs right away in `useAppStartup`) and the **Facebook SDK** (auto-init with automatic app events, since the manifest sets no `com.facebook.sdk.AutoLogAppEventsEnabled`). | Set the FB meta-data `AutoLogAppEventsEnabled=false` (events are logged manually in `src/utils/MetaEvents.ts`), and consider `AdvertiserIDCollectionEnabled`. Delay `initAppsFlyer()` until after the first screen (or `runAfterInteractions`). Keep both SDKs up to date. |
| **#3** `ReactSurfaceView.getViewportOffset` (Binder) | A window change (multi-window / rotation) while the RN surface measures. | Needs the trace. Same RN upgrade as crash #1. |
| **#6** `ReadableNativeMap.getLocalMap` (transform updates) | UI-thread prop updates with transform maps. Candidates: Reanimated transforms (banner, tabs row, chat), one JS-driven `Animated.timing(..., useNativeDriver: false)` in `src/navigation/ReportFlow.tsx:49`. | Needs the trace. Prefer native-driven / Reanimated animations, and avoid animating `transform` on many views at once. |
| **#12, #13** GPU (`libGLES_mali`, RenderThread), native lock contention | GPU / RenderThread stalls. Heavy layers: full-screen WebP backgrounds (`ImageBackground`, 109 places), `RN Image blurRadius={40}` (`ChatsScreen.tsx` `LockedAvatar`), elevation / shadows, many attached rows (`removeClippedSubviews={false}`). | Reduce overdraw and bitmap size (section 4). Mostly low-end Mali devices. |
| **#14** `BinderProxy.transactNative` (keyboard focus) | `startInputOrWindowGainedFocus` on focus changes. `windowSoftInputMode=adjustResize` plus `react-native-keyboard-controller`. | Needs the trace. Keep keyboard-controller up to date. |
| **#7, #10, #11** `nativePollOnce` (no stack) | The main thread was idle, so the cause is another window, the splash Dialog, or the system. | Fixing the splash (#5) and start-up (section 3) removes the most likely window/focus gaps. |

---

## 3. Startup (slow cold 2.18%, warm 3.80%, hot 3.51%)

**Cold start**: everything before the first useful frame:
1. The splash Dialog plus an 11.8 MB bitmap decoded on the main thread (above).
2. `index.js` / `App.tsx` at module load: `installModerationController()`, `loadAppConfig()` (network),
   `enableScreenSecurity()` (screenguard), `initAppsFlyer()` at once.
3. `AuthLoding.tsx`: a `NetInfo.fetch()`, then a **HEAD request to the backend** (`checkBackendReachability`, up to
   **10s** timeout) before the session loads. On slow mobile networks (98.6% of users are in India) this adds a full
   round trip before anything useful shows.
4. JS splash artwork (`splashImage`) drawn again so the native splash can hide. That's a second full-screen decode.

**Actions:** theme splash (section 2 #5); start the session load and the reachability check **in parallel**, not one
after the other, and go to cached data on a timeout of about 3s instead of 10s; move AppsFlyer / screen security /
app config after the first frame; add a **Baseline Profile** for the app (androidx.profileinstaller + Macrobenchmark)
for faster Hermes/RN start on 3-4 GB devices.

**Warm start**: `MainActivity` uses RN's default back behaviour: the back button **finishes the activity**. The next
launch is then a warm start that shows the splash Dialog again and re-runs the whole `AuthLoding` bootstrap
(reachability + `loadSessionData`).
**Action:** override `invokeDefaultOnBackPressed()` in `MainActivity` with `moveTaskToBack(true)`. Back to home then
leaves the activity alive, and the next open is a hot start.

**Hot start** (largest peer gap): on every return to the foreground the app runs, all at once:
`ForceUpdateService.checkAndEnforceUpdate()`, `recoverPurchasesOnStartup()` (billing connection),
`refreshModerationStatus()`, `GlobalNotificationManager` → `getNewMatches()` + socket reconnects (each
`LifecycleAwareSocket` reconnects 300ms after "active"), the open chat's history refetch. There are also **three** screen
protections: `FLAG_SECURE` in `MainActivity.kt`, `react-native-screenguard` (`enableScreenSecurity`) and
`react-native-capture-protection` (view-once viewer).
**Action:** spread the foreground work out (force-update check at most every few hours, purchases recovery only when a
purchase is pending, moderation on a timer), and use one screen-protection mechanism.

**LMK**: no data yet. Memory work (section 4) lowers it too.

---

## 4. Memory (RSS + swap P50 312 MB, +106 MB; Bitmap P90 125 MB)

What this code base does that adds up:
- **Two image pipelines**: FastImage (Glide, 164 uses) and RN `Image` / `ImageBackground` (Fresco, 120 uses). Each has
  its own bitmap memory cache.
- **Full-size decodes of large assets**: RN `Image`/`ImageBackground` on Android only downsamples JPEGs by default
  (`resizeMethod="auto"`), and these assets are WebP/PNG. Examples: `chatBackground.webp` 1080×2404 (≈10.4 MB) behind
  every chat; empty-state backgrounds 1080×2195-2402 (≈9-10 MB each); `dummyMaleProfile.webp` 1080×1619 and
  `dummyfemaleProfile.webp` 1080×1263 used as **small avatar placeholders**; `LockedAvatar` (`ChatsScreen.tsx:107`) decodes
  the **full remote photo** in RN `Image` and blurs it (`blurRadius={40}`) for every locked row; the splash PNG 1170×2532.
- **Lists that keep rows attached**: `removeClippedSubviews={false}` in `HomeScreen.tsx:389`, `EngagementScreen.tsx:209`,
  `ChatsScreen.tsx` (Chats list with `windowSize 9`, request lists), and the chat (`drawDistance 1500` plus
  `KEEP_NEWEST_ROWS_DRAWN = 30` rows always drawn). The Sent/Received lists stay mounted while hidden (`opacity: 0`).
- **In-memory chat history cache** (`chatHistoryCache` in `authActions.tsx`) has no size limit (only the disk copy is
  capped at 10 chats).

**Actions:** export assets at the size they are shown, and use `resizeMethod="resize"` on RN `Image` for large local
WebP backgrounds; use small placeholder images for avatars; for locked rows use a server-blurred thumbnail or a fixed
placeholder (also a privacy fix); pick one image library (FastImage/Glide) for remote photos; cap the in-memory chat
cache (LRU of about 20 chats); measure with Android Studio Memory Profiler on a release build: profile swipes, chats,
background/restore, as the issues file suggests.

---

## 5. Play recommendations

### Edge-to-edge
`MainActivity.kt` already calls `enableEdgeToEdge(...)`, and `targetSdk 36` (Android 16) no longer allows opting out.
Things to test with gesture **and** 3-button navigation, and with display cutouts:
- `GlobalNotificationBanner` uses a fixed `top: metrics.hp6` on Android, not the real status bar or cutout inset.
- The chat input above the keyboard and the nav bar (`KeyboardInsetView`, keyboard-controller `navigationBarTranslucent`).
- The custom tab bar (`CustomTabBarAndroid` uses `insets.bottom`).

### Deprecated APIs (`setStatusBarColor`, `setNavigationBarColor`, `get…Color`, `LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT`)
The reported callers are obfuscated, but they match React Native's `StatusBarModule`. `setColor` animates with a
`ValueAnimator` → `onAnimationUpdate` → `window.setStatusBarColor`, run through RN's `GuardedRunnable.runGuarded`.
`setHidden(false)` sets `layoutInDisplayCutoutMode = DEFAULT`. The app triggers them with:
- `<StatusBar ... backgroundColor="transparent" />` (12 places), `<StatusBar hidden={false} ...>` (`App.tsx:44`),
  `StatusBar.setTranslucent(true)` (`AppSafeAreaView.tsx:21`).
- The `e.q.b` / `e.s.b` callers likely belong to `androidx.activity` `enableEdgeToEdge` itself, which still calls the
  old setters on older APIs. Those are fine and expected.

**Action:** with edge-to-edge on, remove `backgroundColor`, `translucent` and `hidden={false}` from `<StatusBar>` and
the `setTranslucent` call (keep only `barStyle`), or use `react-native-edge-to-edge`'s `SystemBars`. Check against the
release's `mapping.txt` to confirm the callers.

### R8 / DEX optimization
- **Unused native libraries are still linked into the Android build** (not imported anywhere in `src/`):
  `react-native-maps` (Google Maps SDK), `react-native-video` (ExoPlayer/Media3), `lottie-react-native`,
  `react-native-vector-icons` (bundled fonts), `@react-native-community/datetimepicker`, `react-native-pager-view`,
  `react-native-tab-view`, `@react-navigation/stack`, `@react-navigation/drawer`, `react-native-reanimated-carousel`,
  `react-native-deck-swiper`, `rn-swiper-list`, `react-native-card-stack-swiper`, sliders, wheel pickers, emoji pickers,
  `react-native-keyboard-aware-scroll-view`, `react-native-otp-entry`, `react-native-country-codes-picker`,
  `@react-native-clipboard/clipboard`. Each native one adds DEX, resources and a package instantiated at start.
  (Keep `@shopify/flash-list` (the chat library loads it), `react-native-worklets` (Reanimated) and
  `react-native-nitro-modules` (react-native-iap).)
- **JSC is bundled next to Hermes**: `android/app/build.gradle` dependencies use
  `if (react.hasProperty("hermesEnabled") …) … else implementation jscFlavor`. `react` is the RN Gradle extension,
  which has no such property, so `jsc-android` is always added. `deps.txt` shows both `jsc-android:2026004.0.1` and
  `hermes-android`. Remove that block: RN 0.79's Gradle plugin adds Hermes by itself.
- Large native SDKs that are used: Amplify Face Liveness + Compose Material3, AWS SDK, ML Kit face detection, FaceTec.
  Check them in App Bundle Explorer.
- `proguard-rules.pro` only holds one rule. R8 runs (`minifyEnabled`, `shrinkResources`) with the library rules.
- AGP: the classpath says **8.3.2** (RN's plugin brings 8.8.2) and Gradle **8.10.2**. Play suggests AGP 9 for better R8.
  Move to the versions of the RN release you upgrade to first.

---

## 6. Google Play policy items

- **16 KB page size** (required for apps targeting Android 15+): `gradle.properties` has
  `android.build.16KB_page_size_alignment_check.disable=true`, `build.gradle` uses `jniLibs.useLegacyPackaging = true` and
  excludes three PDF libs, and the NDK is a **release candidate** (`29.0.13113456 rc1`). Legacy packaging only avoids
  the zip alignment; every `.so` still needs 16 KB-aligned ELF segments to load on 16 KB devices. **Action:** turn the
  check back on, run `check_elf_alignment.sh` / APK Analyzer on the release bundle, and look at App Bundle Explorer's
  "16 KB" status. Update or replace any library that isn't aligned (FaceTec, older ML Kit / Amplify natives, JSC once
  removed). Use a stable NDK.
- **Memory limits / DEX coverage (15 Feb 2027)**: sections 4 and 5 lower both. Measure the DEX size in Bundle Explorer.
- **Deceptive behaviour**: not visible in code. Check the store listing. The in-app "verified" shield is a product
  badge, not an official seal.
- Other things seen while reviewing (not on the Play list):
  - `android:usesCleartextTraffic="true"` on the application and the activity: allow HTTP only for the hosts that
    need it (network security config).
  - Google Maps API key in the manifest: restrict it to the app's package and SHA-1 in Google Cloud.
    (It's also unused if `react-native-maps` is removed.)

---

## 7. User loss and engagement (8.52% → 23.21% daily)

The data can't prove a cause, but:
- The jump starts around **13 Dec**, the day of commit `76c4e1ca` "new changes for play store and live the app",
  which bumped **versionCode 96 → 101**. Compare loss by app version in Play Console (101 vs earlier).
- What shipped in 101 for men without a subscription (`src/utils/profile.ts` at HEAD): blurred and locked
  "Liked You / Viewed You", no dislike, crush notes or filters (`isPublishLocked`).
- **The working tree adds more**: `areChatsLocked` locks **all chats** for men without a subscription (the chats list
  shows "Mysterious Girl", and every way into a chat opens the subscription). For a dating app where most users are
  men, this can raise user loss a lot. Recommend an A/B test or a staged rollout with a holdout before shipping it,
  and watching the user-loss metric by version.
- Startup and stability work (sections 2-3) helps the 3-4 GB devices that Play flags.

---

## 8. Security (not in the Play list, but urgent)

- `android/app/release.jks` is **committed to git**, and `android/app/build.gradle` contains the release
  `storePassword` / `keyPassword` (`'12345678'`) in plain text. With Play App Signing this is the **upload key**.
  **Action:** reset the upload key through Play Console (Setup → App signing → Request upload key reset), move the
  passwords to `~/.gradle/gradle.properties` or CI secrets, delete the keystore from the repo **and its history**, and
  use a strong password.

---

## Suggested order of work

1. P1 security, P7 status bar props, P5 back button, P4 remove unused libs and JSC: small changes, no risk to features.
2. P3 splash migration and start-up ordering (section 3).
3. P2 16 KB verification, P8 toolchain / RN patch upgrade, P6 FastImage fork: one release with full regression testing.
4. P9 memory work (assets, image pipeline, list settings).
5. Crash #9 ScrollView patch. Then read the full traces for crashes #1 and #2 and the ANRs once the build with these
   changes is out.
6. P10: product decision (A/B test or staged rollout) before shipping the chat lock.
