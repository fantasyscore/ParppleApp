import React, { useCallback, useState } from "react";
import { ImageBackground, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSelector } from "react-redux";
import Toast from "react-native-toast-message";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import BackHeader from "../../common/BackHeader";
import { AppText, fontSize, FIFTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, PLAYFAIR_BOLD, THIRTEEN, TWELVE, TWENTY_TWO, WHITE } from "../../common/AppText";
import FrameButton from "../../components/Onboarding/FrameButton";
import { TouchableOpacityView } from "../../common/TouchableOpacityView";
import metrics from "../../assets/Metrics";
import { OutfitRegular } from "../../theme/typography";
import { chatUnreadBg, homeChipDark, homeChipPeach } from "../../helper/ImageAssets";
import NavigationService from "../../navigation/NavigationService";
import { appOperation } from "../../appOperation";
import { NAVIGATION_SUCCES_REPORTING_SCREEN } from "../../navigation/routes";

/**
 * Settings → Help & Feedback: users send feedback, report a problem or raise a child safety concern without leaving
 * the app (Google Play's Child Safety Standards policy requires an in-app mechanism for this).
 */
const CATEGORIES = [
  { id: "child_safety", label: "Child safety concern" },
  { id: "safety", label: "Safety or abuse" },
  { id: "problem", label: "Report a problem" },
  { id: "feedback", label: "Feedback" },
  { id: "other", label: "Other" },
] as const;

type CategoryId = (typeof CATEGORIES)[number]["id"];

const CREAM = "#F2EDE7";
const MUTED = "#A9A6A8";
const ACCENT = "#E6B7A8";
const PLACEHOLDER = "#6E7380";
const DARK_TEXT = "#1B1B1E";
const SCREEN_COLOR = "#212123";

const MIN_MESSAGE_LENGTH = 10;
const MAX_MESSAGE_LENGTH = 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const HelpFeedbackScreen = () => {
  const insets = useSafeAreaInsets();
  const userData = useSelector((state: any) => state.auth.userData);
  const [category, setCategory] = useState<CategoryId | null>(null);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState<string>(userData?.email ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const onSubmit = useCallback(async () => {
    if (isSubmitting) return;
    const body = message.trim();
    const contactEmail = email.trim();
    if (!category) {
      Toast.show({ type: "error", text2: "Please choose what this is about." });
      return;
    }
    if (body.length < MIN_MESSAGE_LENGTH) {
      Toast.show({ type: "error", text2: `Please describe the issue in at least ${MIN_MESSAGE_LENGTH} characters.` });
      return;
    }
    if (contactEmail && !EMAIL_PATTERN.test(contactEmail)) {
      Toast.show({ type: "error", text2: "Please enter a valid email address or leave it empty." });
      return;
    }

    setIsSubmitting(true);
    try {
      const res: any = await appOperation.customer.submitFeedbackAPI({
        category,
        message: body,
        email: contactEmail || undefined,
      });
      if (res?.statusCode == 200 || res?.success) {
        // Same confirmation screen as a profile report; replacing this form so Done/back return to Settings
        NavigationService.replace(NAVIGATION_SUCCES_REPORTING_SCREEN, {
          backOnDone: true,
          title: "Thank you for your message.",
          message:
            category === "child_safety"
              ? "Our Trust & Safety team reviews child safety\nreports with the highest priority and will\ntake action as soon as possible."
              : "Our team will review it as soon as possible\nand get back to you if needed.",
        });
      } else {
        Toast.show({ type: "error", text2: res?.message || "Couldn't send your message. Please try again." });
      }
    } catch (error: any) {
      Toast.show({ type: "error", text2: error?.message || "Couldn't send your message. Please try again." });
    } finally {
      setIsSubmitting(false);
    }
  }, [category, email, isSubmitting, message]);

  return (
    <AppSafeAreaView color={SCREEN_COLOR}>
      <BackHeader title="Help & Feedback" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <AppText type={TWENTY_TWO} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
          How can we help?
        </AppText>
        <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.subText}>
          Send us feedback, report a problem, or tell us about a safety concern. You don't need to leave the app.
        </AppText>

        <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.label}>
          What is this about?
        </AppText>
        <View style={styles.chips}>
          {CATEGORIES.map((item) => {
            const active = category === item.id;
            return (
              <TouchableOpacityView key={item.id} onPress={() => setCategory(item.id)}>
                {/* Same pills as Home: peach when chosen, dark otherwise */}
                <ImageBackground source={active ? homeChipPeach : homeChipDark} resizeMode="stretch" style={styles.chip}>
                  <AppText type={THIRTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={{ color: active ? DARK_TEXT : CREAM }}>
                    {item.label}
                  </AppText>
                </ImageBackground>
              </TouchableOpacityView>
            );
          })}
        </View>

        {category === "child_safety" && (
          <AppText type={TWELVE} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.notice}>
            Parpple is for adults 18+ only and has zero tolerance for child sexual abuse and exploitation. Tell us the
            username or what you saw.
          </AppText>
        )}

        <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.label}>
          Your message
        </AppText>
        <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={styles.inputContainer}>
          <TextInput
            allowFontScaling={false}
            placeholder="Describe the issue or share your feedback..."
            placeholderTextColor={PLACEHOLDER}
            selectionColor={ACCENT}
            multiline
            maxLength={MAX_MESSAGE_LENGTH}
            value={message}
            onChangeText={setMessage}
            textAlignVertical="top"
            style={[styles.input, styles.messageInput]}
          />
        </ImageBackground>
        <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.counter}>
          {message.length}/{MAX_MESSAGE_LENGTH}
        </AppText>

        <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={[styles.label, styles.emailLabel]}>
          Email for our reply (optional)
        </AppText>
        <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={styles.inputContainer}>
          <TextInput
            allowFontScaling={false}
            placeholder="you@example.com"
            placeholderTextColor={PLACEHOLDER}
            selectionColor={ACCENT}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            value={email}
            onChangeText={setEmail}
            style={styles.input}
          />
        </ImageBackground>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + metrics.hp2 }]}>
        <FrameButton label="Send" active onPress={onSubmit} loading={isSubmitting} disabled={isSubmitting} />
      </View>
    </AppSafeAreaView>
  );
};

export default HelpFeedbackScreen;

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp2,
    paddingBottom: metrics.hp4,
  },
  title: {
    color: CREAM,
  },
  subText: {
    marginTop: metrics.hp1,
    color: MUTED,
    lineHeight: 20,
  },
  label: {
    marginTop: metrics.hp3,
    color: CREAM,
  },
  emailLabel: {
    marginTop: metrics.hp1,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: metrics.hp1,
    marginTop: metrics.hp1_5,
  },
  chip: {
    height: metrics.hp4,
    paddingHorizontal: metrics.hp1_8,
    alignItems: "center",
    justifyContent: "center",
  },
  notice: {
    marginTop: metrics.hp2,
    color: ACCENT,
    lineHeight: 18,
  },
  inputContainer: {
    marginTop: metrics.hp1_5,
    paddingHorizontal: metrics.hp1_5,
  },
  input: {
    fontSize: fontSize(15),
    fontFamily: OutfitRegular,
    color: CREAM,
    minHeight: metrics.hp6,
  },
  messageInput: {
    height: metrics.hp18,
    paddingTop: metrics.hp1_5,
  },
  counter: {
    alignSelf: "flex-end",
    marginTop: metrics.hp0_5,
    color: MUTED,
  },
  footer: {
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp1,
  },
});
