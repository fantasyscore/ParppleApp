# Review: recent (uncommitted) changes

Scope: `git diff HEAD` plus the new untracked files:
- **Voice messages in chat:** new `src/screens/ChatScreens/voice/*` (`voiceAudio.ts`, `useVoiceRecorder.ts`,
  `useHoldToRecord.ts`, `useVoiceMessages.ts`, `sentVoiceCache.ts`, `VoiceParts.tsx`), plus changes in
  `TakingScreen.tsx`, `ChatInputBar.tsx`, `viewOnce/outgoingPhotos.ts`, `viewOnce/useViewOncePhotos.ts`,
  `authSlice.ts`, the Android manifest (`RECORD_AUDIO`), the iOS Podfile (`Microphone`), and `react-native-nitro-sound 0.2.15`.
- **Settings → My Feedback:** new `MyFeedbackScreen.tsx`, the route, `myFeedbackAPI`, the Settings row.
- `src/config/config.ts`.

**No code was changed.** I also read the native parts of `react-native-nitro-sound` that the voice code relies on
(Android `Sound.kt`, iOS `Sound.swift`).

## Findings

| # | Severity | File | Line | Problem |
|---|----------|------|------|---------|
| 1 | important | src/config/config.ts | 8 | The app points at the **staging server over plain HTTP** (`http://13.201.74.29/`) |
| 2 | important | src/screens/ChatScreens/voice/useVoiceMessages.ts | 173-200 | A received voice message is **lost for good** if its download fails or the link arrives late |
| 3 | important | voice/ (whole feature), Play / App Store declarations | n/a | Voice messages can't be reported, disappear after one listen, and the store privacy declarations need updating |
| 4 | nit | src/screens/ChatScreens/viewOnce/outgoingPhotos.ts | 224 | `durationSeconds` is sent with a decimal ("3.4"); the server's 1-300 check may expect a whole number |
| 5 | nit | src/screens/ChatScreens/voice/useVoiceRecorder.ts | (effects) | A locked recording keeps the microphone on when the user opens another screen from the chat |
| 6 | nit | src/screens/ChatScreens/voice/sentVoiceCache.ts | 9-10 | Sent recordings stay after logout, in `Documents` (included in iCloud backups) |
| 7 | nit | src/screens/ChatScreens/voice/VoiceParts.tsx | 221-225 | Comments and captions describe "Played" / "Expired" bubbles that the code always removes |
| 8 | nit | src/screens/ProfileScreens/MyFeedbackScreen.tsx | 152 | A failed next page is never tried again and shows nothing |
| 9 | nit | useVoiceMessages.ts / useViewOncePhotos.ts | handleError | One `error` without a `messageId` is handled by both the photo and the voice code |

---

### 1. The app points at the staging server over plain HTTP (important)

**File:** `src/config/config.ts:5-10`

```ts
ENVIRONMENT: `Staging`,
 BASE_URL: `http://13.201.74.29/`,
// BASE_URL: `https://api.parpple.com/`,
```

Production (`https://api.parpple.com/`) is commented out. A release built from this tree sends **every API call and
the chat socket** to the staging IP over **unencrypted HTTP** (tokens, chats, photos, voice messages). Android allows it
(`usesCleartextTraffic="true"`), and iOS has an ATS exception for that IP in `Info.plist`.

**Fix:** switch back to `https://api.parpple.com/` before any release build. Better: choose it per build
(`__DEV__`, or the existing `src/config/production` / `staging` folders) so it can't be shipped by accident.

### 2. A received voice message is lost for good if its download fails or the link arrives late (important)

**File:** `src/screens/ChatScreens/voice/useVoiceMessages.ts:173-200` (`handleMediaUrl`), `OPEN_TIMEOUT_MS` (line 22)

Order of events on a tap: `open_media` → the server answers `media_url` (and counts the message as **opened**) →
`setVoiceStatus(id, 'opened')` → **one** `downloadVoiceFile` attempt → play. If the download fails (a weak network,
a timeout), the code stops and shows "Couldn't play the voice message.". The bubble is now "Played", can't be tapped
again (`canPlayReceived` needs `unopened`), and the server won't give another link. The message is gone **without
ever being heard**. The same happens when `media_url` arrives after the 20s `OPEN_TIMEOUT_MS`: `openingIdRef` was
already cleared, so the link is ignored, but the server has counted it as opened.

**Fix:**
- In the app: retry the download (2-3 times, within the link's 60s) before giving up, and don't ignore a late
  `media_url`; if the bubble still exists, play it.
- On the server: count a voice message as opened only when the app confirms playback has started (or allow a new link
  for a message that was never played), so a network failure doesn't consume it.

### 3. Voice messages can't be reported, and the store declarations need updating (important)

- **Reporting:** a long press on a **received** voice bubble does nothing (`onLongPress` only for `isMine`), and after
  one listen the message and its file are gone on both phones. A user who gets an abusive or sexual voice message has
  nothing to report, and moderators have nothing to check. Play's user-generated-content policy (and its Child Safety
  Standards, which this app already handles with Help & Feedback) expects in-app reporting of objectionable content.
  The text contact-details check (`checkBio` / `ContactShareWarning`) also doesn't apply to voice: a phone number can
  simply be said.
  **Fix:** add "Report" on received voice bubbles (before and after playing) that sends the `messageId` so the server
  keeps the audio for review, and consider keeping reported or flagged audio on the server after "listen once".
- **Store declarations:** recordings are uploaded to the server. Update Google Play **Data safety** (Audio → "Voice or
  sound recordings": collected, purpose, retention), the App Store **App Privacy** answers, and the privacy policy.
  The iOS `NSMicrophoneUsageDescription` only mentions "face liveness verification and media recording". Mention
  voice messages in chat, or App Review may question the purpose.

### 4. `durationSeconds` is sent with a decimal (nit)

**File:** `src/screens/ChatScreens/viewOnce/outgoingPhotos.ts:224` (with `useVoiceRecorder.ts:178`)

`finish()` passes `Math.round(duration * 10) / 10` (for example 3.4), and the form field is
`String(Math.max(1, Math.min(300, 3.4)))` = `"3.4"`. If the backend validates a whole number of seconds, every upload
fails ("Couldn't send the voice message"). **Fix:** send `Math.round(...)` (at least 1), or confirm with the backend.

### 5. A locked recording keeps the microphone on when the user opens another screen (nit)

**File:** `src/screens/ChatScreens/voice/useVoiceRecorder.ts` (the AppState / unmount effect)

A recording is cancelled when the app goes to the background or when the chat **unmounts**. Opening another screen on
top of the chat (the other person's profile from the header, the report flow) only **blurs** the chat. A locked
recording then keeps running, with the microphone on, while the user is on another screen, until it auto-sends at 60s.
**Fix:** cancel (or pause) on blur too (`navigation.addListener('blur', ...)` in TakingScreen, passed to the recorder).

### 6. Sent recordings stay after logout, in `Documents` (nit)

**File:** `src/screens/ChatScreens/voice/sentVoiceCache.ts:9-10`

The sender's copies go to `DocumentDirectoryPath/voice-sent`, listed in AsyncStorage `@parpple_sent_voice_messages`,
and are kept for 14 days. Nothing clears them on logout (`clearChatHistoryCache` / `endSession`), so the next account on
the phone inherits the files. On iOS, `Documents` is included in iCloud backups, which doesn't fit "listen once".
**Fix:** clear the cache on logout, and store the copies under `Library/Caches` or `Application Support` with
"exclude from backup".

### 7. Comments and captions describe "Played" / "Expired" bubbles that the code always removes (nit)

**File:** `src/screens/ChatScreens/voice/VoiceParts.tsx:221-225` (and the captions)

The comment says the sender "sees whether the other person has played it" and that "A received one that was played or
has expired stays in the chat, greyed out". But:
- `useViewOncePhotos.updateOrRemove` (on `media_opened` / expired) removes it from the sender's chat;
- the history transform in `TakingScreen` filters every opened or expired voice message out;
- `removeVoice` removes the receiver's copy after playing.

So the "Played" / "Expired" captions and the `used` (greyed) style only show for a moment. **Fix:** decide which
behaviour is wanted, and make the comments and captions match it.

### 8. A failed next page is never tried again (nit)

**File:** `src/screens/ProfileScreens/MyFeedbackScreen.tsx:152`

When page 2+ fails, `loadFailed` is set, but with items on screen nothing is shown, and `hasNextPage` stays `true`.
FlatList calls `onEndReached` only once per content length, so the next page is never asked for again until a
pull-to-refresh. **Fix:** show a small "Couldn't load more · Retry" footer, or retry once after a short delay.

### 9. One `error` without a `messageId` is handled by both the photo and the voice code (nit)

**Files:** `voice/useVoiceMessages.ts` (`handleError`), `viewOnce/useViewOncePhotos.ts` (`handleError`)

Both listen to the socket's `error` with `event: 'open_media'`. Each one only skips the error when it carries a
**different** `messageId`. An error **without** a `messageId`, while a photo and a voice message are both being opened,
closes the photo viewer **and** stops the voice message. **Fix:** have the server always include the `messageId`, or
route the error to whichever item was opened most recently.

---

## Checked, nothing found

- **Recording path / URI:** nitro-sound accepts plain paths on both platforms (`URL(fileURLWithPath:)` on iOS, `File` on
  Android), and `stopRecorder` returns a `file://` URI. That URI is what the multipart upload needs, and it's what's
  passed on.
- **iOS audio session:** recording uses `playAndRecord` with `.defaultToSpeaker`, and playback switches to `.playback`.
  Voice messages don't end up on the earpiece.
- **Sending:** voice messages reuse the photo queue (`sendChain` keeps the order). Confirmation is now matched **per
  kind** (`awaiting.findIndex(kind)`), so a photo and a voice message sent together don't swap confirmations.
  `handleTextMessageSent` ignores `audio`.
- **Hold to record** (`useHoldToRecord`): the gesture runs on the UI thread. Cancel, lock, send and a system cancel
  (permission dialog, call) all end in the right state. The recorder auto-stopping at 60s resets the button.
- **Playback state** lives outside React (`useSyncExternalStore`): only the bubble that plays re-renders. Starting a
  recording stops playback.
- A voice message that is playing isn't removed by the history merge or by `media_opened` on the listener's own phone
  (`isVoiceActive`).
- **Chat list preview:** `authSlice.isPhotoMessage` now treats audio like a photo for the last-message override.
- **Manifest:** `RECORD_AUDIO` is requested only when the microphone is used.
  `WRITE_EXTERNAL_STORAGE ... tools:replace="android:maxSdkVersion"` keeps maxSdk 29.
- **My Feedback:** reloads on focus, ignores answers from older requests, removes duplicate rows across pages, and the
  empty and error states work.
