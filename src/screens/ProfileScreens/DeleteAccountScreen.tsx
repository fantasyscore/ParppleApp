import React, { useCallback, useState } from "react";
import { BackHandler, ImageBackground, Keyboard, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import FastImage from "react-native-fast-image";
import Toast from "react-native-toast-message";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useDispatch } from "react-redux";
import metrics from "../../assets/Metrics";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { AppText, EIGHTEEN, FIFTEEN, fontSize, OUTFIT_MEDIUM, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, PLAYFAIR_BOLD, THIRTEEN, TWELVE, TWENTY_FOUR, WHITE } from "../../common/AppText";
import FrameButton from "../../components/Onboarding/FrameButton";
import {
  chatBackIcon,
  chatUnreadBg,
  goodbyeMaskCircle,
  homeHeaderBg,
  loseChatsIcon,
  loseLikesIcon,
  losePassIcon,
  loseProfileIcon,
} from "../../helper/ImageAssets";
import { appOperation } from "../../appOperation";
import { endSession } from "../../actions/sessionActions";
import NavigationService from "../../navigation/NavigationService";
import { OutfitRegular } from "../../theme/typography";
import { TOP_BAR_CONTENT_SHIFT, TOP_BAR_HEIGHT, TOP_BAR_PADDING_BOTTOM } from "../HomeScreens/home/components/HomeFilterTabs";

const CREAM = "#F2EDE7";
const MUTED = "#A9A6A8";
const LABEL = "#B5ADA6";
const ACCENT = "#E6B7A8";
const SCREEN_COLOR = "#212123";
const MAX_REASON = 500;

const REASONS = [
  "I found someone",
  "I’m not getting enough matches",
  "Privacy or safety concerns",
  "Someone bothered or harassed me",
  "Too many notifications",
  "The app has bugs or is hard to use",
  "It’s too expensive",
  "Other",
];
const OTHER = "Other";

const LOSSES = [
  { icon: loseProfileIcon, text: "Your profile, photos and bio" },
  { icon: loseLikesIcon, text: "Your likes and matches" },
  { icon: loseChatsIcon, text: "Your chats and messages" },
  { icon: losePassIcon, text: "Any time left on your 1 Day Pass" },
];

type Step = "reason" | "other" | "confirm" | "goodbye";

/**
 * Delete account, from Settings: why are you leaving (optional) -> your own words when "Other" -> what you'll lose and a
 * confirmation -> goodbye. The reason isn't sent anywhere yet (the API doesn't take it): deleting calls the same API as
 * before, and Done ends the session like before.
 */
const DeleteAccountScreen = () => {
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>("reason");
  const [reason, setReason] = useState<string | null>(null);
  const [otherText, setOtherText] = useState("");
  const [understood, setUnderstood] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const keepAccount = () => NavigationService.goBack();

  const goBackStep = useCallback(() => {
    if (step === "goodbye") return true;
    if (step === "other") setStep("reason");
    else if (step === "confirm") setStep(reason === OTHER ? "other" : "reason");
    else NavigationService.goBack();
    return true;
  }, [step, reason]);

  // Android back: one step back (never out of "Goodbye")
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", goBackStep);
      return () => sub.remove();
    }, [goBackStep])
  );

  const continueFromReason = () => setStep(reason === OTHER ? "other" : "confirm");

  const deleteAccount = async () => {
    if (!understood || deleting) return;
    Keyboard.dismiss();
    setDeleting(true);
    try {
      const response: any = await appOperation.customer.deleteAccount();
      if (response?.statusCode === 200) {
        setStep("goodbye");
      } else {
        Toast.show({ type: "error", text2: "Unable to delete your account. Please try again." });
      }
    } catch {
      Toast.show({ type: "error", text2: "Unable to delete your account. Please try again." });
    } finally {
      setDeleting(false);
    }
  };

  // The account is gone: only the phone side is torn down (same as before)
  const done = () => dispatch(endSession());

  const header =
    step === "goodbye" ? null : (
      <ImageBackground
        source={homeHeaderBg}
        resizeMode="stretch"
        style={[styles.header, { height: insets.top + TOP_BAR_HEIGHT, paddingTop: insets.top + metrics.hp1 + TOP_BAR_CONTENT_SHIFT }]}
      >
        <TouchableOpacity onPress={goBackStep} activeOpacity={0.7} style={styles.headerBack}>
          <FastImage source={chatBackIcon} resizeMode="contain" style={styles.backIcon} />
          <AppText type={EIGHTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.headerTitle}>
            Delete account
          </AppText>
        </TouchableOpacity>
      </ImageBackground>
    );

  const footer = (primary: React.ReactNode, showKeep = true) => (
    <View style={[styles.footer, { paddingBottom: insets.bottom + metrics.hp2 }]}>
      {primary}
      {showKeep ? (
        <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.keep} onPress={keepAccount}>
          Keep my account
        </AppText>
      ) : null}
    </View>
  );

  const titleBlock = (title: string, subtitle: string) => (
    <>
      <AppText type={TWENTY_FOUR} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
        {title}
      </AppText>
      <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.subtitle}>
        {subtitle}
      </AppText>
    </>
  );

  if (step === "goodbye") {
    return (
      <AppSafeAreaView color={SCREEN_COLOR}>
        <View style={[styles.goodbye, { paddingTop: insets.top }]}>
          <FastImage source={goodbyeMaskCircle} resizeMode="contain" style={styles.goodbyeImage} />
          <AppText type={TWENTY_FOUR} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
            Goodbye for now
          </AppText>
          <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.goodbyeText}>
            We’ve received your deletion request and logged you out.
          </AppText>
        </View>
        {footer(<FrameButton label="Done" active onPress={done} />, false)}
      </AppSafeAreaView>
    );
  }

  return (
    <AppSafeAreaView color={SCREEN_COLOR}>
      {header}

      {step === "reason" ? (
        <>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {titleBlock("Why are you leaving?", "Your answer helps us improve.")}
            <View style={styles.list}>
              {REASONS.map((item) => {
                const selected = reason === item;
                return (
                  <TouchableOpacity key={item} activeOpacity={0.8} onPress={() => setReason(selected ? null : item)}>
                    <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={styles.reasonRow}>
                      <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.reasonText}>
                        {item}
                      </AppText>
                      <View style={[styles.radio, selected && styles.radioOn]}>
                        {selected ? <View style={styles.radioDot} /> : null}
                      </View>
                    </ImageBackground>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
          {/* Peach (and tappable) once a reason is picked */}
          {footer(<FrameButton label="Continue" active={!!reason} disabled={!reason} onPress={continueFromReason} />)}
        </>
      ) : null}

      {step === "other" ? (
        <>
          <KeyboardAwareScrollView bottomOffset={metrics.hp4} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {titleBlock("Tell us your reason", "Write it in your own words. This is optional.")}
            <AppText type={THIRTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.sectionLabel}>
              YOUR REASON
            </AppText>
            <View style={styles.textBox}>
              <TextInput
                allowFontScaling={false}
                value={otherText}
                onChangeText={setOtherText}
                maxLength={MAX_REASON}
                multiline
                textAlignVertical="top"
                placeholder="Why are you leaving? What could we do better?"
                placeholderTextColor="#6E7380"
                style={styles.textInput}
              />
            </View>
            <View style={styles.textMeta}>
              <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.mutedText}>
                Don’t include passwords or payment details.
              </AppText>
              <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.mutedText}>
                {otherText.length}/{MAX_REASON}
              </AppText>
            </View>
          </KeyboardAwareScrollView>
          {footer(<FrameButton label="Continue" active onPress={() => setStep("confirm")} />)}
        </>
      ) : null}

      {step === "confirm" ? (
        <>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {titleBlock("Delete your account?", "This is permanent and can’t be undone.")}
            <View style={styles.loseCard}>
              <AppText type={THIRTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.sectionLabel}>
                YOU WILL LOSE
              </AppText>
              {LOSSES.map((loss) => (
                <View key={loss.text} style={styles.loseRow}>
                  <FastImage source={loss.icon} resizeMode="contain" style={styles.loseIcon} />
                  <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.loseText}>
                    {loss.text}
                  </AppText>
                </View>
              ))}
            </View>
            <View style={styles.subscriptionCard}>
              <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.creamText}>
                Have a subscription?
              </AppText>
              <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.subscriptionText}>
                Deleting your account doesn’t stop store billing. Cancel it first.
              </AppText>
            </View>
            <TouchableOpacity activeOpacity={0.8} onPress={() => setUnderstood((value) => !value)} style={styles.checkRow}>
              <View style={[styles.checkbox, understood && styles.checkboxOn]}>
                {understood ? <AppText type={TWELVE} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.checkMark}>✓</AppText> : null}
              </View>
              <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.creamText}>
                I understand this can’t be undone
              </AppText>
            </TouchableOpacity>
          </ScrollView>
          {footer(
            <FrameButton label="Delete my account" active={understood} disabled={!understood} loading={deleting} onPress={deleteAccount} />
          )}
        </>
      ) : null}
    </AppSafeAreaView>
  );
};

export default DeleteAccountScreen;

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: metrics.hp2,
    // The content sits a little lower, closer to the wavy edge (same as Home and Chats)
    paddingBottom: TOP_BAR_PADDING_BOTTOM - TOP_BAR_CONTENT_SHIFT,
  },
  headerBack: {
    flexDirection: "row",
    alignItems: "center",
  },
  backIcon: {
    height: metrics.hp3,
    width: metrics.hp3,
  },
  headerTitle: {
    color: CREAM,
    marginLeft: metrics.hp1_5,
  },
  content: {
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp2,
    paddingBottom: metrics.hp4,
  },
  title: {
    color: CREAM,
    textAlign: "center",
  },
  subtitle: {
    color: LABEL,
    textAlign: "center",
    marginTop: metrics.hp0_8,
  },
  creamText: {
    color: CREAM,
  },
  mutedText: {
    color: "#847C76",
  },
  list: {
    marginTop: metrics.hp2,
    gap: metrics.hp1,
  },
  reasonRow: {
    minHeight: metrics.hp6_5,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: metrics.hp2,
  },
  reasonText: {
    flex: 1,
    color: CREAM,
  },
  radio: {
    height: metrics.hp2_5,
    width: metrics.hp2_5,
    borderRadius: metrics.hp50,
    borderWidth: 1.5,
    borderColor: "#FFFFFF26",
    backgroundColor: "#1E1E20",
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: {
    borderColor: ACCENT,
  },
  radioDot: {
    height: metrics.hp1_2,
    width: metrics.hp1_2,
    borderRadius: metrics.hp50,
    backgroundColor: ACCENT,
  },
  sectionLabel: {
    color: ACCENT,
    letterSpacing: 1,
    marginTop: metrics.hp3,
    marginBottom: metrics.hp1,
  },
  textBox: {
    minHeight: metrics.hp20,
    borderRadius: metrics.hp2,
    borderWidth: 1,
    borderColor: "#FFFFFF14",
    backgroundColor: "#2A2A2D",
    paddingHorizontal: metrics.hp2,
    paddingVertical: metrics.hp1_5,
  },
  textInput: {
    flex: 1,
    minHeight: metrics.hp17,
    color: CREAM,
    fontSize: fontSize(14),
    fontFamily: OutfitRegular,
    padding: 0,
  },
  textMeta: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: metrics.hp1,
  },
  loseCard: {
    marginTop: metrics.hp2_5,
    borderRadius: metrics.hp2,
    borderWidth: 1,
    borderColor: "#FFFFFF14",
    backgroundColor: "#2A2A2D",
    paddingHorizontal: metrics.hp2,
    paddingBottom: metrics.hp1_5,
  },
  loseRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: metrics.hp0_8,
  },
  loseIcon: {
    height: metrics.hp2_5,
    width: metrics.hp2_5,
    marginRight: metrics.hp1_5,
  },
  loseText: {
    flex: 1,
    color: CREAM,
  },
  subscriptionCard: {
    marginTop: metrics.hp1_5,
    borderRadius: metrics.hp2,
    borderWidth: 1,
    borderColor: "#7A3F30",
    backgroundColor: "#2F2422",
    paddingHorizontal: metrics.hp2,
    paddingVertical: metrics.hp1_5,
  },
  subscriptionText: {
    color: MUTED,
    lineHeight: 19,
    marginTop: metrics.hp0_5,
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: metrics.hp2,
  },
  checkbox: {
    height: metrics.hp2_7,
    width: metrics.hp2_7,
    borderRadius: metrics.hp0_7,
    borderWidth: 1.5,
    borderColor: "#FFFFFF33",
    alignItems: "center",
    justifyContent: "center",
    marginRight: metrics.hp1_2,
  },
  checkboxOn: {
    backgroundColor: CREAM,
    borderColor: CREAM,
  },
  checkMark: {
    color: "#1A1A1A",
  },
  footer: {
    paddingHorizontal: 0,
    paddingTop: metrics.hp1,
  },
  keep: {
    color: CREAM,
    textAlign: "center",
    marginTop: metrics.hp2,
  },
  goodbye: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: metrics.hp3,
  },
  goodbyeImage: {
    height: metrics.hp18,
    width: metrics.hp18,
    marginBottom: metrics.hp3,
  },
  goodbyeText: {
    color: CREAM,
    textAlign: "center",
    lineHeight: 22,
    marginTop: metrics.hp1,
  },
});
