import React, { useState } from "react";
import { useSelector } from "react-redux";
import { Modal, Pressable, StyleSheet, TouchableOpacity, View } from "react-native";
import FastImage from "react-native-fast-image";
import metrics from "../../../../assets/Metrics";
import { dayPassBadge, dayPassTicket, profileCloseIcon } from "../../../../helper/ImageAssets";
import { Screen } from "../../../../theme/dimens";
import { useOneDayPassEnabled } from "../../../../appConfig/appConfig";
import { canBuyDayPass } from "../../../../utils/profile";
import NavigationService from "../../../../navigation/NavigationService";
import { NAVIGATION_SUBSCRIPTION_SCREEN } from "../../../../navigation/routes";
import { ONE_DAY_PASS_SKU } from "../../../ProfileScreens/subscription/pricing";
import { useTabBarInset } from '../../../../common/CustomTabBarAndroid';

/** Same box as the scroll-to-top button below it (hp7); the badge image (204 x 222) fits inside. The ticket is 1049 x 505 */
const BADGE_WIDTH = metrics.hp7;
const BADGE_HEIGHT = metrics.hp7;
const TICKET_WIDTH = Screen.Width - metrics.hp3 * 2;
const TICKET_HEIGHT = TICKET_WIDTH * (505 / 1049);

/**
 * 1 Day Pass promo on Home: a small "₹99 / 1 DAY" badge floating above the scroll-to-top button; tapping it shows the
 * ticket over a dimmed screen, and tapping the ticket opens the Subscription screen with the pass selected.
 * Shown only while the admin shows the pass (CMS → App settings → Plans) and the user can buy one (no paid plan or
 * pass running), the same rules as the pass card on the Subscription screen. Men only: women don't see it.
 * `hidden`: not shown for now (Home: the Unlock Profiles banner is on screen, the badge would sit on it).
 */
const DayPassPromo = ({ hidden = false }: { hidden?: boolean }) => {
  const [open, setOpen] = useState(false);
  const userData = useSelector((state: any) => state?.auth?.userData);
  const enabled = useOneDayPassEnabled();
  const tabBarInset = useTabBarInset();

  if (hidden || !enabled || !userData || userData.gender !== 'male' || !canBuyDayPass(userData)) return null;

  const buyPass = () => {
    setOpen(false);
    NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN, { selectPlanId: ONE_DAY_PASS_SKU });
  };

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => setOpen(true)}
        // Above the scroll-to-top button, which moves up with the system navigation bar
        style={[styles.badge, { bottom: metrics.hp12 + metrics.hp7 + metrics.hp1 + tabBarInset }]}
      >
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
            <TouchableOpacity activeOpacity={0.9} onPress={buyPass}>
              <FastImage source={dayPassTicket} resizeMode="contain" style={styles.ticket} />
            </TouchableOpacity>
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
