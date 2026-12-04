import React from "react";
import { ActivityIndicator, Modal, StyleSheet, View } from "react-native";
import FastImage from "react-native-fast-image";
import metrics from "../assets/Metrics";
import { AppText, FIFTEEN, OUTFIT_BOLD, OUTFIT_REGULAR, PLAYFAIR_BOLD, TWENTY, TWENTY_TWO, WHITE } from "./AppText";
import FrameButton from "../components/Onboarding/FrameButton";
import { verifiedBadgeIcon } from "../helper/ImageAssets";
import { FaceVerificationStage } from "../hooks/useFaceVerification";

const CREAM = "#F2EDE7";
const MUTED = "#A9A6A8";
const ACCENT = "#E6B7A8";
const DANGER = "#E5534B";

export interface FaceVerifyPromptCopy {
  title: string;
  message: string;
  /** Label of the button that starts the face check */
  startLabel: string;
}

interface FaceVerifyDialogProps {
  visible: boolean;
  stage: FaceVerificationStage;
  error: string;
  /** What the first step says (the result steps are the same everywhere) */
  prompt: FaceVerifyPromptCopy;
  onStart: () => void;
  onClose: () => void;
}

/** Circle on top of the result steps */
const StatusBadge = ({ success }: { success: boolean }) => (
  <View style={[styles.badge, success ? styles.badgeSuccess : styles.badgeError]}>
    {success ? (
      <FastImage source={verifiedBadgeIcon} resizeMode="contain" style={styles.badgeIcon} />
    ) : (
      <AppText type={TWENTY_TWO} weight={OUTFIT_BOLD} color={WHITE} style={styles.badgeSymbol}>
        !
      </AppText>
    )}
  </View>
);

/**
 * Face verification popup in the dark theme (same card as the Settings popups): the prompt, "Verifying...",
 * and the success / failure result.
 */
const FaceVerifyDialog = ({ visible, stage, error, prompt, onStart, onClose }: FaceVerifyDialogProps) => (
  <Modal animationType="fade" transparent statusBarTranslucent visible={visible} onRequestClose={onClose}>
    <View style={styles.backdrop}>
      <View style={styles.card}>
        {stage === "prompt" && (
          <>
            <StatusBadge success />
            <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
              {prompt.title}
            </AppText>
            <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.message}>
              {prompt.message}
            </AppText>
            <View style={styles.buttons}>
              <FrameButton pill label="Close" onPress={onClose} style={styles.button} />
              <FrameButton pill label={prompt.startLabel} active onPress={onStart} style={styles.button} />
            </View>
          </>
        )}

        {stage === "verifying" && (
          <>
            <ActivityIndicator size="large" color={ACCENT} style={styles.spinner} />
            <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
              Verifying...
            </AppText>
            <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.message}>
              Please complete the face check and wait a moment while we confirm your identity.
            </AppText>
          </>
        )}

        {stage === "success" && (
          <>
            <StatusBadge success />
            <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
              Verification Successful
            </AppText>
            <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.message}>
              Your face verification has been completed successfully. Your account is now fully verified.
            </AppText>
            <FrameButton label="Continue" active onPress={onClose} style={styles.singleButton} />
          </>
        )}

        {stage === "error" && (
          <>
            <StatusBadge success={false} />
            <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
              Verification Failed
            </AppText>
            <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.message}>
              {error || "We were unable to verify your identity. Please try again in a well-lit environment and ensure your face is clearly visible."}
            </AppText>
            <View style={styles.buttons}>
              <FrameButton pill label="Cancel" onPress={onClose} style={styles.button} />
              <FrameButton pill label="Try Again" active onPress={onStart} style={styles.button} />
            </View>
          </>
        )}
      </View>
    </View>
  </Modal>
);

export default FaceVerifyDialog;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(12, 12, 14, 0.8)",
    justifyContent: "center",
    paddingHorizontal: metrics.hp2,
  },
  card: {
    backgroundColor: "#2A2A2D",
    borderRadius: metrics.hp2,
    paddingHorizontal: metrics.hp2,
    paddingVertical: metrics.hp3,
    alignItems: "center",
  },
  badge: {
    height: metrics.hp9,
    width: metrics.hp9,
    borderRadius: metrics.hp50,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: metrics.hp2,
  },
  badgeSuccess: {
    backgroundColor: "#35343A",
  },
  badgeError: {
    backgroundColor: DANGER,
  },
  badgeIcon: {
    height: metrics.hp5,
    width: metrics.hp5,
  },
  badgeSymbol: {
    color: "#FFFFFF",
  },
  spinner: {
    marginBottom: metrics.hp2,
  },
  title: {
    color: CREAM,
    textAlign: "center",
  },
  message: {
    color: MUTED,
    textAlign: "center",
    lineHeight: 22,
    marginTop: metrics.hp1,
  },
  buttons: {
    flexDirection: "row",
    alignSelf: "stretch",
    marginTop: metrics.hp3,
  },
  button: {
    flex: 1,
    marginHorizontal: metrics.hp0_5,
  },
  singleButton: {
    alignSelf: "stretch",
    marginTop: metrics.hp3,
  },
});
