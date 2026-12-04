import React, { useRef, useState } from "react";
import { ImageBackground, StyleSheet, TextInput, View } from "react-native";
import metrics from "../../../assets/Metrics";
import { AppText, FIFTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, TWENTY, WHITE } from "../../../common/AppText";
import { toastAlert } from "../../../actions/UploadImageActions";
import { otpBoxFrame } from "../../../helper/ImageAssets";
import EmailAuthLayout, { CREAM, LABEL, SUBTEXT } from "./EmailAuthLayout";

const CODE_LENGTH = 6;

/**
 * "Continue with Email", step 2: the 6-digit code. Design only for now: no API yet, so Next and "Didn't receive code"
 * only say so. One hidden input takes the digits; the boxes show them.
 */
const EmailOtpScreen = ({ route }: any) => {
  const email: string = route?.params?.email ?? "";
  const [code, setCode] = useState("");
  const inputRef = useRef<TextInput>(null);
  const complete = code.length === CODE_LENGTH;

  const onNext = () => {
    if (!complete) return;
    toastAlert.showToastError("Email sign-in is coming soon");
  };

  return (
    <EmailAuthLayout
      title="Enter your verification code?"
      subtitle={
        <>
          We’ve sent you a verification code on your email.{" "}
          <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.email}>
            {email}
          </AppText>
        </>
      }
      buttonLabel="Next"
      buttonActive={complete}
      onButtonPress={onNext}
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
        {/* Invisible input laid over the boxes: tapping them focuses it, it takes the typed / pasted code (and the
            autofill suggestion), and because it sits where the boxes are, the screen scrolls the boxes (not the label
            above them) clear of the keyboard and the Next button */}
        <TextInput
          ref={inputRef}
          value={code}
          onChangeText={(text) => setCode(text.replace(/\D/g, "").slice(0, CODE_LENGTH))}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          maxLength={CODE_LENGTH}
          caretHidden
          autoFocus
          style={styles.hiddenInput}
        />
      </View>
      <AppText
        type={FIFTEEN}
        weight={OUTFIT_MEDIUM}
        color={WHITE}
        style={styles.resend}
        onPress={() => toastAlert.showToastError("Resending the code is coming soon")}
      >
        Didn’t receive code
      </AppText>
    </EmailAuthLayout>
  );
};

export default EmailOtpScreen;

const styles = StyleSheet.create({
  email: {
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
});
