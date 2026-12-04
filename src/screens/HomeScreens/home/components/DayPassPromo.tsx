import React, { useState } from "react";
import { Modal, Pressable, StyleSheet, TouchableOpacity, View } from "react-native";
import FastImage from "react-native-fast-image";
import metrics from "../../../../assets/Metrics";
import { dayPassBadge, dayPassTicket, profileCloseIcon } from "../../../../helper/ImageAssets";
import { Screen } from "../../../../theme/dimens";

/** Same box as the scroll-to-top button below it (hp7); the badge image (204 x 222) fits inside. The ticket is 1049 x 505 */
const BADGE_WIDTH = metrics.hp7;
const BADGE_HEIGHT = metrics.hp7;
const TICKET_WIDTH = Screen.Width - metrics.hp3 * 2;
const TICKET_HEIGHT = TICKET_WIDTH * (505 / 1049);

/**
 * 1 Day Pass promo on Home: a small "₹99 / 1 DAY" badge floating above the scroll-to-top button; tapping it shows the
 * ticket over a dimmed screen. Display only for now (no API yet): the ticket itself does nothing.
 */
const DayPassPromo = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <TouchableOpacity activeOpacity={0.85} onPress={() => setOpen(true)} style={styles.badge}>
        <FastImage source={dayPassBadge} resizeMode="contain" style={styles.badgeImage} />
      </TouchableOpacity>

      <Modal transparent animationType="fade" statusBarTranslucent visible={open} onRequestClose={() => setOpen(false)}>
        {/* Tapping outside the ticket closes it too */}
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <View style={styles.ticketArea}>
            <TouchableOpacity
              onPress={() => setOpen(false)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={styles.close}
            >
              <FastImage source={profileCloseIcon} resizeMode="contain" style={styles.closeIcon} />
            </TouchableOpacity>
            <FastImage source={dayPassTicket} resizeMode="contain" style={styles.ticket} />
          </View>
        </Pressable>
      </Modal>
    </>
  );
};

export default DayPassPromo;

const styles = StyleSheet.create({
  // Above the scroll-to-top button (bottom hp12, hp7 tall), on the right
  badge: {
    position: "absolute",
    right: metrics.hp2,
    bottom: metrics.hp12 + metrics.hp7 + metrics.hp1,
    zIndex: 999,
    elevation: 12,
  },
  badgeImage: {
    width: BADGE_WIDTH,
    height: BADGE_HEIGHT,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(12, 12, 14, 0.8)",
    alignItems: "center",
    justifyContent: "center",
  },
  ticketArea: {
    width: TICKET_WIDTH,
  },
  close: {
    alignSelf: "flex-end",
    marginBottom: metrics.hp1_5,
  },
  closeIcon: {
    height: metrics.hp4,
    width: metrics.hp4,
  },
  ticket: {
    width: TICKET_WIDTH,
    height: TICKET_HEIGHT,
  },
});
