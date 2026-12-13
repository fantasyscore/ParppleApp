import React, { useEffect, useState } from "react";
import { ImageBackground, Keyboard, Platform, StatusBar, StyleSheet, TouchableOpacity, View } from "react-native";
import { KeyboardAwareScrollView, useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Reanimated, { useAnimatedStyle } from "react-native-reanimated";
import FastImage from "react-native-fast-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import metrics from "../../../assets/Metrics";
import { AppText, FIFTEEN, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, PACIFICO_REGULAR, PLAYFAIR_BOLD, SIXTEEN, THIRTEEN, TWENTY_FOUR, WHITE } from "../../../common/AppText";
import FrameButton from "../../../components/Onboarding/FrameButton";
import { applogo, bottomLayerShort, chatBackIcon, welcomeBackground } from "../../../helper/ImageAssets";
import NavigationService from "../../../navigation/NavigationService";

export const CREAM = "#F2EDE7";
export const SUBTEXT = "#B5ADA6";
export const LABEL = "#847C76";

interface EmailAuthLayoutProps {
  title: string;
  subtitle: React.ReactNode;
  children: React.ReactNode;
  /** Small note just above the bottom panel */
  footnote?: string;
  buttonLabel: string;
  buttonActive: boolean;
  onButtonPress: () => void;
  /** Spinner on the button while the step's request runs */
  buttonLoading?: boolean;
}

/**
 * Shared look of the email sign-in steps: the sign-up background, logo, tagline, a title and a line of text, the step's
 * own fields, and the Next button on the wavy bottom panel (dark until the step is filled in, then peach).
 */
const EmailAuthLayout = ({ title, subtitle, children, footnote, buttonLabel, buttonActive, onButtonPress, buttonLoading }: EmailAuthLayoutProps) => {
  const insets = useSafeAreaInsets();
  // The footnote stays at the bottom of the screen: while the keyboard is open it is left behind it (not lifted with
  // the Next button)
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  // Height of the bottom panel (Next button): the focused field is kept above it, not just above the keyboard
  const [panelHeight, setPanelHeight] = useState(0);
  // The Next panel rides on the keyboard. Its bottom padding (safe area) goes behind the keyboard, so it rises by the
  // keyboard height minus that padding. Worked out from the keyboard's real height only (0 when it's closed), so the
  // button is always back in place once the keyboard is gone, even when it was opened by autoFocus during the screen
  // transition (KeyboardStickyView's open/closed offset could stay "open" there and leave the button too low).
  const { height: keyboardHeight } = useReanimatedKeyboardAnimation();
  const bottomInset = insets.bottom;
  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.min(0, keyboardHeight.value + bottomInset) }],
  }), [bottomInset]);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return (
    <ImageBackground source={welcomeBackground} resizeMode="cover" style={styles.screen}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      {/* Scrolls the focused field into view above the keyboard and the Next panel that rides on top of it */}
      <KeyboardAwareScrollView
        style={styles.flex}
        bottomOffset={panelHeight + metrics.hp2}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + metrics.hp4 }]}
      >
          <TouchableOpacity
            onPress={() => NavigationService.goBack()}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={[styles.back, { top: insets.top + metrics.hp1 }]}
          >
            <FastImage source={chatBackIcon} resizeMode="contain" style={styles.backIcon} />
          </TouchableOpacity>
          <FastImage source={applogo} resizeMode="contain" style={styles.logo} />
          <AppText type={SIXTEEN} weight={PACIFICO_REGULAR} color={WHITE} style={styles.tagline}>
            Where Secrets Spark Love
          </AppText>
          <AppText type={TWENTY_FOUR} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
            {title}
          </AppText>
          <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.subtitle}>
            {subtitle}
          </AppText>
          <View style={styles.fields}>{children}</View>
      </KeyboardAwareScrollView>
      {footnote && !keyboardOpen ? (
        <AppText type={THIRTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.footnote}>
          {footnote}
        </AppText>
      ) : null}
      {/* Moves up with the keyboard, frame by frame */}
      <Reanimated.View style={panelStyle}>
        <ImageBackground
          source={bottomLayerShort}
          resizeMode="stretch"
          onLayout={(event) => setPanelHeight(event.nativeEvent.layout.height)}
          style={[styles.panel, { paddingBottom: insets.bottom + metrics.hp2 }]}
        >
          <FrameButton label={buttonLabel} active={buttonActive} onPress={onButtonPress} loading={buttonLoading} />
        </ImageBackground>
      </Reanimated.View>
    </ImageBackground>
  );
};

export default EmailAuthLayout;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#212123",
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: metrics.hp2_5,
    paddingBottom: metrics.hp3,
  },
  back: {
    position: "absolute",
    left: metrics.hp2,
    zIndex: 5,
  },
  backIcon: {
    height: metrics.hp3,
    width: metrics.hp3,
  },
  logo: {
    height: metrics.hp7,
    width: metrics.hp23,
    alignSelf: "center",
  },
  tagline: {
    color: "#E6B7A8",
    textAlign: "center",
    marginTop: metrics.hp0_5,
  },
  title: {
    color: CREAM,
    textAlign: "center",
    marginTop: metrics.hp3,
  },
  subtitle: {
    color: SUBTEXT,
    textAlign: "center",
    lineHeight: 22,
    marginTop: metrics.hp1,
  },
  fields: {
    marginTop: metrics.hp4,
  },
  footnote: {
    color: "#8A8789",
    textAlign: "center",
    paddingHorizontal: metrics.hp3,
    marginBottom: metrics.hp1,
  },
  panel: {
    paddingTop: metrics.hp5,
  },
});
