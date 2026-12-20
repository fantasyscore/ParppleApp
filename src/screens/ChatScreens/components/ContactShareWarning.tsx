import React, { memo } from "react";
import { Modal, StyleSheet, View } from "react-native";
import metrics from "../../../assets/Metrics";
import { colors } from "../../../theme/colors";
import { Screen } from "../../../theme/dimens";
import { AppText, BLACK, INTER_MEDIUM, INTER_SEMI_BOLD, OPECITY, SCHEHERAZADE_BOLD, TEN, TWELVE, TWENTY, WHITE } from "../../../common/AppText";
import { TouchableOpacityView } from "../../../common/TouchableOpacityView";
import { CONTACT_TYPE_LABELS, ContactType } from "../../../utils/contactDetection";

// Dark theme, like the other popups in a chat (unmatch / block / delete)
const ACCENT = "#E6B7A8";

interface ContactShareWarningProps {
  visible: boolean;
  /** What was found in the message (shown as chips so the user knows why it was not sent) */
  types: ContactType[];
  /** Closes the popup; the text stays in the message box to edit */
  onClose: () => void;
}

/**
 * Shown when the message about to be sent holds personal contact details (a phone number, UPI id, or a Telegram /
 * WhatsApp / Instagram ID). Such a message cannot be sent: the user can
 * only go back and edit it. Kept outside the chat list so opening it never re-renders the messages.
 */
const ContactShareWarning = ({ visible, types, onClose }: ContactShareWarningProps) => (
  <Modal animationType="fade" transparent statusBarTranslucent visible={visible} onRequestClose={onClose}>
    <View style={styles.backdrop}>
      <View style={styles.card}>
        <AppText style={styles.center} type={TWENTY} weight={SCHEHERAZADE_BOLD} color={WHITE}>
          Message not sent
        </AppText>

        {types.length > 0 && (
          <View style={styles.chips}>
            {types.map((type) => (
              <View key={type} style={styles.chip}>
                <AppText type={TEN} weight={INTER_SEMI_BOLD} color={BLACK}>
                  {CONTACT_TYPE_LABELS[type]}
                </AppText>
              </View>
            ))}
          </View>
        )}

        <AppText style={[styles.center, styles.body]} type={TWELVE} weight={INTER_MEDIUM} color={OPECITY}>
          You can't share your personal details on this platform: phone numbers, UPI IDs, and Telegram, WhatsApp or
          Instagram IDs. Please remove them from your message and try again.
        </AppText>
        <AppText style={[styles.center, styles.note]} type={TEN} weight={INTER_MEDIUM} color={OPECITY}>
          Never share OTPs or send money to someone you met here.
        </AppText>

        <TouchableOpacityView onPress={onClose} style={[styles.button, styles.primaryButton]}>
          <AppText color={BLACK} weight={INTER_SEMI_BOLD} type={TWELVE}>
            Okay, edit message
          </AppText>
        </TouchableOpacityView>
      </View>
    </View>
  </Modal>
);

export default memo(ContactShareWarning);

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.transparentBlack,
    paddingHorizontal: metrics.hp2,
  },
  card: {
    backgroundColor: "#212123",
    width: Screen.Width / 1.2,
    borderRadius: metrics.hp2,
    paddingVertical: metrics.hp3,
    paddingHorizontal: metrics.hp2,
  },
  center: {
    textAlign: "center",
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    marginTop: metrics.hp1,
    gap: metrics.hp0_8,
  },
  chip: {
    backgroundColor: ACCENT,
    borderRadius: metrics.hp2,
    paddingHorizontal: metrics.hp1_2,
    paddingVertical: metrics.hp0_5,
  },
  body: {
    marginTop: metrics.hp1_5,
  },
  note: {
    marginTop: metrics.hp1,
  },
  button: {
    height: metrics.hp5,
    borderRadius: metrics.hp4,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    width: "80%",
    borderWidth: 1,
  },
  primaryButton: {
    backgroundColor: ACCENT,
    borderColor: "#E6B7A810",
    marginTop: metrics.hp3,
  },
});
