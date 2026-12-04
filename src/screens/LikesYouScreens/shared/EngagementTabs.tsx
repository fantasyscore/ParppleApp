import React from "react";
import { ImageBackground, StyleSheet, TouchableOpacity, View } from "react-native";
import FastImage from "react-native-fast-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import metrics from "../../../assets/Metrics";
import { homeHeaderBg, tabUnderline } from "../../../helper/ImageAssets";
import { TOP_BAR_CONTENT_SHIFT, TOP_BAR_HEIGHT, TOP_BAR_PADDING_BOTTOM } from "../../HomeScreens/home/components/HomeFilterTabs";
import { EngagementTab } from "./engagementConfig";
import StatusBarBackdrop from "../../../common/StatusBarBackdrop";

/** The hand-lettered titles are 92px tall; their width comes from each image's own ratio */
const TITLE_HEIGHT = metrics.hp3_5;
const TITLE_SOURCE_HEIGHT = 92;

interface EngagementTabsProps {
  tabs: [EngagementTab, EngagementTab];
  selected: string;
  onSelect: (key: string) => void;
}

/**
 * Header of the Likes / Visitors screens: the same wavy bar (and height) as Home, split in two tabs. Each tab is a
 * hand-lettered title, cream when selected (with a line under it), grey otherwise.
 */
const EngagementTabs = ({ tabs, selected, onSelect }: EngagementTabsProps) => {
  const insets = useSafeAreaInsets();
  return (
    <ImageBackground
      source={homeHeaderBg}
      resizeMode="stretch"
      style={[styles.bar, { height: insets.top + TOP_BAR_HEIGHT, paddingTop: insets.top + metrics.hp1 }]}
    >
      <StatusBarBackdrop />
      {tabs.map((tab) => {
        const active = selected === tab.key;
        return (
          <TouchableOpacity key={tab.key} activeOpacity={0.8} onPress={() => onSelect(tab.key)} style={styles.tab}>
            <FastImage
              source={active ? tab.activeImage : tab.image}
              resizeMode="contain"
              style={{ height: TITLE_HEIGHT, width: TITLE_HEIGHT * (tab.imageWidth / TITLE_SOURCE_HEIGHT) }}
            />
            {/* Line under the selected tab; an empty space of the same size keeps both titles level */}
            {active ? (
              <FastImage source={tabUnderline} resizeMode="stretch" style={styles.underline} />
            ) : (
              <View style={styles.underline} />
            )}
          </TouchableOpacity>
        );
      })}
    </ImageBackground>
  );
};

export default EngagementTabs;

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: metrics.hp2,
    // Titles and the active line sit lower, closer to the wavy edge
    paddingBottom: TOP_BAR_PADDING_BOTTOM - metrics.hp1 - TOP_BAR_CONTENT_SHIFT,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    height: "100%",
  },
  underline: {
    width: "90%",
    height: metrics.hp0_5,
    marginTop: metrics.hp0_8,
  },
});
