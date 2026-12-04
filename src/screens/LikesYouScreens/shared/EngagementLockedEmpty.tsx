import React from "react";
import { StyleSheet, View } from "react-native";
import FastImage from "react-native-fast-image";
import metrics from "../../../assets/Metrics";
import { AppText, FIFTEEN, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, TWENTY_FOUR, WHITE } from "../../../common/AppText";
import FrameButton from "../../../components/Onboarding/FrameButton";
import NavigationService from "../../../navigation/NavigationService";
import { NAVIGATION_PEOPLE_SCREEN } from "../../../navigation/routes";
import { Screen } from "../../../theme/dimens";
import { LockedEmptyText } from "./engagementConfig";

/** The artwork is cut from the 1170px-wide design: 1170 x 1150 */
const ART_HEIGHT = Screen.Width * (1150 / 1170);

type LockedEmptyContent = LockedEmptyText;

/**
 * Empty Likes / Visitors tab for a woman (men's photos), or for a man whose profile is published but who has no
 * subscription (women's photos):
 * two blurred, locked photos with the tab's badge, a title, a line of text and "Discover Profiles" (to Explore).
 */
const EngagementLockedEmpty = ({ content, forWoman = false }: { content: LockedEmptyContent; forWoman?: boolean }) => (
  <View style={styles.container}>
    <FastImage source={forWoman ? content.imageForWomen : content.image} resizeMode="contain" style={styles.art} />
    <AppText type={TWENTY_FOUR} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.title}>
      {content.title}
    </AppText>
    <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.subtitle}>
      {content.subtitle}
    </AppText>
    <FrameButton label="Discover Profiles" active onPress={() => NavigationService.navigate(NAVIGATION_PEOPLE_SCREEN)} style={styles.button} />
  </View>
);

export default EngagementLockedEmpty;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
  },
  art: {
    width: Screen.Width,
    height: ART_HEIGHT,
    marginTop: metrics.hp2,
  },
  title: {
    color: "#F2EDE7",
    textAlign: "center",
    // Pulled up into the empty space at the bottom of the artwork, close under the badge
    marginTop: -metrics.hp2,
    paddingHorizontal: metrics.hp2,
  },
  subtitle: {
    color: "#A9A6A8",
    textAlign: "center",
    lineHeight: 24,
    marginTop: metrics.hp1,
    paddingHorizontal: metrics.hp6,
  },
  button: {
    width: "60%",
    alignSelf: "center",
    marginTop: metrics.hp3,
  },
});
