import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, StyleSheet, TextInput, View } from "react-native";
import FastImage from "react-native-fast-image";
import metrics from "../../../assets/Metrics";
import { colors } from "../../../theme/colors";
import { fontSize } from "../../../common/AppText";
import { interMedium } from "../../../theme/typography";
import { TouchableOpacityView } from "../../../common/TouchableOpacityView";
import { addPhotoIcon, chatSendButton } from "../../../helper/ImageAssets";
import { ContactType, detectContactInfo } from "../../../utils/contactDetection";
import { checkBio } from '../../../utils/bioContactFilter';
import { logCustomEvent } from "../../../services/analyticsService";
import ContactShareWarning from "./ContactShareWarning";
import { REPLY_BAR_BACKGROUND, ReplyPreviewBar, ReplyQuote } from "./ReplyParts";
import { RecordingPill, VoiceHoldButton } from '../voice/VoiceParts';
import { useVoiceRecorder } from '../voice/useVoiceRecorder';
import { useHoldToRecord } from '../voice/useHoldToRecord';

// One line when empty, then it grows line by line up to three lines and scrolls inside the box after that. Equal-ish top and
// bottom padding plus an explicit line height keep the placeholder / text vertically centred on both platforms; a little
// more padding below than above lifts the text slightly.
const INPUT_LINE_HEIGHT = fontSize(16);
const INPUT_PADDING_TOP = metrics.hp0_8;
const INPUT_PADDING_BOTTOM = metrics.hp0_8;
/** After this long without typing, the other user stops seeing "typing..." */
const TYPING_IDLE_MS = 2000;
/** The "message not sent" popup fades out in about this long; the keyboard comes back for editing after it */
const WARNING_FADE_MS = 300;

interface ChatInputBarProps {
  /** Called with the trimmed text when the user taps send */
  onSendText: (text: string) => void;
  /** Called only when typing starts or stops (not on every key) */
  onTypingChange: (isTyping: boolean) => void;
  onPhotoPress: () => void;
  /**
   * My last few text messages in this chat, newest first. Lets the contact check catch a number sent in pieces over
   * several messages. Read only on send, so it never costs anything while typing.
   */
  getRecentTexts?: () => string[];
  /** The message being replied to (swipe right on a message); shown above the box until sent or cancelled */
  replyTo?: (ReplyQuote & { id: string | number }) | null;
  onClearReply?: () => void;
  /**
   * A recorded voice message (see voice/). When given, an empty box shows a microphone instead of the send button:
   * hold to record, release to send, slide left to cancel, slide up to lock (as in WhatsApp). Not while replying: a
   * voice message is sent on its own, never as a reply.
   */
  onSendVoice?: (fileUri: string, durationSeconds: number) => void;
  /**
   * Room left under the box for the system navigation bar (3-button navigation is tall; the app draws under it).
   * KeyboardInsetView lifts the chat by the keyboard minus this, so with the keyboard open there is no gap.
   */
  bottomInset?: number;
}

/**
 * The message box. It owns the text being typed, so a key press re-renders only this small component and never the
 * message list above it (that re-render of the whole chat on every key was the typing lag).
 */
const NO_VOICE = () => undefined;

const ChatInputBar = ({ onSendText, onTypingChange, onPhotoPress, getRecentTexts, replyTo, onClearReply, onSendVoice, bottomInset = 0 }: ChatInputBarProps) => {
  const [text, setText] = useState("");
  // The box's text right now. Two quick taps on send both ran before the box re-rendered empty, so both read the same
  // text from the render and the message went twice; the second tap reads this and finds it empty.
  const textRef = useRef('');
  // What the contact check found in the blocked message (null = popup not showing)
  const [warningTypes, setWarningTypes] = useState<ContactType[] | null>(null);
  const inputRef = useRef<TextInput>(null);
  // Voice message: recorded here while the microphone is held (or locked), handed to the chat once finished
  const recorder = useVoiceRecorder(onSendVoice ?? NO_VOICE);
  const hold = useHoldToRecord(recorder);
  const isRecording = recorder.phase !== 'idle' || hold.mode !== 'idle';
  // The text box stays underneath while recording (so an open keyboard stays open): typing then does nothing
  const isRecordingRef = useRef(false);
  isRecordingRef.current = isRecording;
  const refocusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setTyping = useCallback(
    (typing: boolean) => {
      if (isTypingRef.current === typing) return;
      isTypingRef.current = typing;
      onTypingChange(typing);
    },
    [onTypingChange]
  );

  const clearIdleTimer = () => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  };

  const onChangeText = useCallback(
    (value: string) => {
      if (isRecordingRef.current) {
        return;
      }
      textRef.current = value;
      setText(value);
      clearIdleTimer();
      if (value.length === 0) {
        setTyping(false);
        return;
      }
      setTyping(true);
      idleTimerRef.current = setTimeout(() => setTyping(false), TYPING_IDLE_MS);
    },
    [setTyping]
  );

  const stopTyping = useCallback(() => {
    clearIdleTimer();
    setTyping(false);
  }, [setTyping]);

  const sendNow = useCallback(
    (trimmed: string) => {
      stopTyping();
      textRef.current = '';
      setText("");
      onSendText(trimmed);
    },
    [stopTyping, onSendText]
  );

  const send = useCallback(() => {
    const trimmed = textRef.current.trim();
    if (trimmed.length === 0 || warningTypes) return;
    // Personal contact details can't be sent: show why, and keep the text in the box so it can be edited.
    // A phone number (also sent in pieces over several messages) or a UPI id...
    const detection = detectContactInfo(trimmed, getRecentTexts?.() ?? []);
    const types: ContactType[] = [...detection.types];
    // ...and, with the same check as the bio, Telegram / WhatsApp / Instagram IDs or links, @usernames and numbers
    // written in words or Hindi (a message that only hints at them, "review", is sent)
    const bio = checkBio(trimmed);
    if (bio.result === 'block') {
      if (bio.found.includes('number') && !types.includes('phone')) {
        types.push('phone');
      }
      if (bio.found.some((found) => found !== 'number')) {
        types.push('social');
      }
    }
    if (types.length > 0) {
      stopTyping();
      Keyboard.dismiss();
      setWarningTypes(types);
      logCustomEvent("contact_share_blocked", { types: types.join(",") });
      return;
    }
    sendNow(trimmed);
  }, [warningTypes, getRecentTexts, stopTyping, sendNow]);

  const closeWarning = useCallback(() => {
    setWarningTypes(null);
    // Back to the message box to edit, once the popup has faded out
    if (refocusTimerRef.current) clearTimeout(refocusTimerRef.current);
    refocusTimerRef.current = setTimeout(() => inputRef.current?.focus(), WARNING_FADE_MS);
  }, []);

  // Swiping a message to reply opens the keyboard, ready to type the answer (as WhatsApp does)
  const replyId = replyTo?.id;
  useEffect(() => {
    if (replyId !== undefined && replyId !== null) inputRef.current?.focus();
  }, [replyId]);

  // Leaving the chat must not leave "typing..." showing on the other side
  useEffect(
    () => () => {
      clearIdleTimer();
      if (refocusTimerRef.current) clearTimeout(refocusTimerRef.current);
      if (isTypingRef.current) onTypingChange(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  return (
    // While replying, the preview sits right on top of the box and the whole area turns solid (as in WhatsApp)
    <View style={[styles.inputContainer, replyTo && onClearReply ? styles.inputContainerReplying : null, { paddingBottom: metrics.hp3 + bottomInset }]}>
      {replyTo && onClearReply ? <ReplyPreviewBar quote={replyTo} onClose={onClearReply} /> : null}
      <View style={styles.inputRow}>
      <View style={styles.inputContainerType}>
        <TextInput
          ref={inputRef}
          style={styles.textInput}
          value={text}
          onChangeText={onChangeText}
          onBlur={stopTyping}
          placeholder="Message..."
          // Grey while empty; typed text stays white (see textInput)
          placeholderTextColor="#6E7380"
          multiline
        />
        {/* View-once photo: pick, upload, send */}
        <TouchableOpacityView activeOpacity={0.7} onPress={onPhotoPress} style={styles.photoButton}>
          <FastImage source={addPhotoIcon} resizeMode="contain" style={styles.photoIcon} />
        </TouchableOpacityView>
      </View>
      {isRecording ? (
        <View style={styles.recordingPlace}>
          <RecordingPill seconds={recorder.seconds} locked={hold.mode === 'locked'} onCancel={hold.cancelLocked} dragX={hold.dragX} />
        </View>
      ) : null}
      {/* Empty box (and not replying): the microphone, held to record. It stays the same button while recording. */}
      {onSendVoice && !replyTo && (isRecording || text.trim().length === 0) ? (
        <VoiceHoldButton mode={hold.mode} gesture={hold.gesture} press={hold.press} dragX={hold.dragX} dragY={hold.dragY} />
      ) : (
        <TouchableOpacityView
          style={styles.sendButton}
          onPress={isRecording ? recorder.finish : send}
          disabled={recorder.phase === 'starting'}
        >
          <FastImage source={chatSendButton} resizeMode="contain" style={styles.sendIcon} />
        </TouchableOpacityView>
      )}
      </View>
      <ContactShareWarning
        visible={warningTypes !== null}
        types={warningTypes || []}
        onClose={closeWarning}
      />
    </View>
  );
};

export default memo(ChatInputBar);

const styles = StyleSheet.create({
  // flex-end: when the text grows to several lines, the send button stays at the bottom next to the last line
  inputContainer: {
    paddingHorizontal: metrics.hp2,
    backgroundColor: colors.transparent,
    paddingVertical: metrics.hp3,
  },
  inputContainerReplying: {
    paddingTop: 0,
    backgroundColor: REPLY_BAR_BACKGROUND,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
  },
  // Over the text box while a voice message is recorded (same place and size: the row's left 85%, above its margin)
  recordingPlace: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: metrics.hp1,
    width: '85%',
  },
  // A smaller radius than a full pill: still a pill for one line, and a rounded box (not clipped) for several
  inputContainerType: {
    borderRadius: metrics.hp3,
    paddingHorizontal: metrics.hp1,
    alignItems: "center",
    justifyContent: "space-between",
    flexDirection: "row",
    minHeight: metrics.hp5_5,
    paddingVertical: metrics.hp0_5,
    backgroundColor: "#1F272A",
    marginBottom: metrics.hp1,
    width: "85%",
  },
  textInput: {
    lineHeight: INPUT_LINE_HEIGHT,
    maxHeight: INPUT_LINE_HEIGHT * 3 + INPUT_PADDING_TOP + INPUT_PADDING_BOTTOM,
    paddingTop: INPUT_PADDING_TOP,
    paddingBottom: INPUT_PADDING_BOTTOM,
    fontSize: fontSize(12),
    flex: 1,
    fontFamily: interMedium,
    marginLeft: metrics.hp1,
    textAlignVertical: "center",
    color: colors.white,
  },
  photoButton: {
    height: metrics.hp4,
    width: metrics.hp4,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
  },
  photoIcon: {
    height: metrics.hp3,
    width: metrics.hp3,
    tintColor: colors.white,
    transform:[{rotate:"45deg"}]
  },
  sendButton: {
    marginLeft: 6,
    height: metrics.hp5_5,
    width: metrics.hp5_5,
    marginBottom: metrics.hp1,
  },
  sendIcon: {
    height: metrics.hp5_5,
    width: metrics.hp5_5,
  },
});
