import React, { useEffect, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Modal, Platform, StyleSheet, TextInput, TouchableWithoutFeedback, View } from "react-native";
import metrics from "../../../../assets/Metrics";
import { AppText, fontSize, OUTFIT_REGULAR, PLAYFAIR_BOLD, TWELVE, TWENTY, WHITE } from "../../../../common/AppText";
import FrameButton from "../../../../components/Onboarding/FrameButton";
import { OutfitRegular } from "../../../../theme/typography";
import { blockedContactMessage, findBlockedContact } from "../../../../utils/bioContactFilter";

const MAX_BIO_LENGTH = 200;
const CREAM = "#F2EDE7";
const MUTED = "#A9A6A8";
const ACCENT = "#E6B7A8";
const DANGER = "#E5534B";

interface EditBioModalProps {
  visible: boolean;
  /** Bio shown when the modal opens */
  initialBio: string;
  onClose: () => void;
  onSave: (bio: string) => void;
}

/** Edit-bio dialog (dark theme, same card as the Settings popups): a 200 character text box with Cancel / Update. */
const EditBioModal = ({ visible, initialBio, onClose, onSave }: EditBioModalProps) => {
  const [bio, setBio] = useState(initialBio);
  const [error, setError] = useState("");

  // Start from the saved bio every time the dialog opens
  useEffect(() => {
    if (visible) {
      setBio(initialBio);
      setError("");
    }
  }, [visible, initialBio]);

  const submit = () => {
    const trimmed = bio.trim();
    if (trimmed.length === 0) {
      setError("Bio cannot be empty.");
      return;
    }
    // No Telegram / Instagram / WhatsApp IDs, links or @usernames
    const contact = findBlockedContact(trimmed);
    if (contact) {
      setError(blockedContactMessage(contact));
      return;
    }
    onSave(trimmed);
  };

  // Android back: with the keyboard open the first press only closes the keyboard, the next one closes the dialog
  const onRequestClose = () => {
    if (Keyboard.isVisible()) {
      Keyboard.dismiss();
      return;
    }
    onClose();
  };

  return (
    <Modal animationType="fade" transparent statusBarTranslucent visible={visible} onRequestClose={onRequestClose}>
      {/* Tapping anywhere outside the text box closes the keyboard */}
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.backdrop}>
          <View style={styles.card}>
            <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
              Edit Bio
            </AppText>

            <View style={styles.inputBox}>
              <TextInput
                allowFontScaling={false}
                style={styles.input}
                multiline
                maxLength={MAX_BIO_LENGTH}
                autoFocus={true}
                blurOnSubmit={false}
                placeholder="Write something about yourself..."
                placeholderTextColor="#6E7380"
                selectionColor={ACCENT}
                value={bio}
                onChangeText={(text) => {
                  setBio(text);
                  setError("");
                }}
              />
              <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={[styles.counter, bio.length >= MAX_BIO_LENGTH && styles.dangerText]}>
                {bio.length} / {MAX_BIO_LENGTH}
              </AppText>
            </View>

            {error ? (
              <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={[styles.error, styles.dangerText]}>
                {error}
              </AppText>
            ) : null}

            <View style={styles.buttons}>
              <FrameButton pill label="Cancel" onPress={onClose} style={styles.button} />
              <FrameButton pill label="Update" active onPress={submit} style={styles.button} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

export default EditBioModal;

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
  },
  title: {
    color: CREAM,
    textAlign: "center",
    marginBottom: metrics.hp2,
  },
  // Same box colour as the bio on the profile views
  inputBox: {
    backgroundColor: "#443F49",
    borderRadius: metrics.hp1_5,
    paddingHorizontal: metrics.hp1_5,
    paddingVertical: metrics.hp1_2,
  },
  input: {
    color: CREAM,
    fontSize: fontSize(15),
    fontFamily: OutfitRegular,
    minHeight: metrics.hp12,
    textAlignVertical: "top",
    padding: 0,
  },
  counter: {
    alignSelf: "flex-end",
    marginTop: metrics.hp1,
    color: MUTED,
  },
  dangerText: {
    color: DANGER,
  },
  error: {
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
