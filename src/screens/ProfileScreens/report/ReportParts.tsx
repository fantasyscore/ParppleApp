import React from "react";
import { ImageBackground, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText, FIFTEEN, OUTFIT_MEDIUM, OUTFIT_SEMI_BOLD, WHITE } from "../../../common/AppText";
import { TouchableOpacityView } from "../../../common/TouchableOpacityView";
import metrics from "../../../assets/Metrics";
import { bottomLayerShort, chatUnreadBg, editProfileButtonBg } from "../../../helper/ImageAssets";

/** Colours of the report screens (dark theme) */
export const REPORT_CREAM = "#F2EDE7";
export const REPORT_MUTED = "#A9A6A8";
export const REPORT_ACCENT = "#E6B7A8";
const DARK_TEXT = "#1B1B1E";

/** One reason to pick: on the dark rounded box, peach with dark text once chosen */
export const ReportOption = ({ title, selected, onPress }: { title: string; selected: boolean; onPress: () => void }) => (
  <TouchableOpacityView onPress={onPress} style={styles.optionTouch}>
    <ImageBackground source={selected ? editProfileButtonBg : chatUnreadBg} resizeMode="stretch" style={styles.option}>
      <AppText type={FIFTEEN} weight={selected ? OUTFIT_SEMI_BOLD : OUTFIT_MEDIUM} color={WHITE} style={{ color: selected ? DARK_TEXT : REPORT_CREAM }}>
        {title}
      </AppText>
    </ImageBackground>
  </TouchableOpacityView>
);

/**
 * The page's button(s) at the bottom of the screen on the same dark wavy layer as Edit Profile / sign-up. It floats
 * over the page, so the page leaves room for it (reportStyles.content's paddingBottom).
 */
export const ReportFooter = ({ children }: { children: React.ReactNode }) => {
  const insets = useSafeAreaInsets();
  return (
    <ImageBackground source={bottomLayerShort} resizeMode="stretch" style={[styles.footer, { paddingBottom: insets.bottom + metrics.hp2 }]}>
      {children}
    </ImageBackground>
  );
};

export const reportStyles = StyleSheet.create({
  // The footer already has the side padding: the button adds no margin of its own (same width as Add Photos' Next)
  footerButton: {
    marginHorizontal: 0,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp2_5,
    // Room for the floating button layer
    paddingBottom: metrics.hp18,
  },
  title: {
    color: REPORT_CREAM,
  },
  accentText: {
    color: REPORT_ACCENT,
    marginTop: metrics.hp1,
    lineHeight: 20,
  },
  mutedText: {
    color: REPORT_MUTED,
    lineHeight: 20,
  },
  options: {
    marginTop: metrics.hp2,
  },
  // Note at the end of a page, on the dark box
  note: {
    marginTop: metrics.hp1_5,
    paddingHorizontal: metrics.hp2,
    paddingVertical: metrics.hp1_8,
  },
});

const styles = StyleSheet.create({
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp5,
  },
  optionTouch: {
    marginBottom: metrics.hp1,
  },
  option: {
    minHeight: metrics.hp6,
    justifyContent: "center",
    paddingHorizontal: metrics.hp2,
    paddingVertical: metrics.hp1_5,
  },
});
