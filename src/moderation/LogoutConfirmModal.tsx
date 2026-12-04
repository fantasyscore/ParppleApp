import React, { useState } from "react";
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useDispatch } from "react-redux";
import { logoutUser } from "../actions/sessionActions";
import { fontSize } from "../common/AppText";
import { interBold, interMedium, interSemiBold } from "../theme/typography";

/**
 * "Log out? Yes / No" popup for the lock screens (account blocked, photo warning). Same wording as the Settings
 * one, in the light style of these screens. Yes calls the logout API and ends the session.
 */
const LogoutConfirmModal = ({ visible, onClose }: { visible: boolean; onClose: () => void }) => {
  const dispatch = useDispatch();
  const [loggingOut, setLoggingOut] = useState(false);

  const close = () => {
    if (!loggingOut) onClose();
  };

  const confirm = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    // Calls the logout API, then logs out on the phone even if the API failed
    await dispatch(logoutUser());
  };

  return (
    <Modal animationType="fade" transparent statusBarTranslucent visible={visible} onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title} allowFontScaling={false}>Logout</Text>
          <Text style={styles.message} allowFontScaling={false}>Are you sure you want to log out of Parpple?</Text>
          <View style={styles.row}>
            <TouchableOpacity
              style={[styles.button, styles.noButton, loggingOut && styles.dim]}
              onPress={close}
              disabled={loggingOut}
              activeOpacity={0.85}
            >
              <Text style={[styles.buttonText, { color: "#F2EDE7" }]} allowFontScaling={false}>No</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.yesButton, loggingOut && styles.dim]}
              onPress={confirm}
              disabled={loggingOut}
              activeOpacity={0.85}
            >
              {loggingOut ? (
                <ActivityIndicator color="#1A1A1A" />
              ) : (
                <Text style={[styles.buttonText, { color: "#1A1A1A" }]} allowFontScaling={false}>Yes</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(12, 12, 14, 0.8)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: "#2A2A2D",
    borderRadius: 22,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 20,
  },
  title: { textAlign: "center", color: "#F2EDE7", fontFamily: interBold, fontSize: fontSize(18) },
  message: {
    marginTop: 8,
    textAlign: "center",
    color: "#A9A6A8",
    fontFamily: interMedium,
    fontSize: fontSize(13),
    lineHeight: fontSize(19),
  },
  row: { flexDirection: "row", gap: 12, marginTop: 22 },
  button: { flex: 1, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  noButton: { backgroundColor: "#212123", borderWidth: 1, borderColor: "#FFFFFF26" },
  yesButton: { backgroundColor: "#E6B7A8" },
  buttonText: { fontFamily: interSemiBold, fontSize: fontSize(14) },
  dim: { opacity: 0.6 },
});

export default LogoutConfirmModal;
