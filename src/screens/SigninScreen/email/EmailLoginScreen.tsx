import React, { useState } from "react";
import { ImageBackground, StyleSheet, TextInput } from "react-native";
import metrics from "../../../assets/Metrics";
import { AppText, fontSize, OUTFIT_REGULAR, FIFTEEN, WHITE } from "../../../common/AppText";
import { emailInputBg } from "../../../helper/ImageAssets";
import NavigationService from "../../../navigation/NavigationService";
import { NAVIGATION_EMAIL_OTP_SCREEN } from "../../../navigation/routes";
import { OutfitMedium } from "../../../theme/typography";
import EmailAuthLayout, { LABEL } from "./EmailAuthLayout";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** "Continue with Email", step 1: the email address. Design only for now: no API yet, Next just opens the code step. */
const EmailLoginScreen = () => {
  const [email, setEmail] = useState("");
  const trimmed = email.trim();
  const valid = EMAIL_PATTERN.test(trimmed);

  const onNext = () => {
    if (!valid) return;
    NavigationService.navigate(NAVIGATION_EMAIL_OTP_SCREEN, { email: trimmed });
  };

  return (
    <EmailAuthLayout
      title="What’s your email?"
      subtitle="We ask your email to verify you and to keep your account secure"
      footnote="We’ll send you a email with a verification code."
      buttonLabel="Next"
      buttonActive={valid}
      onButtonPress={onNext}
    >
      <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.label}>
        Enter your email
      </AppText>
      <ImageBackground source={emailInputBg} resizeMode="stretch" style={styles.inputBox}>
        <TextInput
          allowFontScaling={false}
          value={email}
          onChangeText={setEmail}
          placeholder="example@gmail.com"
          placeholderTextColor="#A9A39E"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          onSubmitEditing={onNext}
          style={styles.input}
        />
      </ImageBackground>
    </EmailAuthLayout>
  );
};

export default EmailLoginScreen;

const styles = StyleSheet.create({
  label: {
    color: LABEL,
    marginBottom: metrics.hp1,
  },
  inputBox: {
    height: metrics.hp7,
    justifyContent: "center",
    paddingHorizontal: metrics.hp2_5,
  },
  input: {
    color: "#1A1A1A",
    fontSize: fontSize(16),
    fontFamily: OutfitMedium,
    paddingVertical: 0,
  },
});
