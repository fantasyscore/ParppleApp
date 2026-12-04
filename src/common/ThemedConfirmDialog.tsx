import React from "react";
import { Modal, StyleSheet, View } from "react-native";
import FastImage from "react-native-fast-image";
import metrics from "../assets/Metrics";
import { AppText, FIFTEEN, OUTFIT_REGULAR, PLAYFAIR_BOLD, TWENTY, WHITE } from "./AppText";
import FrameButton from "../components/Onboarding/FrameButton";

const CREAM = "#F2EDE7";
const MUTED = "#A9A6A8";
/** The pictures (unmatch) are 1044x519 */
const IMAGE_RATIO = 519 / 1044;

interface ThemedConfirmDialogProps {
  visible: boolean;
  /** Picture across the top of the card (optional) */
  image?: any;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Inner card only, for screens that already have their own Modal around several dialogs */
export const ConfirmCard = ({ image, title, message, confirmLabel, cancelLabel = "No, cancel", onConfirm, onCancel }: Omit<ThemedConfirmDialogProps, "visible">) => (
  <View style={styles.backdrop}>
    <View style={styles.card}>
      {image ? <FastImage source={image} resizeMode="cover" style={styles.image} /> : null}
      <View style={styles.body}>
        {/* One text: long names wrap onto the next line instead of overlapping */}
        <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
          {title}
        </AppText>
        {message ? (
          <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.message}>
            {message}
          </AppText>
        ) : null}
        <View style={styles.buttons}>
          <FrameButton pill label={cancelLabel} onPress={onCancel} style={styles.button} />
          <FrameButton pill label={confirmLabel} active onPress={onConfirm} style={styles.button} />
        </View>
      </View>
    </View>
  </View>
);

/** Yes / no popup in the dark theme (same card as the Settings popups), with an optional picture on top. */
const ThemedConfirmDialog = ({ visible, ...card }: ThemedConfirmDialogProps) => (
  <Modal animationType="fade" transparent statusBarTranslucent visible={visible} onRequestClose={card.onCancel}>
    <ConfirmCard {...card} />
  </Modal>
);

export default ThemedConfirmDialog;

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
    overflow: "hidden",
  },
  image: {
    width: "100%",
    aspectRatio: 1 / IMAGE_RATIO,
  },
  body: {
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp1,
    paddingBottom: metrics.hp3,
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
    marginTop: metrics.hp3,
  },
  button: {
    flex: 1,
    marginHorizontal: metrics.hp0_5,
  },
});
