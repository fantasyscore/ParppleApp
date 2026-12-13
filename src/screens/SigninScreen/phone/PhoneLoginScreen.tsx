import React, { useEffect, useRef, useState } from "react";
import { ImageBackground, Keyboard, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useDispatch } from "react-redux";
import metrics from "../../../assets/Metrics";
import FastImage from "react-native-fast-image";
import { AppText, fontSize, FIFTEEN, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, SIXTEEN, TWELVE, WHITE } from "../../../common/AppText";
import { emailInputBg, shieldIcon } from "../../../helper/ImageAssets";
import NavigationService from "../../../navigation/NavigationService";
import { NAVIGATION_PHONE_OTP_SCREEN } from "../../../navigation/routes";
import { OutfitMedium } from "../../../theme/typography";
import { toastAlert } from "../../../actions/UploadImageActions";
import { PhoneOtpResult, sendPhoneOtpAPI } from "../../../actions/authActions";
import EmailAuthLayout, { LABEL } from "../email/EmailAuthLayout";
import { armSmsRetriever } from "./smsRetriever";

const INPUT_TEXT = "#1A1A1A";
/** Phone login works for Indian numbers only (the backend's rule) */
const DIAL_CODE = "+91";

const ChevronDown = () => (
  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
    <Path d="M5 9l7 7 7-7" stroke={INPUT_TEXT} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

/** Test / store-review number: let through although it doesn't start with 6-9 */
const ALLOWED_TEST_NUMBERS = ["2299933000"];

/** 10 digits starting 6-9, without +91 or a leading 0 (what auth/sendOtp accepts), or one of the test numbers */
export const isValidPhone = (digits: string) => /^[6-9]\d{9}$/.test(digits) || ALLOWED_TEST_NUMBERS.includes(digits);

/**
 * "Continue with Phone", step 1: the mobile number. Next texts a code to it (auth/sendOtp) and opens the code step.
 */
const PhoneLoginScreen = () => {
  const dispatch = useDispatch();
  const [phone, setPhone] = useState("");
  const [sending, setSending] = useState(false);
  // Blocks a second tap before `sending` reaches the screen
  const sendingRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => () => {
    mountedRef.current = false;
  }, []);

  const valid = isValidPhone(phone);

  const onNext = async () => {
    if (!valid || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    Keyboard.dismiss();
    // Android: start waiting for the code SMS before asking for it, so a fast SMS is still read automatically
    armSmsRetriever();
    const result: PhoneOtpResult = await dispatch<any>(sendPhoneOtpAPI(phone));
    sendingRef.current = false;
    if (!mountedRef.current) return;
    setSending(false);
    if (result.ok) {
      NavigationService.navigate(NAVIGATION_PHONE_OTP_SCREEN, {
        phone,
        sentAt: Date.now(),
        expiresInSeconds: result.expiresInSeconds,
      });
    } else {
      toastAlert.showToastError(result.message);
    }
  };

  // Typed or pasted: keep the digits only, and drop a +91 / 91 / 0 in front of a full number
  const onChangePhone = (text: string) => {
    let digits = text.replace(/\D/g, "");
    if (digits.length > 10 && digits.startsWith("91")) digits = digits.slice(2);
    if (digits.length > 10 && digits.startsWith("0")) digits = digits.slice(1);
    setPhone(digits.slice(0, 10));
  };

  return (
    <EmailAuthLayout
      title="What’s your phone number?"
      subtitle="We ask your mobile number to verify you. Your mobile number won’t be displayed anywhere."
      footnote="We’ll send you a text message with a verification code."
      buttonLabel="Next"
      buttonActive={valid}
      buttonLoading={sending}
      onButtonPress={onNext}
    >
      <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.label}>
        Enter your phone number
      </AppText>
      <View style={styles.row}>
        {/* Country code (India only for now). ImageBackground gives its own width to the picture too, so the width is set
            on this wrapper and the frame just fills it */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => toastAlert.showToastError("Only Indian (+91) mobile numbers are supported right now")}
          style={styles.codeSlot}
        >
          <ImageBackground source={emailInputBg} resizeMode="stretch" style={[styles.inputBox, styles.codeBox]}>
            <AppText type={SIXTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.flag}>
              🇮🇳
            </AppText>
            <AppText type={SIXTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.dialCode}>
              {DIAL_CODE}
            </AppText>
            <ChevronDown />
          </ImageBackground>
        </TouchableOpacity>
        <ImageBackground source={emailInputBg} resizeMode="stretch" style={[styles.inputBox, styles.phoneBox]}>
          <TextInput
            allowFontScaling={false}
            value={phone}
            onChangeText={onChangePhone}
            placeholder="Phone number"
            placeholderTextColor="#A9A39E"
            keyboardType="phone-pad"
            autoComplete="tel-national"
            textContentType="telephoneNumber"
            maxLength={14}
            editable={!sending}
            returnKeyType="next"
            onSubmitEditing={onNext}
            style={styles.input}
          />
        </ImageBackground>
      </View>
      {/* Privacy note (same look as the report screen's confidential note) */}
      <View style={styles.privacyNote}>
        <FastImage source={shieldIcon} resizeMode="contain" style={styles.privacyIcon} />
        <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.privacyText}>
          Your number stays private. It is only used to verify your account and is never shown on your profile or to
          anyone else.
        </AppText>
      </View>
    </EmailAuthLayout>
  );
};

export default PhoneLoginScreen;

const styles = StyleSheet.create({
  label: {
    color: LABEL,
    marginBottom: metrics.hp1,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  inputBox: {
    height: metrics.hp7,
    justifyContent: "center",
    paddingHorizontal: metrics.hp2,
  },
  // About 40% of the row, as in the design
  codeSlot: {
    width: "40%",
    marginRight: metrics.hp1_5,
  },
  codeBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  phoneBox: {
    flex: 1,
  },
  flag: {
    fontSize: fontSize(22),
  },
  dialCode: {
    color: INPUT_TEXT,
  },
  privacyNote: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: metrics.hp2,
    paddingHorizontal: metrics.hp1_5,
    paddingVertical: metrics.hp1_2,
    borderRadius: metrics.hp2,
    backgroundColor: "#372B27",
  },
  privacyIcon: {
    height: metrics.hp3,
    width: metrics.hp3,
    marginRight: metrics.hp1,
  },
  privacyText: {
    flex: 1,
    color: "#B5ADA6",
    lineHeight: 18,
  },
  input: {
    color: INPUT_TEXT,
    fontSize: fontSize(16),
    fontFamily: OutfitMedium,
    paddingVertical: 0,
  },
});
