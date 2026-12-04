import React, { memo } from "react";
import { ImageBackground, LayoutChangeEvent, ScrollView, StyleSheet, TouchableOpacity } from "react-native";
import FastImage from "react-native-fast-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import metrics from "../../../../assets/Metrics";
import { AppText, OUTFIT_MEDIUM, THIRTEEN, WHITE } from "../../../../common/AppText";
import { homeChipDark, homeChipPeach, homeFilterIcon, homeHeaderBg } from "../../../../helper/ImageAssets";

export type HomeFilter = "all" | "nearby" | "verified" | "online";

const FILTERS: { key: HomeFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "nearby", label: "Near By" },
  { key: "online", label: "Online" },
  { key: "verified", label: "Verified" },
];

const CREAM = "#F2EDE7";

/**
 * Height of the top bar under the status bar. Every screen with this wavy header (Home, the full profile view) uses it,
 * so the header is the same height everywhere.
 */
export const TOP_BAR_HEIGHT = metrics.hp1 + metrics.hp4 + metrics.hp2_5;
/** Space under the bar's content for the wavy bottom edge */
export const TOP_BAR_PADDING_BOTTOM = metrics.hp2_5;
/** Moves the header content a little lower (closer to the wavy edge), like the Likes / Visitors header */
export const TOP_BAR_CONTENT_SHIFT = metrics.hp0_8;
const DARK_TEXT = "#1A1A1A";

interface HomeFilterTabsProps {
  selected: HomeFilter;
  onSelect: (filter: HomeFilter) => void;
  onFilterPress: () => void;
  /** Reports the bar's height (the feed leaves that much room above its first card) */
  onLayout?: (event: LayoutChangeEvent) => void;
}

/**
 * Home's top bar: the filter button, then the All / Near By / Online / Verified pills.
 * It floats over the feed: Home slides it away while scrolling down and brings it back on scrolling up.
 */
const HomeFilterTabs = ({ selected, onSelect, onFilterPress, onLayout }: HomeFilterTabsProps) => {
  const insets = useSafeAreaInsets();
  return (
    <ImageBackground source={homeHeaderBg} resizeMode="stretch" onLayout={onLayout} style={[styles.bar, { height: insets.top + TOP_BAR_HEIGHT, paddingTop: insets.top + metrics.hp1 + TOP_BAR_CONTENT_SHIFT }]}>
      <TouchableOpacity activeOpacity={0.7} onPress={onFilterPress} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        <FastImage source={homeFilterIcon} resizeMode="contain" style={styles.filterIcon} />
      </TouchableOpacity>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
        {FILTERS.map((filter) => {
          const active = selected === filter.key;
          return (
            <TouchableOpacity key={filter.key} activeOpacity={0.8} onPress={() => onSelect(filter.key)}>
              {/* Two ready-coloured pill images, no tintColor (iOS can draw a tinted image in the system blue) */}
              <ImageBackground source={active ? homeChipPeach : homeChipDark} resizeMode="stretch" style={styles.pill}>
                <AppText type={THIRTEEN} weight={OUTFIT_MEDIUM} color={WHITE} numberOfLines={1} style={{ color: active ? DARK_TEXT : CREAM }}>
                  {filter.label}
                </AppText>
              </ImageBackground>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </ImageBackground>
  );
};

export default memo(HomeFilterTabs);

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: metrics.hp2,
    // Room for the wavy bottom edge of the background below the pills
    paddingBottom: TOP_BAR_PADDING_BOTTOM - TOP_BAR_CONTENT_SHIFT,
  },
  filterIcon: {
    height: metrics.hp3,
    width: metrics.hp3,
    marginRight: metrics.hp1_5,
  },
  pills: {
    alignItems: "center",
    gap: metrics.hp1,
    // A little space between the filter icon and the first pill ("All")
    paddingLeft: metrics.hp1,
    paddingRight: metrics.hp2,
  },
  pill: {
    height: metrics.hp4,
    minWidth: metrics.hp5,
    paddingHorizontal: metrics.hp1_8,
    alignItems: "center",
    justifyContent: "center",
  },
});
