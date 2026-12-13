import React, { useCallback, useEffect, useRef, useState } from "react";
import { ImageBackground, Keyboard, StyleSheet, TextInput, View } from "react-native";
import { useDispatch } from "react-redux";
import AsyncStorage from "@react-native-async-storage/async-storage";
import metrics from "../../../assets/Metrics";
import { AppText, FIFTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, TWENTY, WHITE } from "../../../common/AppText";
import { toastAlert } from "../../../actions/UploadImageActions";
import { PhoneOtpResult, sendPhoneOtpAPI, verifyPhoneOtpAPI } from "../../../actions/authActions";
import { otpBoxFrame } from "../../../helper/ImageAssets";
import { FCM_TOKEN_KEY } from "../../../helper/Constants";
import EmailAuthLayout, { CREAM, LABEL, SUBTEXT } from "../email/EmailAuthLayout";
import { armSmsRetriever, listenForOtpSms } from "./smsRetriever";

const CODE_LENGTH = 6;
/** The backend refuses a new code within 30 seconds of the last one */
const RESEND_WAIT_SECONDS = 30;
/**
 * After a good code the app moves on by itself (feed or sign-up). The spinner stays until then; this only frees the
 * button if that never happens.
 */
const AFTER_LOGIN_SAFETY_MS = 10000;

/** "+91 98765 43210" */
const formatPhone = (phone: string) => (phone.length === 10 ? `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` : `+91 ${phone}`);

/** "Please wait 23 seconds before requesting a new OTP." -> 23 */
const waitSecondsFrom = (message: string) => {
  const match = /wait\s+(\d+)\s+second/i.exec(message);
  return match ? Number(match[1]) : null;
};

const secondsLeft = (sentAt: number) => Math.max(0, RESEND_WAIT_SECONDS - Math.floor((Date.now() - sentAt) / 1000));

/**
 * "Continue with Phone", step 2: the 6-digit code from the SMS. It is checked (auth/verifyOtp) as soon as all six
 * digits are in, or with Next; a good code logs in like Google / Apple. "Resend" is open again 30 seconds after the
 * last code was sent. One hidden input takes the digits (and the SMS autofill suggestion); the boxes show them.
 */
const PhoneOtpScreen = ({ route }: any) => {
  const dispatch = useDispatch();
  const phone: string = route?.params?.phone ?? "";
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [sentAt, setSentAt] = useState<number>(() => Number(route?.params?.sentAt) || Date.now());
  const [resendIn, setResendIn] = useState(() => secondsLeft(Number(route?.params?.sentAt) || Date.now()));
  // Block a second request before the busy state reaches the screen
  const verifyingRef = useRef(false);
  const resendingRef = useRef(false);
  const mountedRef = useRef(true);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const complete = code.length === CODE_LENGTH;

  useEffect(() => () => {
    mountedRef.current = false;
    if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
  }, []);

  // Resend countdown
  useEffect(() => {
    setResendIn(secondsLeft(sentAt));
    const timer = setInterval(() => {
      const left = secondsLeft(sentAt);
      setResendIn(left);
      if (left === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [sentAt]);

  const verify = useCallback(async (otp: string) => {
    if (otp.length !== CODE_LENGTH || verifyingRef.current || !phone) return;
    verifyingRef.current = true;
    setVerifying(true);
    Keyboard.dismiss();
    let fcmtoken = "";
    try {
      fcmtoken = (await AsyncStorage.getItem(FCM_TOKEN_KEY)) || "";
    } catch {
      // Logging in doesn't need it
    }
    const result: PhoneOtpResult = await dispatch<any>(
      verifyPhoneOtpAPI({ phoneNumber: phone, otp, ...(fcmtoken ? { fcmtoken } : {}) })
    );
    if (!mountedRef.current) return;
    if (result.ok) {
      // The app now moves on by itself; keep the spinner until then
      safetyTimerRef.current = setTimeout(() => {
        verifyingRef.current = false;
        if (mountedRef.current) setVerifying(false);
      }, AFTER_LOGIN_SAFETY_MS);
      return;
    }
    verifyingRef.current = false;
    setVerifying(false);
    toastAlert.showToastError(result.message);
    // Wrong / expired code, or too many tries: clear the boxes for the next attempt (a network error keeps the code)
    if (result.status === 400 || result.status === 429) setCode("");
  }, [dispatch, phone]);

  // Android: fill in the code from the SMS by itself (each new code restarts the wait); the check below then runs
  useEffect(
    () =>
      listenForOtpSms((smsCode) => {
        if (!mountedRef.current || verifyingRef.current) return;
        setCode(smsCode);
      }),
    [sentAt]
  );

  // Check the code as soon as all six digits are in (typed, pasted, autofilled or read from the SMS)
  useEffect(() => {
    if (complete) verify(code);
  }, [complete, code, verify]);

  const resend = async () => {
    if (resendIn > 0 || resendingRef.current || verifyingRef.current || !phone) return;
    resendingRef.current = true;
    setResending(true);
    armSmsRetriever();
    const result: PhoneOtpResult = await dispatch<any>(sendPhoneOtpAPI(phone));
    resendingRef.current = false;
    if (!mountedRef.current) return;
    setResending(false);
    if (result.ok) {
      // Only the newest code works now
      setCode("");
      setSentAt(Date.now());
      toastAlert.showToastError("A new code has been sent");
      return;
    }
    toastAlert.showToastError(result.message);
    // "Please wait N seconds": restart the countdown from what the server says
    const wait = waitSecondsFrom(result.message);
    if (wait) setSentAt(Date.now() - (RESEND_WAIT_SECONDS - wait) * 1000);
  };

  const resendLabel = resending
    ? "Sending a new code..."
    : resendIn > 0
      ? `Resend code in 0:${String(resendIn).padStart(2, "0")}`
      : "Didn’t receive code? Resend";

  return (
    <EmailAuthLayout
      title="Enter your verification code?"
      subtitle={
        <>
          We’ve sent you a verification code on your phone number.{" "}
          <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.phone}>
            {formatPhone(phone)}
          </AppText>
        </>
      }
      buttonLabel="Next"
      buttonActive={complete}
      buttonLoading={verifying}
      onButtonPress={() => verify(code)}
    >
      <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.label}>
        Enter OTP
      </AppText>
      <View>
        <View style={styles.boxes}>
          {Array.from({ length: CODE_LENGTH }).map((_, index) => (
            <ImageBackground key={index} source={otpBoxFrame} resizeMode="stretch" style={styles.box}>
              <AppText type={TWENTY} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.digit}>
                {code[index] ?? "-"}
              </AppText>
            </ImageBackground>
          ))}
        </View>
        {/* Invisible input laid over the boxes: tapping them focuses it and it takes the typed / pasted code */}
        <TextInput
          value={code}
          onChangeText={(text) => setCode(text.replace(/\D/g, "").slice(0, CODE_LENGTH))}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          maxLength={CODE_LENGTH}
          editable={!verifying}
          caretHidden
          autoFocus
          style={styles.hiddenInput}
        />
      </View>
      <AppText
        type={FIFTEEN}
        weight={OUTFIT_MEDIUM}
        color={WHITE}
        style={[styles.resend, (resendIn > 0 || resending) && styles.resendWaiting]}
        onPress={resendIn > 0 || resending ? undefined : resend}
      >
        {resendLabel}
      </AppText>
    </EmailAuthLayout>
  );
};

export default PhoneOtpScreen;

const styles = StyleSheet.create({
  phone: {
    color: CREAM,
    textDecorationLine: "underline",
  },
  label: {
    color: LABEL,
    marginBottom: metrics.hp1,
  },
  boxes: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  box: {
    width: metrics.hp6_5,
    height: metrics.hp6_5 * (190 / 156),
    alignItems: "center",
    justifyContent: "center",
  },
  digit: {
    color: "#1A1A1A",
  },
  hiddenInput: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0,
    color: "transparent",
  },
  resend: {
    color: SUBTEXT,
    textAlign: "center",
    textDecorationLine: "underline",
    marginTop: metrics.hp2,
  },
  // Counting down: not a link yet
  resendWaiting: {
    textDecorationLine: "none",
    opacity: 0.7,
  },
});
