import React, { useState } from "react";
import { ImageBackground, Keyboard, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import FastImage from "react-native-fast-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import metrics from "../assets/Metrics";
import { AppText, EIGHTEEN, fontSize, OUTFIT_MEDIUM, WHITE } from "./AppText";
import { TouchableOpacityView } from "./TouchableOpacityView";
import StatusBarBackdrop from "./StatusBarBackdrop";
import CloseCross from "./CloseCross";
import NavigationService from "../navigation/NavigationService";
import { chatBackIcon, chatSearchIcon, homeHeaderBg } from "../helper/ImageAssets";
import { OutfitRegular } from "../theme/typography";
import { TOP_BAR_CONTENT_SHIFT, TOP_BAR_HEIGHT, TOP_BAR_PADDING_BOTTOM } from "../screens/HomeScreens/home/components/HomeFilterTabs";

const CREAM = "#F2EDE7";

interface HeaderSearch {
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
}

/**
 * Header of the pages opened from Settings / Chats: back arrow and title on the same wavy bar (and height) as Home and
 * Settings, with the dark strip behind the status bar.
 * `search`: a search icon on the right. Tapping it swaps the title for a search box (same as the Chats screen's
 * "Messages" header); the cross closes it and clears the search.
 */
const BackHeader = ({ title, onBack, search }: { title: string; onBack?: () => void; search?: HeaderSearch }) => {
  const insets = useSafeAreaInsets();
  const [searchOpen, setSearchOpen] = useState(false);
  const goBack = onBack ?? (() => NavigationService.goBack());

  const toggleSearch = () => {
    if (searchOpen) {
      Keyboard.dismiss();
      search?.onChange("");
    }
    setSearchOpen(!searchOpen);
  };

  return (
    <ImageBackground
      source={homeHeaderBg}
      resizeMode="stretch"
      style={[styles.header, { height: insets.top + TOP_BAR_HEIGHT, paddingTop: insets.top + metrics.hp1 + TOP_BAR_CONTENT_SHIFT }]}
    >
      <StatusBarBackdrop />
      {searchOpen && search ? (
        <View style={styles.back}>
          <TouchableOpacityView onPress={goBack}>
            <FastImage source={chatBackIcon} resizeMode="contain" style={styles.backIcon} />
          </TouchableOpacityView>
          <View style={styles.searchBox}>
            <FastImage source={chatSearchIcon} resizeMode="contain" style={styles.searchBoxIcon} />
            <TextInput
              allowFontScaling={false}
              autoFocus
              value={search.value}
              onChangeText={search.onChange}
              placeholder={search.placeholder ?? "Search"}
              placeholderTextColor="#6E7380"
              selectionColor="#E6B7A8"
              returnKeyType="search"
              style={styles.searchInput}
            />
          </View>
        </View>
      ) : (
        <TouchableOpacityView onPress={goBack} style={styles.back}>
          <FastImage source={chatBackIcon} resizeMode="contain" style={styles.backIcon} />
          <AppText type={EIGHTEEN} weight={OUTFIT_MEDIUM} color={WHITE} numberOfLines={1} style={styles.title}>
            {title}
          </AppText>
        </TouchableOpacityView>
      )}
      {search ? (
        <TouchableOpacity activeOpacity={0.7} onPress={toggleSearch} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={styles.searchToggle}>
          {searchOpen ? (
            <CloseCross size={metrics.hp2_5} color={CREAM} thickness={2.2} />
          ) : (
            <FastImage source={chatSearchIcon} resizeMode="contain" style={styles.searchIcon} />
          )}
        </TouchableOpacity>
      ) : null}
    </ImageBackground>
  );
};

export default BackHeader;

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: metrics.hp2,
    // The content sits a little lower, closer to the wavy edge (same as Home and Chats)
    paddingBottom: TOP_BAR_PADDING_BOTTOM - TOP_BAR_CONTENT_SHIFT,
  },
  back: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    height: metrics.hp4,
  },
  backIcon: {
    height: metrics.hp3_5,
    width: metrics.hp3_5,
  },
  title: {
    flexShrink: 1,
    color: CREAM,
    marginLeft: metrics.hp1,
  },
  // Takes the title's place
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    marginLeft: metrics.hp1,
  },
  searchBoxIcon: {
    height: metrics.hp2_7,
    width: metrics.hp2_7,
    marginRight: metrics.hp1,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
    fontSize: fontSize(15),
    fontFamily: OutfitRegular,
    color: CREAM,
  },
  searchToggle: {
    height: metrics.hp4_5,
    width: metrics.hp4_5,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: metrics.hp2,
  },
  searchIcon: {
    height: metrics.hp3_5,
    width: metrics.hp3_5,
  },
});
