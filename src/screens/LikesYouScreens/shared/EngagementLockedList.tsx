import React from "react";
import { FlatList, Image, StyleSheet, TouchableOpacity, View } from "react-native";
import FastImage from "react-native-fast-image";
import metrics from "../../../assets/Metrics";
import { AppText, EIGHTEEN, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, THIRTEEN, TWELVE, WHITE } from "../../../common/AppText";
import FrameButton from "../../../components/Onboarding/FrameButton";
import { middleOfList } from "../../../helper/ImageAssets";
import { dummyProfileFor } from '../../../helper/profileImage';
import NavigationService from "../../../navigation/NavigationService";
import { NAVIGATION_SUBSCRIPTION_SCREEN } from "../../../navigation/routes";
import { LockedListText } from "./engagementConfig";
import { useTabBarInset } from '../../../common/CustomTabBarAndroid';

const CREAM = "#F2EDE7";
const ACCENT = "#E6B7A8";
const PLACEHOLDER = "#3A3A3D";
/** Space kept free at the bottom for the bottom tab bar, which is drawn over the screen */
const TAB_BAR_SPACE = metrics.hp10;

const goToSubscription = () => NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN);

const keyExtractor = (item: any, index: number) => item?._id ?? `locked-${index}`;

/** One hidden visitor: blurred photo, "Someone viewed you" and grey bars where the details would be */
const LockedRow = ({ item, rowTitle }: { item: any; rowTitle: string }) => {
  const photo = item?.profilePicture?.[0]?.url;
  return (
    <TouchableOpacity activeOpacity={0.8} onPress={goToSubscription} style={styles.row}>
      <View style={styles.avatarRing}>
        {photo ? (
          // resizeMethod "resize": decoded at the avatar's size, not the full photo, before blurring
          <Image source={{ uri: photo }} blurRadius={40} resizeMethod="resize" style={styles.avatar} />
        ) : (
          <FastImage source={dummyProfileFor(item?.gender)} style={styles.avatar} />
        )}
      </View>
      <View style={styles.rowText}>
        <AppText type={EIGHTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.creamText}>
          {rowTitle}
        </AppText>
        <View style={styles.bars}>
          <View style={[styles.bar, { width: metrics.hp7_5 }]} />
          <View style={[styles.bar, { width: metrics.hp10_5 }]} />
          <View style={[styles.bar, { width: metrics.hp4_5 }]} />
        </View>
      </View>
    </TouchableOpacity>
  );
};

const Divider = () => <FastImage source={middleOfList} resizeMode="stretch" style={styles.divider} />;

/**
 * "Likes You" / "Viewed You" with profiles, for a man whose profile is published but who has no subscription: who they are stays
 * hidden. A banner with the count, one blurred row per visitor, and a button to the subscription.
 */
const EngagementLockedList = ({ profiles, text }: { profiles: any[]; text: LockedListText }) => {
  // The tab bar over the button is taller by the system navigation bar (3-button navigation)
  const tabBarInset = useTabBarInset();
  return (
  <View style={styles.container}>
    <FlatList
      data={profiles}
      keyExtractor={keyExtractor}
      renderItem={({ item }) => <LockedRow item={item} rowTitle={text.rowTitle} />}
      ItemSeparatorComponent={Divider}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.listContent}
      ListHeaderComponent={
        <TouchableOpacity activeOpacity={0.8} onPress={goToSubscription} style={styles.banner}>
          <FastImage source={text.bannerIcon} resizeMode="contain" style={styles.bannerIcon} />
          <View style={styles.bannerText}>
            <AppText type={EIGHTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.accentText}>
              {text.bannerTitle(profiles.length)}
            </AppText>
            <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.creamText}>
              {text.bannerSubtitle}
            </AppText>
          </View>
        </TouchableOpacity>
      }
    />
    <View style={[styles.footer, { paddingBottom: TAB_BAR_SPACE + metrics.hp1 + tabBarInset }]}>
      <FrameButton label={text.buttonLabel} active onPress={goToSubscription} />
      <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.caption}>
        {text.caption}
      </AppText>
    </View>
  </View>
  );
};

export default EngagementLockedList;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  creamText: {
    color: CREAM,
  },
  accentText: {
    color: ACCENT,
  },
  listContent: {
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp2,
    paddingBottom: metrics.hp2,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#372B27",
    borderWidth: 1,
    borderColor: "#C9736B4D",
    borderRadius: metrics.hp2,
    paddingHorizontal: metrics.hp2,
    paddingVertical: metrics.hp1_5,
    marginBottom: metrics.hp2,
  },
  bannerIcon: {
    height: metrics.hp4,
    width: metrics.hp4,
    marginRight: metrics.hp1_5,
  },
  bannerText: {
    flex: 1,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: metrics.hp1,
  },
  avatarRing: {
    height: metrics.hp10,
    width: metrics.hp10,
    borderRadius: metrics.hp50,
    borderWidth: 1.5,
    borderColor: "#D9A95A",
    overflow: "hidden",
  },
  avatar: {
    width: "100%",
    height: "100%",
  },
  rowText: {
    flex: 1,
    marginLeft: metrics.hp2,
  },
  bars: {
    flexDirection: "row",
    gap: metrics.hp0_8,
    marginTop: metrics.hp1,
  },
  bar: {
    height: metrics.hp2_5,
    borderRadius: metrics.hp50,
    backgroundColor: PLACEHOLDER,
  },
  divider: {
    height: metrics.hp1_9,
    width: "100%",
    marginVertical: metrics.hp1_5,
  },
  footer: {
    paddingTop: metrics.hp1,
    paddingBottom: TAB_BAR_SPACE + metrics.hp1,
  },
  caption: {
    color: "#8A8789",
    textAlign: "center",
    marginTop: metrics.hp1_5,
  },
});
