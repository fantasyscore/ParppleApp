import React from "react";
import { ActivityIndicator, ImageBackground, StyleProp, StyleSheet, TouchableOpacity, ViewStyle } from "react-native";
import metrics from "../../assets/Metrics";
import { AppText, OUTFIT_MEDIUM, SIXTEEN, WHITE } from "../../common/AppText";
import { buttonFrame, buttonFramePeach, buttonPillDark, editProfileButtonBg } from "../../helper/ImageAssets";

const DARK_TEXT = "#1A1A1A";
const CREAM = "#F2EDE7";

interface FrameButtonProps {
  label: string;
  onPress: () => void;
  /** Peach fill with dark text (something is selected); otherwise the dark hand-drawn frame with white text */
  active?: boolean;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  /**
   * The shorter pill of Profile's "Edit profile" button (peach when active, dark otherwise). For two buttons side by
   * side in a popup or sheet: the long frame looks squashed at half width.
   */
  pill?: boolean;
}

/**
 * The hand-drawn "Next" button of the sign-up steps. Dark with a grey outline (cream text) by default,
 * peach (dark text) when active.
 */
const imageFor = (active?: boolean, pill?: boolean) =>
  pill ? (active ? editProfileButtonBg : buttonPillDark) : active ? buttonFramePeach : buttonFrame;

const FrameButton = ({ label, onPress, active, disabled, loading, style, pill }: FrameButtonProps) => (
  <TouchableOpacity activeOpacity={0.8} onPress={onPress} disabled={disabled || loading} style={[styles.button, pill && styles.pillButton, style]}>
    {/* Two ready-coloured images instead of tintColor: on iOS a tinted image can be drawn in the system blue */}
    <ImageBackground source={imageFor(active, pill)} resizeMode="stretch" style={styles.frame}>
      {loading ? (
        <ActivityIndicator color={active ? DARK_TEXT : CREAM} />
      ) : (
        <AppText type={SIXTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={active ? styles.activeText : styles.idleText}>
          {label}
        </AppText>
      )}
    </ImageBackground>
  </TouchableOpacity>
);

export default FrameButton;

const styles = StyleSheet.create({
  button: {
    height: metrics.hp7,
    marginHorizontal: metrics.hp2,
  },
  pillButton: {
    height: metrics.hp6,
  },
  frame: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  idleText: {
    color: CREAM,
  },
  activeText: {
    color: DARK_TEXT,
  },
});
