import React from "react";
import { ImageBackground, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import FastImage from "react-native-fast-image";
import metrics from "../../../assets/Metrics";
import { AppText, FIFTEEN, OUTFIT_BOLD, OUTFIT_MEDIUM, OUTFIT_REGULAR, TWENTY_FOUR, WHITE } from "../../../common/AppText";
import { editProfileButtonBg, premiumCardBg } from "../../../helper/ImageAssets";
import NavigationService from "../../../navigation/NavigationService";
import { NAVIGATION_SUBSCRIPTION_SCREEN } from "../../../navigation/routes";
import { Screen } from "../../../theme/dimens";
import { PremiumLockText } from "./engagementConfig";
import { useTabBarInset } from '../../../common/CustomTabBarAndroid';

// Everything is laid out on the 1170px-wide design, scaled to the screen width, so the badge sits exactly where it is in
// the artwork (the artwork holds the top half of the design's badge; ours is drawn over it)
const K = Screen.Width / 1170;
const ART_HEIGHT = 1190 * K;
const BADGE_SIZE = 276 * K;
const CARD_SIDE = 57 * K;
/** The card (and its badge) sits this much higher, over the bottom of the photos */
const CARD_LIFT = 90 * K;
/** Space kept free at the bottom for the bottom tab bar, which is drawn over the screen */
const TAB_BAR_SPACE = metrics.hp11;

const goToSubscription = () => NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN);

/**
 * Likes / Visitors for a man whose profile is hidden and who has no subscription: blurred, locked photos, and a card
 * with the tab's badge, what premium unlocks and "Unlock with premium" (to the subscription). Same on both tabs.
 */
const EngagementPremiumLock = ({ content }: { content: PremiumLockText }) => {
  // The tab bar over the content's end is taller by the system navigation bar (3-button navigation)
  const tabBarInset = useTabBarInset();
  return (
  <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingBottom: TAB_BAR_SPACE + tabBarInset }]}>
    <FastImage source={content.art} resizeMode="stretch" style={styles.art} />
    <ImageBackground source={premiumCardBg} resizeMode="stretch" style={styles.card}>
      <AppText type={TWENTY_FOUR} weight={OUTFIT_BOLD} color={WHITE} style={styles.title}>
        {content.title}
      </AppText>
      <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.subtitle}>
        {content.subtitle}
      </AppText>
      <TouchableOpacity activeOpacity={0.8} onPress={goToSubscription} style={styles.buttonTouch}>
        <ImageBackground source={editProfileButtonBg} resizeMode="stretch" style={styles.button}>
          <AppText type={FIFTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.buttonText}>
            Unlock with premium
          </AppText>
        </ImageBackground>
      </TouchableOpacity>
    </ImageBackground>
    {/* Badge straddling the card's top edge */}
    <View style={styles.badge}>
      <FastImage source={content.icon} resizeMode="contain" style={styles.badgeIcon} />
    </View>
  </ScrollView>
  );
};

export default EngagementPremiumLock;

const styles = StyleSheet.create({
  content: {
    paddingBottom: TAB_BAR_SPACE,
  },
  art: {
    width: Screen.Width,
    height: ART_HEIGHT,
  },
  card: {
    marginHorizontal: CARD_SIDE,
    marginTop: -CARD_LIFT,
    paddingTop: BADGE_SIZE / 2 + metrics.hp2,
    paddingBottom: metrics.hp3,
    paddingHorizontal: metrics.hp2,
    alignItems: "center",
  },
  badge: {
    position: "absolute",
    // Centred on the card's top edge (the end of the artwork)
    top: ART_HEIGHT - CARD_LIFT - BADGE_SIZE / 2,
    alignSelf: "center",
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_SIZE / 2,
    backgroundColor: "#141416",
    borderWidth: 2,
    borderColor: "#E6B7A8",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeIcon: {
    width: BADGE_SIZE * 0.5,
    height: BADGE_SIZE * 0.5,
  },
  title: {
    color: "#1A1A1A",
    textAlign: "center",
  },
  subtitle: {
    color: "#5A5450",
    textAlign: "center",
    lineHeight: 22,
    marginTop: metrics.hp1,
    paddingHorizontal: metrics.hp1,
  },
  buttonTouch: {
    marginTop: metrics.hp2_5,
    alignSelf: "stretch",
    marginHorizontal: metrics.hp3,
  },
  button: {
    height: metrics.hp6,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: {
    color: "#1A1A1A",
  },
});
