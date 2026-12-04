import React, { memo, useMemo, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  FadeIn,
  FadeOut,
  SharedValue,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { Pressable } from "react-native";
import metrics from "../../../assets/Metrics";
import { AppText, FORTEEN, INTER_MEDIUM, INTER_SEMI_BOLD, THIRTEEN, TWELVE, WHITE } from "../../../common/AppText";
import CloseCross from "../../../common/CloseCross";
import { TouchableOpacityView } from "../../../common/TouchableOpacityView";

const ACCENT = "#E6B7A8";
/** Name / side-bar colour: peach for my own messages, blue for the other person's (as WhatsApp colours names) */
const MY_COLOR = ACCENT;
const OTHER_COLOR = "#7FB9F5";
/** Solid strip behind the reply preview and the message box while replying */
export const REPLY_BAR_BACKGROUND = "#151517";
const authorColor = (mine?: boolean) => (mine ? MY_COLOR : OTHER_COLOR);
/** How far the bubble must be dragged to reply; the reply icon is fully shown there */
const FULL_SWIPE = 56;
/** Past the reply point the bubble still moves, but only a quarter as far as the finger (a soft stop) */
const OVER_DRAG_RESISTANCE = 0.25;
/** Spring back to place: quick, without bouncing past the start */
const RETURN_SPRING = { mass: 0.5, damping: 20, stiffness: 260, overshootClamping: true };

/** What a reply points at: shown above the message box and inside the reply bubble */
export interface ReplyQuote {
  /** "You" or the other person's name */
  name: string;
  /** The quoted text ("Photo" for a photo) */
  text: string;
  /** The quoted message is mine (sets the name / bar colour) */
  mine?: boolean;
}

/** A small reply arrow drawn with views (no icon font / image needed) */
const ReplyArrow = () => (
  <View style={styles.arrow}>
    <View style={styles.arrowHead} />
    <View style={styles.arrowLine} />
  </View>
);

/**
 * The icon that appears on the left while a message is swiped right (WhatsApp style). It grows and fades in with the drag.
 * `translation` is the bubble's offset (a reanimated value from the swipeable).
 */
export const SwipeReplyAction = ({ translation }: { translation: SharedValue<number> }) => {
  const animatedStyle = useAnimatedStyle(() => {
    const drag = Math.max(0, translation.value);
    return {
      opacity: interpolate(drag, [0, FULL_SWIPE * 0.5, FULL_SWIPE], [0, 0.6, 1], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(drag, [0, FULL_SWIPE], [0.4, 1], Extrapolation.CLAMP) }],
    };
  });
  return (
    <View style={styles.actionContainer}>
      <Animated.View style={[styles.actionCircle, animatedStyle]}>
        <ReplyArrow />
      </Animated.View>
    </View>
  );
};

/**
 * Swipe a message right to reply (WhatsApp style). The row follows the finger, slows down past the reply point and
 * springs back on release in one smooth move; the reply starts on release if it was dragged far enough. Runs on the UI
 * thread. Only right drags start it: vertical movement is left to the list, so scrolling is not affected.
 */
export const SwipeToReplyRow = ({
  enabled,
  onReply,
  children,
  messageId,
  highlightId,
  highlight,
}: {
  enabled: boolean;
  onReply: () => void;
  children: React.ReactNode;
  /** This row's message id, and the jump-to-message highlight (see useMessageHighlight) */
  messageId: string;
  highlightId: SharedValue<string>;
  highlight: SharedValue<number>;
}) => {
  const translateX = useSharedValue(0);
  const armed = useSharedValue(false);

  // The gesture is built once per row; it reaches the latest reply handler through this ref
  const onReplyRef = useRef(onReply);
  onReplyRef.current = onReply;
  const fireReply = useRef(() => onReplyRef.current()).current;

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .activeOffsetX(12)
        .failOffsetX(-12)
        .failOffsetY([-12, 12])
        .onUpdate((event) => {
          "worklet";
          const x = Math.max(0, event.translationX);
          translateX.value = x <= FULL_SWIPE ? x : FULL_SWIPE + (x - FULL_SWIPE) * OVER_DRAG_RESISTANCE;
          armed.value = x >= FULL_SWIPE;
        })
        .onEnd(() => {
          "worklet";
          if (armed.value) runOnJS(fireReply)();
        })
        .onFinalize(() => {
          "worklet";
          armed.value = false;
          translateX.value = withSpring(0, RETURN_SPRING);
        }),
    [enabled, translateX, armed, fireReply]
  );

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: translateX.value }] }));
  // Tapping a reply's quote jumps to the original message, and its row flashes for a moment (as in WhatsApp)
  const highlightStyle = useAnimatedStyle(() => ({ opacity: highlightId.value === messageId ? highlight.value : 0 }));

  return (
    <GestureDetector gesture={pan}>
      <View>
        <Animated.View pointerEvents="none" style={[styles.rowHighlight, highlightStyle]} />
        <View pointerEvents="none" style={styles.actionSlot}>
          <SwipeReplyAction translation={translateX} />
        </View>
        <Animated.View style={rowStyle}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
};

/** The quoted message shown at the top of a bubble that is a reply */
export const BubbleReplyQuote = memo(({ quote, onPress }: { quote: ReplyQuote; onPress?: () => void }) => (
  <Pressable onPress={onPress} style={({ pressed }) => [styles.bubbleQuote, { borderLeftColor: authorColor(quote.mine) }, pressed && styles.bubbleQuotePressed]}>
    <AppText type={TWELVE} weight={INTER_SEMI_BOLD} color={WHITE} style={[styles.quoteName, { color: authorColor(quote.mine) }]} numberOfLines={1}>
      {quote.name}
    </AppText>
    <AppText type={TWELVE} weight={INTER_MEDIUM} color={WHITE} style={styles.quoteText} numberOfLines={2}>
      {quote.text}
    </AppText>
  </Pressable>
));

/**
 * Shown right above the message box while replying (WhatsApp style): a full-width strip with a coloured side bar,
 * the author's name and one line of the quoted text. The round cross cancels the reply.
 */
export const ReplyPreviewBar = memo(({ quote, onClose }: { quote: ReplyQuote; onClose: () => void }) => (
  <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={styles.preview}>
    <View style={[styles.previewSideBar, { backgroundColor: authorColor(quote.mine) }]} />
    <View style={styles.previewBody}>
      <AppText type={FORTEEN} weight={INTER_SEMI_BOLD} color={WHITE} style={{ color: authorColor(quote.mine) }} numberOfLines={1}>
        {quote.name}
      </AppText>
      <AppText type={THIRTEEN} weight={INTER_MEDIUM} color={WHITE} style={styles.previewText} numberOfLines={1}>
        {quote.text}
      </AppText>
    </View>
    <TouchableOpacityView onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={styles.previewClose}>
      <CloseCross size={metrics.hp1_4} color="#FFFFFF" thickness={1.8} />
    </TouchableOpacityView>
  </Animated.View>
));

const styles = StyleSheet.create({
  // The reply icon sits behind the row on the left, revealed as the row moves right
  actionSlot: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    justifyContent: "center",
  },
  actionContainer: {
    width: metrics.hp6,
    justifyContent: "center",
    alignItems: "center",
  },
  actionCircle: {
    height: metrics.hp3_5,
    width: metrics.hp3_5,
    borderRadius: metrics.hp3_5 / 2,
    backgroundColor: "#2A2A2D",
    alignItems: "center",
    justifyContent: "center",
  },
  // Arrow pointing left with a tail curving up-right (the usual "reply" glyph)
  arrow: {
    width: 14,
    height: 10,
  },
  arrowHead: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderTopColor: "transparent",
    borderBottomWidth: 5,
    borderBottomColor: "transparent",
    borderRightWidth: 6,
    borderRightColor: ACCENT,
  },
  arrowLine: {
    position: "absolute",
    top: 3,
    left: 5,
    width: 9,
    height: 6,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderTopColor: ACCENT,
    borderRightColor: ACCENT,
    borderTopRightRadius: 5,
  },
  // A darker rounded block at the top of the bubble, with the author's colour as a side bar
  bubbleQuote: {
    borderLeftWidth: 4,
    borderRadius: metrics.hp1,
    backgroundColor: "rgba(0,0,0,0.25)",
    paddingHorizontal: metrics.hp1_2,
    paddingVertical: metrics.hp0_8,
    marginHorizontal: metrics.hp0_5,
    marginTop: metrics.hp0_5,
    marginBottom: metrics.hp0_3,
    minWidth: metrics.hp20,
  },
  bubbleQuotePressed: {
    opacity: 0.7,
  },
  // Full-width tint over the row of the message a reply points at, flashed when jumping to it
  rowHighlight: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(230,183,168,0.22)",
  },
  quoteName: {
    marginBottom: 3,
  },
  quoteText: {
    opacity: 0.85,
  },
  // Full width, edge to edge (the message box area has side padding, cancelled here)
  preview: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: REPLY_BAR_BACKGROUND,
    marginHorizontal: -metrics.hp2,
    paddingVertical: metrics.hp1_2,
    paddingRight: metrics.hp2,
    marginBottom: metrics.hp1,
  },
  previewSideBar: {
    alignSelf: "stretch",
    width: 4,
    marginRight: metrics.hp1_5,
  },
  previewBody: {
    flex: 1,
  },
  previewText: {
    marginTop: 3,
  },
  // Round outlined cross, like WhatsApp
  previewClose: {
    height: metrics.hp3_5,
    width: metrics.hp3_5,
    borderRadius: metrics.hp3_5 / 2,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: metrics.hp1,
  },
});
