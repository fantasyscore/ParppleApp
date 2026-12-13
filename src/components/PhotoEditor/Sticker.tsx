import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Animated, { SharedValue, useAnimatedStyle } from "react-native-reanimated";
import { colors } from "../../theme/colors";
import { AppText, INTER_BOLD, WHITE, fontSize } from "../../common/AppText";
import metrics from "../../assets/Metrics";

export type StickerKind = "mask" | "emoji";

/** Center offset from the canvas center + scale/rotation (radians) */
export interface StickerTransform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

export interface StickerItem {
  id: string;
  kind: StickerKind;
  /** Mask stickers: bundled image source */
  source?: any;
  /** Mask stickers: asset height / width */
  aspect?: number;
  /** Emoji stickers: the character to render */
  emoji?: string;
  /** Where the sticker starts (the live transform is in the editor's shared transforms) */
  initial: StickerTransform;
  z: number;
}

/** Radius of the delete control; the editor uses it to hit-test taps on it */
export const STICKER_DELETE_SIZE = metrics.hp3;

interface StickerProps {
  item: StickerItem;
  baseSize: number;
  canvasWidth: number;
  canvasHeight: number;
  selected: boolean;
  /** Hidden while flattening the canvas so controls never end up in the export */
  showControls: boolean;
  /** Live transforms of every sticker, keyed by id: moved by the editor's gestures on the UI thread */
  transforms: SharedValue<Record<string, StickerTransform>>;
}

/**
 * One sticker (mask or emoji), drawn from its live transform. It takes no touches itself: the editor handles drag,
 * pinch and rotate for the whole photo area (so a small sticker is still easy to move and resize), and works out which
 * sticker or delete control a tap hit.
 */
const Sticker = ({ item, baseSize, canvasWidth, canvasHeight, selected, showControls, transforms }: StickerProps) => {
  const width = baseSize;
  const height = item.kind === "mask" ? baseSize * (item.aspect || 1) : baseSize;

  const animatedStyle = useAnimatedStyle(() => {
    const t = transforms.value[item.id] ?? item.initial;
    return {
      transform: [
        { translateX: t.x },
        { translateY: t.y },
        { scale: t.scale },
        { rotateZ: `${t.rotation}rad` },
      ],
    };
  });

  // Keep the delete control readable regardless of how far the sticker is pinched in or out
  const controlCounterScale = useAnimatedStyle(() => {
    const t = transforms.value[item.id] ?? item.initial;
    return { transform: [{ scale: 1 / t.scale }] };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          left: canvasWidth / 2 - width / 2,
          top: canvasHeight / 2 - height / 2,
          width,
          height,
          zIndex: item.z,
        },
        animatedStyle,
      ]}
    >
      <View style={[StyleSheet.absoluteFillObject, styles.content, selected && showControls && styles.selectedBorder]}>
        {item.kind === "mask" ? (
          <Image source={item.source} style={styles.fill} resizeMode="contain" />
        ) : (
          <Text allowFontScaling={false} style={{ fontSize: baseSize * 0.8, textAlign: "center" }}>
            {item.emoji}
          </Text>
        )}
      </View>
      {selected && showControls && (
        <Animated.View style={[styles.deleteButton, controlCounterScale]}>
          <View style={styles.deleteCircle}>
            <AppText color={WHITE} weight={INTER_BOLD} style={styles.deleteText}>
              ×
            </AppText>
          </View>
        </Animated.View>
      )}
    </Animated.View>
  );
};

export default Sticker;

const styles = StyleSheet.create({
  fill: {
    width: "100%",
    height: "100%",
  },
  content: {
    alignItems: "center",
    justifyContent: "center",
  },
  selectedBorder: {
    borderWidth: 1.5,
    borderColor: colors.white,
    borderStyle: "dashed",
  },
  // Centred on the sticker's top-right corner
  deleteButton: {
    position: "absolute",
    top: -STICKER_DELETE_SIZE / 2,
    right: -STICKER_DELETE_SIZE / 2,
  },
  deleteCircle: {
    width: STICKER_DELETE_SIZE,
    height: STICKER_DELETE_SIZE,
    borderRadius: STICKER_DELETE_SIZE / 2,
    backgroundColor: "red",
    alignItems: "center",
    justifyContent: "center",
  },
  deleteText: {
    fontSize: fontSize(16),
    lineHeight: fontSize(18),
    textAlign: "center",
  },
});
