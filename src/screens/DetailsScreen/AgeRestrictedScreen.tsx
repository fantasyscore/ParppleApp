import React, { useState } from "react";
import { BackHandler, ImageBackground, Linking, StatusBar, StyleSheet, View } from "react-native";
import FastImage from "react-native-fast-image";
import { useFocusEffect } from "@react-navigation/native";
import { useDispatch } from "react-redux";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import metrics from "../../assets/Metrics";
import { AppText, FIFTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, PACIFICO_REGULAR, PLAYFAIR_BOLD, SIXTEEN, TWENTY_FOUR, WHITE } from "../../common/AppText";
import FrameButton from "../../components/Onboarding/FrameButton";
import { applogo, profileLockIcon, welcomeBackground } from "../../helper/ImageAssets";
import { logoutUser } from "../../actions/sessionActions";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_DOB_SCREEN } from "../../navigation/routes";
import { checkAgeWithPlay } from "../../services/ageSignals";

const PLAY_STORE_APP = "market://details?id=com.app.parpple";
const PLAY_STORE_WEB = "https://play.google.com/store/apps/details?id=com.app.parpple";

type Mode = "minor" | "verification_required";

const TEXT: Record<Mode, { title: string; body: string }> = {
  minor: {
    title: "Parpple is for adults only",
    body: "Google Play shows that this account belongs to someone under 18. Parpple can only be used by people aged 18 or older.",
  },
  verification_required: {
    title: "Verify your age",
    body: "In your region, Google Play has to verify your age before apps can be used. Open the Play Store to finish it, then come back and tap Check again.",
  },
};

/**
 * Shown during sign-up from the Play Age Signals result: under 18 (blocked), or age verification required in the
 * user's region ("ask the user to visit the Play Store to resolve their status", as the Play Age Signals docs say).
 * There is no way back into the sign-up from here except passing the check.
 */
const AgeRestrictedScreen = ({ route }: any) => {
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>(route?.params?.mode === "minor" ? "minor" : "verification_required");
  const [checking, setChecking] = useState(false);

  // Android back button: no way back into the sign-up
  useFocusEffect(
    React.useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
      return () => sub.remove();
    }, [])
  );

  const openPlayStore = () => {
    Linking.openURL(PLAY_STORE_APP).catch(() => Linking.openURL(PLAY_STORE_WEB));
  };

  const checkAgain = async () => {
    setChecking(true);
    const decision = await checkAgeWithPlay();
    setChecking(false);
    if (decision === "minor") {
      setMode("minor");
      return;
    }
    if (decision === "verification_required") return;
    // Verified, or no signal: back to the date of birth step
    NavigationService.replace(NAVIGATION_DOB_SCREEN, { ageChecked: true });
  };

  const text = TEXT[mode];
  return (
    <ImageBackground source={welcomeBackground} resizeMode="cover" style={[styles.screen, { paddingTop: insets.top + metrics.hp4, paddingBottom: insets.bottom + metrics.hp3 }]}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      <FastImage source={applogo} resizeMode="contain" style={styles.logo} />
      <AppText type={SIXTEEN} weight={PACIFICO_REGULAR} color={WHITE} style={styles.tagline}>
        Where Secrets Spark Love
      </AppText>

      <View style={styles.center}>
        <FastImage source={profileLockIcon} resizeMode="contain" style={styles.lock} />
        <AppText type={TWENTY_FOUR} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
          {text.title}
        </AppText>
        <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.body}>
          {text.body}
        </AppText>
      </View>

      {mode === "verification_required" ? (
        <>
          <FrameButton label="Open Play Store" active onPress={openPlayStore} />
          <FrameButton label="Check again" onPress={checkAgain} loading={checking} style={styles.secondButton} />
        </>
      ) : null}
      <AppText type={FIFTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.logout} onPress={() => dispatch(logoutUser())}>
        Log out
      </AppText>
    </ImageBackground>
  );
};

export default AgeRestrictedScreen;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#212123",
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
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: metrics.hp3,
  },
  lock: {
    height: metrics.hp9,
    width: metrics.hp9,
  },
  title: {
    color: "#F2EDE7",
    textAlign: "center",
    marginTop: metrics.hp3,
  },
  body: {
    color: "#B5ADA6",
    textAlign: "center",
    lineHeight: 22,
    marginTop: metrics.hp1,
  },
  secondButton: {
    marginTop: metrics.hp1_5,
  },
  logout: {
    color: "#B5ADA6",
    textAlign: "center",
    textDecorationLine: "underline",
    marginTop: metrics.hp2,
  },
});
