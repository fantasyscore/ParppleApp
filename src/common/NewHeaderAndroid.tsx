import React, { useState } from "react";
import { ImageBackground, Keyboard, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import { applogo, dummyfemaleProfile, dummyMaleProfile, filterNewIcon, HeaderHomeBack, messagesText, searchIconNew } from "../helper/ImageAssets";
import { fontSize } from "./AppText";
import { interMedium } from "../theme/typography";
import { colors } from "../theme/colors";
import CloseCross from "./CloseCross";
import metrics from "../assets/Metrics";
import FastImage from "react-native-fast-image";
import { useSelector } from "react-redux";
import NavigationService from "../navigation/NavigationService";
import { NAVIGATION_PROFILE_TAB } from "../navigation/routes";

/**
 * Top bar: logo (or the "Messages" title), filter and the user's photo. With `onSearchChange` (Chats) a search icon sits
 * next to the photo: it swaps the title for a search box and turns into a cross, which closes and clears the search.
 */
const NewHeaderAndroid = ({ style, onFilterPress, filterShow = true, message, searchValue, onSearchChange, searchEditable = true, searchPlaceholder = "Search matches" }: any) => {
    const userData = useSelector((state: any) => state.auth.userData);
    const [searchOpen, setSearchOpen] = useState(false);
    const toggleSearch = () => {
        if (searchOpen) {
            Keyboard.dismiss();
            onSearchChange?.("");
        }
        setSearchOpen(!searchOpen);
    };

    return (
        <ImageBackground source={HeaderHomeBack} resizeMode="stretch" style={[styles.bottomLayer, style]}>
            <View style={styles.container}>
                {searchOpen ? (
                    <View style={styles.searchBox}>
                        <FastImage source={searchIconNew} resizeMode="contain" tintColor={colors.darkOpecity} style={styles.searchBoxIcon} />
                        <TextInput
                            allowFontScaling={false}
                            autoFocus
                            placeholder={searchPlaceholder}
                            placeholderTextColor={colors.darkOpecity}
                            value={searchValue}
                            onChangeText={onSearchChange}
                            editable={searchEditable}
                            returnKeyType="search"
                            style={styles.searchInput}
                        />
                    </View>
                ) : (
                    <FastImage source={message ? messagesText : applogo} resizeMode="contain" style={message? styles.headerLogo : styles.headerLogoTwo} />
                )}
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                    {onSearchChange ?
                        <TouchableOpacity activeOpacity={0.7} onPress={toggleSearch} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                            {/* Same fixed box for both icons, so swapping them never moves anything; plain × while open */}
                            <View style={styles.searchToggle}>
                                {searchOpen ? (
                                    <CloseCross size={metrics.hp2_5} color={colors.white} thickness={2.2} />
                                ) : (
                                    <FastImage source={searchIconNew} resizeMode="contain" tintColor={colors.white} style={styles.searchIcon} />
                                )}
                            </View>
                        </TouchableOpacity> : <></>
                    }
                    {filterShow ?
                        <TouchableOpacity activeOpacity={1} onPress={onFilterPress}>
                            <FastImage source={filterNewIcon} resizeMode="contain" style={[styles.filterIcon, { marginRight: metrics.hp2 }]} />
                        </TouchableOpacity> : <></>
                    }
                    <TouchableOpacity activeOpacity={1} onPress={() => NavigationService.navigate(NAVIGATION_PROFILE_TAB)}>
                        <FastImage
                            source={userData?.gallery?.length === 0 ? userData?.gender === "male" ? dummyMaleProfile : dummyfemaleProfile : { uri: userData?.gallery?.[0]?.url }}
                            resizeMode="cover"
                            style={[styles.filterIcon, { borderRadius: metrics.hp50 }]}
                        />
                    </TouchableOpacity>
                </View>
            </View>
        </ImageBackground>
    )
};
export default NewHeaderAndroid;
const styles = StyleSheet.create({
    bottomLayer: {
        height: metrics.hp13,
        width: "100%",
        paddingVertical: metrics.hp2,
    },
    container: {
        paddingHorizontal: metrics.hp2,
        marginTop: metrics.hp4_5,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between"
    },
    headerLogo: {
        height: metrics.hp4,
        width: metrics.hp14
    },
    headerLogoTwo: {
        height: metrics.hp3,
        width: metrics.hp10
    },
    filterIcon: {
        height: metrics.hp3_5,
        width: metrics.hp3_5
    },
    searchToggle: {
        height: metrics.hp4,
        width: metrics.hp4,
        marginRight: metrics.hp2,
        alignItems: "center",
        justifyContent: "center"
    },
    searchIcon: {
        height: metrics.hp3,
        width: metrics.hp3
    },
    // Takes the title's place; leaves room for the cross and the photo on the right
    searchBox: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        // Same height as the "Messages" title it replaces, so the header row keeps its height
        height: metrics.hp4,
        marginRight: metrics.hp2,
    },
    searchBoxIcon: {
        height: metrics.hp2_3,
        width: metrics.hp2_3,
        marginRight: metrics.hp1
    },
    searchInput: {
        flex: 1,
        paddingVertical: 0,
        fontSize: fontSize(12),
        fontFamily: interMedium,
        color: colors.white,
    }
})