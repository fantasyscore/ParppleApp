import { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import React, { memo } from "react";
import { ImageBackground, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import metrics from "../assets/Metrics";
import { TouchableOpacityView } from "./TouchableOpacityView";
import FastImage from "react-native-fast-image";
import { AppText, BLACK, FIFTEEN, INTER_BOLD, OUTFIT_MEDIUM, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, PLAYFAIR_BOLD, TEN, TWELVE, TWENTY_FOUR, WHITE } from "./AppText";
import NavigationService from "../navigation/NavigationService";
import { NAVIGATION_CHATS_SCREEN, NAVIGATION_LIKES_YOU_SCREEN, NAVIGATION_PEOPLE_SCREEN, NAVIGATION_PROFILE_TAB, NAVIGATION_VIEW_YOU_SCREEN_SCREEN } from "../navigation/routes";
import { hiddenFeedMen, hiddenFeedWomen, profileLockIcon, tabBarBg, tabChats, tabChatsActive, tabExplore, tabExploreActive, tabLikes, tabLikesActive, tabProfile, tabProfileActive, tabVisitors, tabVisitorsActive } from "../helper/ImageAssets";
import { useSelector } from "react-redux";
import FrameButton from "../components/Onboarding/FrameButton";
import { usePublishToggle } from "../screens/ProfileScreens/profile/hooks/usePublishToggle";
import { Screen } from "../theme/dimens";
import { isReceivedRequest } from "../utils/chatRequests";
import { hasPublishPlan as userHasPublishPlan } from "../utils/profile";

// PERFORMANCE NOTES (UI unchanged):
// - Selectors return PRIMITIVES (booleans/strings) instead of arrays, so the
//   tab bar only re-renders when a badge actually toggles — not on every
//   likes/views API refresh that replaces the array reference.
// - The full-screen BlurView banner is split into its own memoized component
//   so tab presses / focus changes never re-composite the blur layer.
// - Component is wrapped in React.memo: the tab bar re-renders only when the
//   active tab index changes.

const navigate = (route: any) => {
    if (route === 'NAVIGATION_PEOPLE_SCREEN') return NavigationService.navigate(NAVIGATION_PEOPLE_SCREEN)
    if (route === 'NAVIGATION_LIKES_YOU_SCREEN') return NavigationService.navigate(NAVIGATION_LIKES_YOU_SCREEN)
    if (route === 'NAVIGATION_VIEW_YOU_SCREEN_SCREEN') return NavigationService.navigate(NAVIGATION_VIEW_YOU_SCREEN_SCREEN)
    if (route === 'NAVIGATION_CHATS_SCREEN') return NavigationService.navigate(NAVIGATION_CHATS_SCREEN)
    if (route === 'NAVIGATION_PROFILE_TAB') return NavigationService.navigate(NAVIGATION_PROFILE_TAB)
}
/**
 * Over every tab screen (Profile too, headers included) while the user's own profile is hidden: a full-screen blurred
 * feed picture (women's photos for men, men's for women), a padlock, why, and "Publish your profile", which publishes
 * right here. Only the tab bar stays above it and keeps working.
 */
const HiddenProfileOverlay = memo(({ userData }: any) => {
    const publish = usePublishToggle(userData);
    return (
        <View style={styles.hiddenOverlay}>
            <FastImage
                source={userData?.gender === "female" ? hiddenFeedMen : hiddenFeedWomen}
                resizeMode="cover"
                style={styles.hiddenPicture}
            />
            <View style={styles.hiddenContent}>
                <FastImage source={profileLockIcon} resizeMode="contain" style={styles.hiddenLockIcon} />
                <AppText type={TWENTY_FOUR} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.hiddenTitle}>
                    Unlock your Profile
                </AppText>
                <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.hiddenText}>
                    To view other profiles you need to publish your profile.
                </AppText>
                <FrameButton label="Publish your profile" active onPress={publish.onPress} style={styles.hiddenButton} />
            </View>
        </View>
    );
});

const MAX_BADGE_COUNT = 99;
const LABEL_ACTIVE = "#F2EDE7";
const LABEL_IDLE = "#8A8789";

/** Label and artwork (plain / selected) of each tab */
const TAB_INFO: Record<string, { label: string; icon: any; activeIcon: any }> = {
    NAVIGATION_PEOPLE_SCREEN: { label: "Explore", icon: tabExplore, activeIcon: tabExploreActive },
    NAVIGATION_LIKES_YOU_SCREEN: { label: "Likes", icon: tabLikes, activeIcon: tabLikesActive },
    NAVIGATION_VIEW_YOU_SCREEN_SCREEN: { label: "Visitors", icon: tabVisitors, activeIcon: tabVisitorsActive },
    NAVIGATION_CHATS_SCREEN: { label: "Chats", icon: tabChats, activeIcon: tabChatsActive },
    NAVIGATION_PROFILE_TAB: { label: "Profile", icon: tabProfile, activeIcon: tabProfileActive },
};

/** Icon over its label; the selected tab uses the coloured artwork and a bright, bolder label */
const TabItem = ({ info, isFocused, badge, onPress }: { info: { label: string; icon: any; activeIcon: any }; isFocused: boolean; badge?: number; onPress: () => void }) => (
    <TouchableOpacityView style={styles.tabItem} onPress={onPress}>
        <View style={styles.tabInner}>
            {badge ? <TabBadge count={badge} /> : null}
            <FastImage source={isFocused ? info.activeIcon : info.icon} resizeMode="contain" style={styles.icons} />
            <AppText
                type={TWELVE}
                weight={isFocused ? OUTFIT_SEMI_BOLD : OUTFIT_MEDIUM}
                color={WHITE}
                numberOfLines={1}
                style={{ color: isFocused ? LABEL_ACTIVE : LABEL_IDLE }}
            >
                {info.label}
            </AppText>
        </View>
    </TouchableOpacityView>
);

/** Small count pill on a tab icon; renders nothing for 0 and caps large numbers at 99+. */
const TabBadge = memo(({ count }: { count: number }) => {
    if (!count || count <= 0) return null;
    return (
        <View style={styles.badge}>
            <AppText type={TEN} weight={INTER_BOLD} color={BLACK}>
                {count > MAX_BADGE_COUNT ? `${MAX_BADGE_COUNT}+` : count}
            </AppText>
        </View>
    );
});

/**
 * How much of the screen's bottom the tab bar covers (it floats over the tab screens). Includes Android's
 * gesture / navigation bar inset, so content placed above it never hides behind the bar.
 */
export const useTabBarSpace = () => {
    const insets = useSafeAreaInsets();
    return metrics.hp9_5 + (Platform.OS === "ios" ? 0 : insets.bottom);
};

/**
 * How much taller the tab bar is than its fixed part: the system navigation bar on Android (3-button navigation is
 * tall), nothing on iOS (see useTabBarSpace). Things kept above the tab bar move up by this much.
 */
export const useTabBarInset = () => {
    const insets = useSafeAreaInsets();
    return Platform.OS === 'ios' ? 0 : insets.bottom;
};

const CustomTabBarAndroid = ({ state }: BottomTabBarProps) => {
    const insets = useSafeAreaInsets();
    // iOS reports the home-indicator inset (~34pt) which made the bar noticeably taller than on Android; keep both the same height
    const bottomInset = Platform.OS === "ios" ? 0 : insets.bottom;
    const userData = useSelector((state: any) => state.auth.userData);
    // Numbers (not arrays) so the bar only re-renders when a count actually changes
    const likedYouCount = useSelector((state: any) => state.auth.likeByOtherData?.length ?? 0);
    const viewedYouCount = useSelector((state: any) => state.auth.viewByOtherData?.length ?? 0);
    const unreadChatCount = useSelector((state: any) => {
        // Each chat counts once, however many messages it holds: one with unread messages, or a message request waiting
        // for my answer (also counted on the Requests tab of the chats screen)
        const myId = state.auth.userData?._id;
        return (state.auth.newMatches ?? []).filter(
            (chat: any) => Number(chat?.unreadCount) > 0 || isReceivedRequest(chat, myId)
        ).length;
    });

    const badgeFor = (route: string) =>
        route === "NAVIGATION_LIKES_YOU_SCREEN" ? likedYouCount
            : route === "NAVIGATION_VIEW_YOU_SCREEN_SCREEN" ? viewedYouCount
                : route === "NAVIGATION_CHATS_SCREEN" ? unreadChatCount
                    : 0;
    const hasPublishPlan = userHasPublishPlan(userData);

    // On every tab except Profile (there the user sees their own profile and its Publish button): the cover has
    // its own "Publish your profile" button
    const onProfileTab = state?.routes?.[state.index]?.name === NAVIGATION_PROFILE_TAB;
    const shouldShowOverlay = !onProfileTab && (
        (userData?.gender === "female" && userData?.isPublish === false) ||
        (userData?.gender === "male" && hasPublishPlan && userData?.isPublish === false));
    return (
        <>
            {/* Drawn first: the tab bar below stays on top of it and keeps working */}
            {shouldShowOverlay ? <HiddenProfileOverlay userData={userData} /> : null}
                <ImageBackground source={tabBarBg} resizeMode="stretch" style={[styles.bottomLayer, { height: metrics.hp10_5 + bottomInset, paddingBottom: bottomInset }]}>
                    <View style={styles.flowContainer}>
                        {state?.routes?.map((route, index) => {
                            const info = TAB_INFO[route.name];
                            if (!info) return null;
                            return (
                                <View key={route.key} style={styles.routeWrapper}>
                                    <TabItem info={info} isFocused={state.index === index} badge={badgeFor(route.name)} onPress={() => navigate(route.name)} />
                                </View>
                            );
                        })}
                    </View>
                </ImageBackground>
        </>
    )
};
export default memo(CustomTabBarAndroid);
const styles = StyleSheet.create({
    // The whole screen (anchored to the bottom, where the tab bar sits)
    hiddenOverlay: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        height: Screen.Height,
        overflow: "hidden",
        backgroundColor: "#212123",
        zIndex: 1,
        elevation: 1,
    },
    hiddenPicture: {
        position: "absolute",
        top: 0,
        left: 0,
        width: Screen.Width,
        height: Screen.Height,
    },
    hiddenContent: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: metrics.hp3,
        paddingBottom: metrics.hp0,
        marginTop: metrics.hp25,
    },
    hiddenLockIcon: {
        height: metrics.hp9,
        width: metrics.hp9,
        marginTop: metrics.hp4,
    },
    hiddenTitle: {
        color: "#F2EDE7",
        textAlign: "center",
        // marginTop: metrics.hp3,
    },
    hiddenText: {
        color: "#A9A6A8",
        textAlign: "center",
        lineHeight: 22,
        marginTop: metrics.hp1,
    },
    hiddenButton: {
        alignSelf: "stretch",
        marginTop: metrics.hp3,
        marginHorizontal: metrics.hp4,
    },
    bottomLayer: {
        height: metrics.hp10_5,
        width: "100%",
        paddingVertical: metrics.hp1_5,
        position: "absolute", bottom: -metrics.hp1,
        zIndex: 2,
        elevation: 2,

    },flowContainer: {
        flexDirection: "row",
        alignItems: "center",
        width: "100%",
        height: "100%",
    },
    routeWrapper: {
        flex: 1, // 5 tabs => each is exactly 20% width
        height: "100%",
    },
    tabItem: {
        flex: 1,
        height: "100%",
        alignItems: "center",
        justifyContent: "center",
    },
    tabInner: {
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        // Sits a little above the middle of the bar
        marginTop: -metrics.hp2_5,
    },
    badge: {
        position: "absolute",
        zIndex: 1,
        top: -metrics.hp0_5,
        right: metrics.hp1_5,
        minWidth: metrics.hp2,
        height: metrics.hp2,
        paddingHorizontal: metrics.hp0_5,
        borderRadius: metrics.hp1,
        backgroundColor: "#E6B7A8",
        alignItems: "center",
        justifyContent: "center",
    },
    icons: {
        height: metrics.hp3_5,
        width: metrics.hp3_5,
        marginBottom: metrics.hp0_3,
    }
    ,})
