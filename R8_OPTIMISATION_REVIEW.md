# Play Console: "Improve your app's memory and performance with R8 optimisation"

The Play notice (Memory usage, **Release 84 (1.1.2)**):
1. Resource shrinking isn't enabled
2. Upgrade your Android Gradle plug-in to version 9.0 or higher

Reviewed: `android/app/build.gradle`, `android/build.gradle`, `android/gradle.properties`,
`android/app/proguard-rules.pro`, `android/gradle/wrapper/gradle-wrapper.properties`, and the latest local release
build output (`android/app/build/outputs/bundle/release/app-release.aab` and `outputs/mapping/release/*`, built 20 Dec).
**No code was changed.**

---

## Summary

| Item | What the code / build shows | Status |
|------|-----------------------------|--------|
| Resource shrinking | `release { minifyEnabled true; shrinkResources true }` since commit `b2150d70` (10 Oct). The latest local build **did** shrink resources (`outputs/mapping/release/resources.txt`, 2.2 MB shrinker log). | **On in the current code.** The notice is about the old release 84. Check that it no longer shows for the current release. |
| AGP version | The bundle was built with **AGP 8.8.2** (`BUNDLE-METADATA/.../app-metadata.properties`). `android/build.gradle` still lists `com.android.tools.build:gradle:8.3.2`, which is misleading because React Native's plugin brings 8.8.2. Gradle wrapper is **8.10.2**. | Below 9.0. **AGP 9 needs a React Native upgrade first** (see below). |
| Keep rules that block R8 | **46% of classes (10,302 of 22,314) keep their original names**, because libraries ship "keep everything" rules (table below). | **This is the real reason** behind "R8 configuration could be causing higher memory usage". |
| DEX size | `base/dex` = **17.4 MB** (`classes.dex` 9.5 MB + `classes2.dex` 7.9 MB). | Over the 10 MB line in Play's 15 Feb 2027 DEX check, so the optimisation coverage matters. |

---

## 1. "Resource shrinking isn't enabled"

- `android/app/build.gradle` → `buildTypes.release`: `minifyEnabled enableProguardInReleaseBuilds` (`true`) and
  `shrinkResources true`. Both are needed, and both are there.
- The 20 Dec release build ran the resource shrinker (`resources.txt` lists "Marking … reachable" for every resource).
- Release 84's commit (`4ade4ae1`, 3 Nov) already had `shrinkResources true`, so it's odd that 84 was flagged. Possibly
  that bundle was built from a different local state, or Play's check looks for the newer **R8-integrated
  ("optimised") resource shrinking**. That one is on by default only from AGP 9.

**What to do**
1. In Play Console, open the **current** release (101/102) → App bundle explorer / Recommendations, and see whether
   "Resource shrinking isn't enabled" still shows. The issues list for release 101 only mentioned the AGP item.
2. If it still shows, use R8's optimised resource shrinking. AGP 8.12+ has it behind a `gradle.properties` flag
   (`android.r8.optimizedResourceShrinking=true`; check the exact name in the release notes of the AGP version you
   install), and AGP 9 turns it on by default.
3. `android/gradle.properties` has obsolete experimental flags: `android.experimental.enableNewResourceShrinker=true`
   (the new shrinker is the default since AGP 7), `android.experimental.enableNewNativeBuildSystem`,
   `android.experimental.enableSourceSetPathsMap`, `android.enableAppCompileTimeRClass=false`. Remove them before
   upgrading AGP: newer AGP versions warn about, or reject, removed options.

What resource shrinking can't remove: `base/res/drawable-mdpi-v4` = **7.6 MB**. These are the app's own JS images
(`src/assets/img/*.webp`, bundled by React Native as 1x drawables) and they're all in use. Making them smaller (export
at the size shown) is the only way to reduce this. It also lowers bitmap memory (see `PLAY_CONSOLE_ANDROID_REVIEW.md`
section 4).

---

## 2. Keep rules that switch R8 off for whole libraries (main cause)

From the merged R8 configuration of the latest build (`outputs/mapping/release/configuration.txt`) and `mapping.txt`
(classes whose name stayed the same were kept and not optimised):

| Library (rule source) | Rule | Classes kept as-is |
|------------------------|------|-------------------:|
| `firebase-auth 24.0.1` | `-keep class com.google.android.gms.internal.** { *; }` | **4,582** (all of Play services' internal code, including ML Kit's) |
| Amplify Liveness `1.8.2` / `aws-* 2.29.2` | `-keep class com.amazonaws.** { *; }`, `-keep class com.amplifyframework.** { *; }` | **2,584** (1,416 AWS + 1,168 Amplify) |
| `recaptcha 18.6.1` (through Firebase Auth) | `-keep class com.google.android.recaptcha.** { *; }` and more | 553 |
| AppsFlyer `af-android-sdk-base 7.0.2` / plugin bridge | `-keep class com.appsflyer.sdk_base.** / pluginbridge.** { *; }` | 489 |
| `react-native-iap` (Nitro) | `-keep class com.margelo.nitro.iap.** { *; }` | 458 |
| `react-native-reanimated`, `react-native-worklets` | `-keep class com.facebook.react.fabric.** / turbomodule.** { *; }` | part of 493 `com.facebook` |

Effect: these classes are not shrunk, inlined or renamed. That means more DEX, more code loaded into memory, and
less "optimisation coverage". This is exactly what the Play notice is about. None of these rules come from this app's
`proguard-rules.pro` (which only has `-dontwarn` lines); they come from the libraries.

**What to do**
1. **Firebase**: update the Firebase BoM (`com.google.firebase:firebase-bom:34.6.0` in `android/app/build.gradle`) and
   `@react-native-firebase/*` to the latest versions, rebuild, and check `configuration.txt` again for
   `com.google.android.gms.internal.**`. This one rule alone keeps about 4,600 classes. Firebase Auth is used for
   Google sign-in (`src/screens/SigninScreen/hooks/useLoginFlow.ts`).
2. **Amplify Face Liveness**: update `com.amplifyframework.ui:liveness` and the AWS SDK
   (`aws-android-sdk-* 2.77.0`) to the latest. Check whether newer versions ship narrower rules. If the liveness check
   is used rarely, it could move to a Play Feature Delivery on-demand module, so its code isn't loaded for everyone.
3. **AGP 9** adds a way to ignore a library's own keep rules for chosen dependencies (the `optimization { keepRules … }`
   DSL; see the AGP 9 release notes). With it, the broad rules above can be replaced by narrow ones written in
   `proguard-rules.pro`. Test the replaced libraries well (sign-in, liveness, purchases, attribution).
4. After each step, compare the DEX size in **App bundle explorer** and the share of renamed classes in `mapping.txt`.

---

## 3. "Upgrade your Android Gradle plug-in to version 9.0 or higher"

Current toolchain: **AGP 8.8.2** (effective), Gradle **8.10.2**, Kotlin **2.1.0**, `compileSdk 35`, `targetSdk 36`,
React Native **0.79.2** (built and tested by Meta with AGP 8.8.2, see
`node_modules/react-native/gradle/libs.versions.toml`).

Why not just change the version number:
- AGP 9 needs Gradle 9.x, and it has **built-in Kotlin**: `apply plugin: "org.jetbrains.kotlin.android"` in
  `android/app/build.gradle` and in many libraries clashes with it.
- AGP 9 removes the old DSL this project still uses: `packagingOptions { … }` (now `packaging`), `kotlinOptions { … }`
  (now `kotlin { compilerOptions … }`), `buildToolsVersion`, `project.ext.react = [enableHermes: false]` (already
  unused).
- Every React Native library compiles its own Android module with your AGP. Libraries written for AGP 8 can fail to
  build.

**Recommended path**
1. Now (low risk): fix `compileSdk` to **36** (it should never be lower than `targetSdk 36`), set the root classpath to
   the AGP actually used, or remove the stale `8.3.2` line, update Gradle to the version RN expects, and remove the
   obsolete flags in section 1.3. Optionally move to the newest AGP **8.x** that your RN version supports and turn on
   optimised resource shrinking (section 1.2).
2. Next: upgrade React Native to a release whose template and libraries support **AGP 9**. Check the RN release
   notes / upgrade helper. Then move to AGP 9 together with the RN upgrade, and run full regression tests: sign-in,
   purchases, liveness, chat, notifications, attribution.

---

## 4. Already fixed in the working tree (since the earlier review)

From `git diff HEAD`:
- `android/app/build.gradle`: the Hermes / JSC check is now `if (hermesEnabled.toBoolean())`, so JSC is no longer packed
  next to Hermes. (The 20 Dec bundle has no `libjsc.so`.)
- `package.json`: unused libraries removed (maps, video, lottie, vector-icons, pager-view, tab-view, swipers,
  datetimepicker, drawer, stack, …). None of their classes are in the latest `mapping.txt`.
- `android/gradle.properties`: `android.build.16KB_page_size_alignment_check.disable=true` removed (the 16 KB check
  runs again).

Still to check on the next build: the DEX size after these removals, and the keep-rule work in section 2.

---

## 5. Other points in the same files (not part of this notice)

- `jniLibs { useLegacyPackaging = true }`: native libraries are stored compressed and extracted at install, which uses
  more storage on the phone. With the 16 KB check back on, test whether it's still needed.
- `ndkVersion = "29.0.13113456 rc1"` is a **release candidate** NDK. Use a stable NDK for production builds.
- `signingConfigs.release`: keystore password in plain text, and `release.jks` committed to git (see
  `PLAY_CONSOLE_ANDROID_REVIEW.md` section 8).
- The biggest native libraries in the bundle: `libface_detector_v2_jni.so` 8.5 MB + `libtensorflowlite_jni.so` 4.3 MB
  (ML Kit face detection, bundled model) and `libNitroIap.so` 3.5 MB (per ABI). If face detection is only used during
  sign-up, the **unbundled** ML Kit face detection (downloaded through Play services) would remove about 13 MB per ABI
  and the bundled models in `assets/models_bundled` (about 3.8 MB).

---

## Order of work

1. Check the current release's recommendation in Play Console (resource shrinking is already on in the code).
2. Update the Firebase BoM and `@react-native-firebase/*`, then Amplify / AWS. Rebuild and compare `configuration.txt`,
   `mapping.txt` and the DEX size.
3. Toolchain clean-up: `compileSdk 36`, the stale classpath, obsolete flags, a stable NDK.
4. React Native upgrade, then AGP 9 (with the optimised resource shrinking and keep-rule control it brings).
