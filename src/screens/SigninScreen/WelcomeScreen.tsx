import React, { useCallback, useState } from "react";
import { ImageBackground, Platform, StatusBar, StyleSheet, View } from "react-native";
import FastImage from "react-native-fast-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { AppText, OUTFIT_MEDIUM, OUTFIT_REGULAR, PACIFICO_REGULAR, SIXTEEN, TWELVE, WHITE } from "../../common/AppText";
import { TouchableOpacityView } from "../../common/TouchableOpacityView";
import metrics from "../../assets/Metrics";
import { applogo, bottomLayerTall, buttonFrame, buttonFramePeach, googleIcon, welcomeBackground, welcomeIllustration } from "../../helper/ImageAssets";
import { toastAlert } from "../../actions/UploadImageActions";
import { useLoginFlow } from "./hooks/useLoginFlow";
import { useReviewLogin } from "./hooks/useReviewLogin";
import ReviewLoginOverlay from "./components/ReviewLoginOverlay";
import LoginLoadingOverlay from "./components/LoginLoadingOverlay";
import { openWebPage, PARPPLE_LINKS } from "../ProfileScreens/WebPageScreen";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_PHONE_LOGIN_SCREEN } from "../../navigation/routes";

const IS_IOS = Platform.OS === "ios";
const ACCENT = "#E6B7A8";
/** The design's "white": a warm off-white */
const CREAM = "#F2EDE7";
const BUTTON_TEXT_DARK = "#1A1A1A";
/** Colour at the bottom of the background image: the illustration fades into it */
const BOTTOM_COLOR = "#212123";

const AppleIcon = ({ color }: { color: string }) => (
  <Svg width={18} height={20} viewBox="0 0 24 24">
    <Path
      fill={color}
      d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z"
    />
  </Svg>
);

const PhoneIcon = ({ color }: { color: string }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path
      d="M6.6 10.8a15.1 15.1 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11.4 11.4 0 003.6.57 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.57 3.57a1 1 0 01-.25 1l-2.22 2.23z"
      fill={color}
    />
  </Svg>
);

const CheckIcon = () => (
  <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
    <Path d="M4 12.5l5 5L20 6.5" stroke={BUTTON_TEXT_DARK} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

/** A full-width sign-in button on the hand-drawn button frame: peach (main) or, dark with a grey outline (secondary) */
const LoginButton = ({ label, icon, primary, onPress, disabled }: {
  label: string;
  icon: React.ReactNode;
  primary?: boolean;
  onPress: () => void;
  disabled?: boolean;
}) => (
  <TouchableOpacityView onPress={onPress} disabled={disabled} style={styles.button}>
    <ImageBackground
      source={primary ? buttonFramePeach : buttonFrame}
      resizeMode="stretch"
      style={styles.buttonFrame}
    >
      <View style={styles.buttonIcon}>{icon}</View>
      <AppText type={SIXTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={primary ? styles.primaryText : styles.creamText}>
        {label}
      </AppText>
    </ImageBackground>
  </TouchableOpacityView>
);

const WelcomeScreen = () => {
  const insets = useSafeAreaInsets();
  const login = useLoginFlow();
  const reviewLogin = useReviewLogin({ signInWithEmail: login.signInWithEmail, stopLoading: login.stopLoading });
  const [agreed, setAgreed] = useState(true);

  // Every sign-in needs the 18+ / Terms box ticked
  const requireAgreement = useCallback(
    (action: () => void) => () => {
      if (!agreed) {
        toastAlert.showToastError("Please confirm you're 18 or older and agree to the Terms and Privacy Policy");
        return;
      }
      action();
    },
    [agreed]
  );

  const onGooglePress = requireAgreement(login.signInWithGoogle);
  const onApplePress = requireAgreement(login.signInWithApple);
  const onPhonePress = requireAgreement(() => NavigationService.navigate(NAVIGATION_PHONE_LOGIN_SCREEN));

  // Phone first, as the main (peach) button; then Apple (iOS only) and Google as the dark ones. The reviewer login stays
  // behind 5 taps on the logo.

  return (
    <ImageBackground source={welcomeBackground} resizeMode="cover" style={styles.screen}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      <View style={[styles.content, { paddingTop: insets.top + metrics.hp4 }]}>
        <View>
          <FastImage source={applogo} resizeMode="contain" style={styles.logo} />
        </View>
        <AppText type={SIXTEEN} weight={PACIFICO_REGULAR} color={WHITE} style={styles.tagline}>
          Where Secrets Spark Love
        </AppText>

        <View style={styles.illustrationWrap}>
          <FastImage source={welcomeIllustration} resizeMode="contain" style={styles.illustration} />
        </View>
      </View>

      {/* The dark panel with the rough top edge: it covers the bottom of the illustration and holds the buttons */}
      <ImageBackground source={bottomLayerTall} resizeMode="stretch" style={[styles.panel, { paddingBottom: insets.bottom + metrics.hp2 }]}>
        <LoginButton primary label="Continue with Phone" icon={<PhoneIcon color={BUTTON_TEXT_DARK} />} onPress={onPhonePress} disabled={login.loading} />
        {IS_IOS ? (
          <LoginButton label="Continue with Apple" icon={<AppleIcon color={CREAM} />} onPress={onApplePress} disabled={login.loading} />
        ) : null}
        <LoginButton
          label="Continue with Google"
          icon={<FastImage source={googleIcon} resizeMode="contain" style={styles.googleIcon} />}
          onPress={onGooglePress}
          disabled={login.loading}
        />

        <View style={styles.agreeRow}>
          <TouchableOpacityView
            onPress={() => setAgreed((value) => !value)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={[styles.checkbox, agreed && styles.checkboxOn]}
          >
            {agreed ? <CheckIcon /> : null}
          </TouchableOpacityView>
          <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.agreeText}>
            <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.accentText}>
              I'm 18 or older
            </AppText>{" "}
            and I agree to the{" "}
            <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.creamText} onPress={() => openWebPage(PARPPLE_LINKS.terms)}>
              Terms
            </AppText>{" "}
            and{" "}
            <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.creamText} onPress={() => openWebPage(PARPPLE_LINKS.privacy)}>
              Privacy Policy
            </AppText>
            .
          </AppText>
        </View>
      </ImageBackground>

      <ReviewLoginOverlay form={reviewLogin.form} />
      <LoginLoadingOverlay visible={login.loading} />
    </ImageBackground>
  );
};

export default WelcomeScreen;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BOTTOM_COLOR,
  },
  content: {
    flex: 1,
    paddingHorizontal: metrics.hp2,
  },
  logo: {
    height: metrics.hp7,
    width: metrics.hp23,
    alignSelf: "center",
  },
  tagline: {
    color: ACCENT,
    textAlign: "center",
    marginTop: metrics.hp0_5,
  },
  illustrationWrap: {
    flex: 1,
    marginTop: metrics.hp5,
    marginHorizontal: -metrics.hp2,
  },
  // The picture is tall and narrow, so fitting it in the box leaves it thin: it is drawn larger than the box,
  // growing from near its bottom (hidden under the panel) so it gets wider and climbs into the gap above
  illustration: {
    flex: 1,
    width: "100%",
    transform: [{ translateY: metrics.hp2 }, { scale: 1.15 }],
    transformOrigin: "50% 85%",
  },
  // Pulled up over the illustration so its rough edge cuts across the bottom of the picture (as in the design)
  panel: {
    marginTop: -metrics.hp9,
    paddingTop: metrics.hp5,
    paddingHorizontal: metrics.hp2,
  },
  button: {
    height: metrics.hp6_5,
    marginBottom: metrics.hp1,
  },
  buttonFrame: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  creamText: {
    color: CREAM,
  },
  primaryText: {
    color: BUTTON_TEXT_DARK,
  },
  buttonIcon: {
    marginRight: metrics.hp1,
  },
  googleIcon: {
    height: metrics.hp2_5,
    width: metrics.hp2_5,
  },
  agreeRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: metrics.hp1_5,
  },
  checkbox: {
    height: metrics.hp2_5,
    width: metrics.hp2_5,
    borderRadius: metrics.hp0_5,
    borderWidth: 1.5,
    borderColor: CREAM,
    alignItems: "center",
    justifyContent: "center",
    marginRight: metrics.hp1_2,
  },
  checkboxOn: {
    backgroundColor: CREAM,
  },
  agreeText: {
    color: CREAM,
    flex: 1,
    lineHeight: 19,
  },
  accentText: {
    color: ACCENT,
  },
});
