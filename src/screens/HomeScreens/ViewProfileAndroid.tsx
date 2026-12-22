import React, { useEffect, useMemo, useState } from "react";
import { FlatList, Image, ImageBackground, LayoutChangeEvent, Pressable, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import FastImage from "react-native-fast-image";
import LinearGradient from "react-native-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { newColor } from "../../theme/colors";
import metrics from "../../assets/Metrics";
import {
    bioQuote,
    directChatIcon,
    heightIconWhiteNew,
    homeHeaderBg,
    locationIconWhiteNew,
    lockIconWhite,
    newCloseIcon,
    newLikeIcon,
    profileBioBox,
    profileChipOutline,
    profileCloseIcon,
    pronounIcon,
    sexualityIcon,
    tranperntThreeDot,
    trunOnIcon,
    turnOnCardPlum,
    verifedBadge,
} from "../../helper/ImageAssets";
import { dummyProfileFor } from '../../helper/profileImage';
import { TouchableOpacityView } from "../../common/TouchableOpacityView";
import { AppText, EIGHTEEN, FIFTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, PLAYFAIR_BOLD, THIRTEEN, TWENTY, TWENTY_TWO, WHITE } from "../../common/AppText";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_SUBSCRIPTION_SCREEN } from "../../navigation/routes";
import { openReport } from "../../navigation/ReportFlow";
import { logMetaEvent, META_EVENTS } from "../../utils/MetaEvents";
import { blockByIdAPIUser, registerProfileView } from "../../actions/authActions";
import PortraitAvatar from "../../common/PortraitAvatar";
import { PHOTO_ASPECT_RATIO } from "../../helper/Constants";
import { TURN_ON_IMAGES } from "../../helper/turnOnImages";
import { arePhotosBlurred, areProfilesLocked, capitalizeFirstLetter } from "../../utils/profile";
import { Screen } from "../../theme/dimens";
import { BlockConfirmDialog } from "../../components/ProfileCard/ProfileActionsSheet";
import { TOP_BAR_CONTENT_SHIFT, TOP_BAR_HEIGHT, TOP_BAR_PADDING_BOTTOM } from "./home/components/HomeFilterTabs";

const CREAM = "#F2EDE7";
const MUTED = "#BDBABC";
const DARK_TEXT = "#1A1A1A";

// Photo carousel: one big 3:4 photo in the middle, the neighbours peeking in at the sides
const ITEM_WIDTH = Screen.Width * 0.86;
const ITEM_HEIGHT = ITEM_WIDTH / PHOTO_ASPECT_RATIO;
const SPACING = metrics.hp1;
const CAROUSEL_SIDE = (Screen.Width - ITEM_WIDTH) / 2;

// Turn-on cards, same board as the sign-up turn-on screen (board image is 515x631)
const SIDE_PADDING = metrics.hp2;
const COLUMN_GAP = metrics.hp1_5;
// Rounded down: two columns plus the gap filled the width exactly, and pixel rounding could push the second one onto the next line
const CARD_WIDTH = Math.floor((Screen.Width - SIDE_PADDING * 2 - COLUMN_GAP) / 2);
const CARD_HEIGHT = CARD_WIDTH * (631 / 515) * 0.95;
const ILLUSTRATION_SIZE = CARD_WIDTH * 0.82;

/** The report screen opens behind this preview first; the preview closes once it is there, so the list never flashes */
const CLOSE_AFTER_REPORT_OPENS_MS = 350;

const InfoChip = ({ icon, text }: { icon: any; text: string }) => (
    <ImageBackground source={profileChipOutline} resizeMode="stretch" style={styles.chip}>
        <FastImage source={icon} resizeMode="contain" tintColor={CREAM} style={styles.chipIcon} />
        {/* A very long city / value is cut with "..." instead of running past the screen */}
        <AppText type={THIRTEEN} weight={OUTFIT_MEDIUM} color={WHITE} numberOfLines={1} style={[styles.creamText, styles.shrink]}>
            {text}
        </AppText>
    </ImageBackground>
);

const TurnOnCard = ({ item }: { item: any }) => (
    <View style={styles.cardSlot}>
        <ImageBackground source={turnOnCardPlum} resizeMode="stretch" style={styles.card}>
            <AppText type={EIGHTEEN} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.cardTitle} numberOfLines={1}>
                {item.value}
            </AppText>
            <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.cardMessage} numberOfLines={3}>
                {item.message}
            </AppText>
        </ImageBackground>
        <FastImage source={TURN_ON_IMAGES[item.value]} resizeMode="contain" style={styles.illustration} />
    </View>
);

/**
 * Someone's full profile (opened from a card). `locked` (Liked You / Viewed You for a man without a subscription):
 * photos are blurred with a lock, and tapping a photo, like, dislike or a crush note calls `onLockedAction`.
 * `onBlocked` is called after the profile is blocked from the three-dot menu, so the list can drop it.
 * `fromChat`: opened from a chat's header (someone already matched): no like / dislike / crush-note buttons, and
 * report / block behave like the chat's own (report then back to Chats, block leaves the chat for Chats).
 * `ownPreview`: my own profile as others see it (Edit Profile > Preview): photos never blurred, no buttons, no menu,
 * and nothing is logged (no profile view, no Meta event).
 */
const ViewProfileAndroid = ({ currentProfileData, setModalVisible, handleDislikePress, handleLikePress, likeYoue, handleCrushNote, showFullProfile, locked = false, onLockedAction, onBlocked, fromChat = false, ownPreview = false }: any) => {
    const dispatch = useDispatch();
    const insets = useSafeAreaInsets();
    const userData = useSelector((state: any) => state.auth.userData);
    const turnOnData = useSelector((state: any) => state?.auth?.turnOnData);
    const [menuVisible, setMenuVisible] = useState(false);
    const [confirmBlockVisible, setConfirmBlockVisible] = useState(false);
    const [headerHeight, setHeaderHeight] = useState(0);

    useEffect(() => {
        // Meta "ViewContent" is for discovering profiles, not for looking at a match from the chat (or at myself)
        if (fromChat || ownPreview) return;
        if (currentProfileData && (currentProfileData.id || currentProfileData._id)) {
            logMetaEvent(META_EVENTS.ViewedContent, undefined, {
                content_id: currentProfileData.id || currentProfileData._id,
                content_type: 'profile'
            });
        }
    }, [currentProfileData, fromChat, ownPreview]);

    // The modal mounts this screen each time it opens: one view per open, not per re-render
    const viewedProfileId = currentProfileData?.userId || currentProfileData?._id;
    useEffect(() => {
        if (viewedProfileId && !ownPreview) registerProfileView(currentProfileData);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [viewedProfileId]);

    // Same rule as the Home cards: men without a subscription see blurred photos; the lock icon only while their own
    // profile is hidden
    const photosBlurred = !ownPreview && (locked || arePhotosBlurred(userData));
    const photosLocked = !ownPreview && (locked || areProfilesLocked(userData));
    // Locked from outside: every action goes to onLockedAction (it closes this preview before leaving, so the next
    // screen isn't hidden behind it)
    const lockedAction = locked && onLockedAction ? onLockedAction : null;

    const photos: any[] = (currentProfileData?.profilePicture ? currentProfileData?.profilePicture : currentProfileData?.gallery) ?? [];
    const name = currentProfileData?.username ? currentProfileData?.username : currentProfileData?.name;
    const city = capitalizeFirstLetter(currentProfileData?.city) || currentProfileData?.homeTown || "";

    const selectedTurnOnList = useMemo(() => {
        if (!turnOnData?.length || !currentProfileData?.turnOns?.length) return [];
        // Turn-ons come as objects ({ _id }) or as plain ids (my own profile)
        return turnOnData.filter((item: any) =>
            currentProfileData.turnOns.some((turnOn: any) => String(turnOn?._id ?? turnOn?.id ?? turnOn) === String(item._id))
        );
    }, [turnOnData, currentProfileData?.turnOns]);

    const close = () => setModalVisible(false);

    // ---- Three-dot menu: Report / Block ----
    const onReport = () => {
        setMenuVisible(false);
        // returnToOrigin: after the report is sent, come back to the list instead of going to Chats.
        // The report screen goes on the stack (under this modal), then the modal fades away revealing it: going
        // straight from the profile to the report, and the profile is gone when the user comes back.
        // From a chat: same as the chat's own report (no returnToOrigin)
        openReport({ reportedUserId: currentProfileData?.userId, returnToOrigin: !fromChat });
        setTimeout(close, CLOSE_AFTER_REPORT_OPENS_MS);
    };
    const onBlock = () => {
        setMenuVisible(false);
        setConfirmBlockVisible(true);
    };
    const confirmBlock = async () => {
        setConfirmBlockVisible(false);
        // From a chat the chat is gone after a block: go to Chats, like the chat's own block does
        const blocked = await dispatch<any>(blockByIdAPIUser({ blockedId: currentProfileData?.userId }, { navigateToChats: fromChat }));
        if (blocked) {
            onBlocked?.(currentProfileData);
            close();
        }
    };

    const renderPhoto = ({ item, index }: any) => (
        <TouchableOpacity
            activeOpacity={1}
            style={[styles.photoItem, index === photos.length - 1 && styles.lastPhoto]}
            onPress={() => lockedAction ? lockedAction() : photosBlurred ? NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN) : showFullProfile(photos, index)}
        >
            {photosBlurred ? (
                <Image blurRadius={10} source={{ uri: item.url }} resizeMode="cover" style={styles.photo} />
            ) : (
                <FastImage source={{ uri: item.url, priority: FastImage.priority.normal, cache: FastImage.cacheControl.immutable }} resizeMode="cover" style={styles.photo} />
            )}
            {photosLocked ? (
                <>
                    <View style={styles.galleryDim} />
                    <View style={styles.lockOverlay}>
                        <FastImage source={lockIconWhite} resizeMode='contain' style={styles.lockIcon} />
                    </View>
                </>
            ) : null}
        </TouchableOpacity>
    );

    return (
        <AppSafeAreaView color={newColor.blackNew}>
            {/* Page background: #212123 at the top fading to #312A28 at the bottom */}
            <LinearGradient colors={BACKGROUND_GRADIENT} style={StyleSheet.absoluteFill} pointerEvents="none" />
            {/* Header: close, name, three-dot menu */}
            <ImageBackground
                source={homeHeaderBg}
                resizeMode="stretch"
                onLayout={(event: LayoutChangeEvent) => setHeaderHeight(event.nativeEvent.layout.height)}
                style={[styles.header, { height: insets.top + TOP_BAR_HEIGHT, paddingTop: insets.top + metrics.hp1 + TOP_BAR_CONTENT_SHIFT }]}
            >
                {/* Close button and name are one tap target: tapping the name closes too */}
                <TouchableOpacity onPress={close} activeOpacity={0.7} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={styles.closeArea}>
                    <FastImage source={profileCloseIcon} resizeMode="contain" style={styles.closeIcon} />
                    <AppText type={EIGHTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} numberOfLines={1} style={styles.headerTitle}>
                        {name}
                    </AppText>
                </TouchableOpacity>
                {ownPreview ? null : (
                    <TouchableOpacity onPress={() => setMenuVisible(true)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <FastImage source={tranperntThreeDot} resizeMode="contain" style={styles.threeDot} />
                    </TouchableOpacity>
                )}
            </ImageBackground>

            {/* The end of the profile and the buttons stay above the system navigation bar (3-button navigation) */}
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[
                    styles.scrollContent,
                    (fromChat || ownPreview) && styles.scrollContentNoActions,
                    { paddingBottom: (fromChat || ownPreview ? metrics.hp5 : metrics.hp15) + insets.bottom },
                ]}
            >
                {photos.length ? (
                    <FlatList
                        data={photos}
                        renderItem={renderPhoto}
                        keyExtractor={(item, index) => item?.url ?? String(index)}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        snapToInterval={ITEM_WIDTH + SPACING}
                        decelerationRate="fast"
                        bounces={false}
                        contentContainerStyle={styles.carousel}
                    />
                ) : null}

                <View style={styles.body}>
                    {/* Photo, name, verified badge and age */}
                    <View style={styles.identityRow}>
                        <PortraitAvatar
                            source={photos.length ? { uri: photos[0]?.url } : dummyProfileFor(currentProfileData?.gender)}
                            style={styles.avatar}
                        />
                        <View style={styles.identityText}>
                            <View style={styles.row}>
                                <AppText type={TWENTY} weight={OUTFIT_SEMI_BOLD} color={WHITE} numberOfLines={1} style={[styles.creamText, styles.shrink]}>
                                    {name}
                                </AppText>
                                {currentProfileData?.faceVerified ? (
                                    <FastImage source={verifedBadge} resizeMode="contain" style={styles.verifiedBadge} />
                                ) : null}
                            </View>
                            {currentProfileData?.age ? (
                                <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.creamText}>
                                    {currentProfileData.age} years
                                </AppText>
                            ) : null}
                        </View>
                    </View>

                    {/* Gender / orientation / city / height pills */}
                    <View style={styles.chips}>
                        {currentProfileData?.gender ? <InfoChip icon={pronounIcon} text={capitalizeFirstLetter(currentProfileData.gender)} /> : null}
                        {currentProfileData?.sexualOrientation ? (
                            <InfoChip icon={sexualityIcon} text={capitalizeFirstLetter(currentProfileData.sexualOrientation)} />
                        ) : null}
                        {city ? <InfoChip icon={locationIconWhiteNew} text={city} /> : null}
                        {currentProfileData?.height ? <InfoChip icon={heightIconWhiteNew} text={`${currentProfileData.height} ft`} /> : null}
                    </View>

                    {currentProfileData?.bio ? (
                        <ImageBackground source={profileBioBox} resizeMode="stretch" style={styles.bioBox}>
                            <FastImage source={bioQuote} resizeMode="contain" style={styles.quote} />
                            <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.bioText}>
                                {currentProfileData.bio}
                            </AppText>
                        </ImageBackground>
                    ) : null}

                    {selectedTurnOnList.length ? (
                        <>
                            <View style={styles.turnOnsHeader}>
                                <FastImage source={trunOnIcon} resizeMode="contain" style={styles.turnOnsIcon} />
                                <AppText type={TWENTY_TWO} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.creamText}>
                                    Turn-ons
                                </AppText>
                                <View style={styles.turnOnsLine} />
                            </View>
                            <View style={styles.cardsGrid}>
                                {selectedTurnOnList.map((item: any) => (
                                    <TurnOnCard key={String(item._id)} item={item} />
                                ))}
                            </View>
                        </>
                    ) : null}
                </View>
            </ScrollView>

            {fromChat || ownPreview ? null : (
            <View style={[styles.actionsRow, { bottom: metrics.hp1 + insets.bottom }]}>
                {likeYoue === "You Liked" ? null : (
                    <TouchableOpacityView onPress={() => lockedAction ? lockedAction() : photosLocked ? NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN) : handleDislikePress(currentProfileData)} activeOpacity={1}>
                        <FastImage source={newCloseIcon} resizeMode='contain' style={styles.dislikeButton} />
                    </TouchableOpacityView>
                )}
                {likeYoue === "You Liked" ? null : (
                    <TouchableOpacityView onPress={() => lockedAction ? lockedAction() : handleLikePress(currentProfileData)} activeOpacity={1}>
                        <FastImage source={newLikeIcon} resizeMode='contain' style={styles.likeButton} />
                    </TouchableOpacityView>
                )}
                <TouchableOpacityView onPress={() => lockedAction ? lockedAction() : handleCrushNote(currentProfileData)} activeOpacity={1}>
                    <FastImage source={directChatIcon} resizeMode='contain' style={styles.chatButton} />
                </TouchableOpacityView>
            </View>
            )}

            {/* Report / Block menu under the three dots; tapping anywhere else closes it */}
            {menuVisible ? (
                <Pressable style={styles.menuBackdrop} onPress={() => setMenuVisible(false)}>
                    <View style={[styles.menu, { top: headerHeight - metrics.hp2 }]}>
                        <TouchableOpacity activeOpacity={0.7} onPress={onReport} style={styles.menuItem}>
                            <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.menuText}>
                                Report
                            </AppText>
                        </TouchableOpacity>
                        <View style={styles.menuDivider} />
                        <TouchableOpacity activeOpacity={0.7} onPress={onBlock} style={styles.menuItem}>
                            <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.menuText}>
                                Block
                            </AppText>
                        </TouchableOpacity>
                    </View>
                </Pressable>
            ) : null}

            <BlockConfirmDialog
                visible={confirmBlockVisible}
                name={currentProfileData?.name}
                onConfirm={confirmBlock}
                onCancel={() => setConfirmBlockVisible(false)}
            />
        </AppSafeAreaView>
    );
};
export default ViewProfileAndroid;

const BACKGROUND_GRADIENT = ["#212123", "#312A28"];

const styles = StyleSheet.create({
    creamText: {
        color: CREAM,
    },
    shrink: {
        flexShrink: 1,
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: metrics.hp2,
        // Same height as the Home header
        // The content sits a little lower, closer to the wavy edge (same as Home and Chats)
    paddingBottom: TOP_BAR_PADDING_BOTTOM - TOP_BAR_CONTENT_SHIFT,
        zIndex: 5,
    },
    closeIcon: {
        height: metrics.hp3_5,
        width: metrics.hp3_5,
    },
    closeArea: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
    },
    // Starts right after the close button (not centred)
    headerTitle: {
        flexShrink: 1,
        color: CREAM,
        textAlign: "left",
        marginLeft: metrics.hp1_5,
        marginRight: metrics.hp2,
    },
    threeDot: {
        height: metrics.hp4_5,
        width: metrics.hp4_5,
    },
    scrollContent: {
        paddingTop: metrics.hp1,
        // Room for the floating like / dislike buttons
        paddingBottom: metrics.hp15,
    },
    scrollContentNoActions: {
        paddingBottom: metrics.hp5,
    },
    carousel: {
        paddingLeft: CAROUSEL_SIDE,
        paddingRight: CAROUSEL_SIDE,
    },
    photoItem: {
        width: ITEM_WIDTH,
        height: ITEM_HEIGHT,
        marginRight: SPACING,
    },
    lastPhoto: {
        marginRight: 0,
    },
    photo: {
        width: "100%",
        height: "100%",
        borderWidth: 1,
        borderColor: "#FFFFFFCC",
    },
    galleryDim: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: "rgba(0,0,0,0.2)",
    },
    lockOverlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: "center",
        alignItems: "center",
    },
    lockIcon: {
        height: metrics.hp3,
        width: metrics.hp3,
    },
    body: {
        paddingHorizontal: SIDE_PADDING,
    },
    identityRow: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: metrics.hp2_5,
    },
    avatar: {
        height: metrics.hp10,
        width: metrics.hp10,
        borderRadius: metrics.hp50,
    },
    identityText: {
        flex: 1,
        marginLeft: metrics.hp2,
    },
    verifiedBadge: {
        height: metrics.hp3,
        width: metrics.hp3,
        marginLeft: metrics.hp1,
    },
    chips: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: metrics.hp1,
        marginTop: metrics.hp2,
    },
    chip: {
        maxWidth: "100%",
        height: metrics.hp5,
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: metrics.hp2,
    },
    chipIcon: {
        height: metrics.hp2,
        width: metrics.hp2,
        marginRight: metrics.hp0_8,
    },
    bioBox: {
        marginTop: metrics.hp3,
        paddingHorizontal: metrics.hp2_5,
        paddingTop: metrics.hp2_5,
        paddingBottom: metrics.hp3,
    },
    quote: {
        height: metrics.hp3,
        width: metrics.hp3,
    },
    bioText: {
        color: CREAM,
        marginTop: metrics.hp1_5,
        lineHeight: 24,
    },
    turnOnsHeader: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: metrics.hp4,
    },
    turnOnsIcon: {
        height: metrics.hp4,
        width: metrics.hp4,
        marginRight: metrics.hp1_5,
    },
    turnOnsLine: {
        flex: 1,
        height: 1,
        backgroundColor: "#FFFFFF26",
        marginLeft: metrics.hp1_5,
    },
    // Two columns: cards at both edges, the space left over is the gap between them
    cardsGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
    },
    // Room above each card for the half of the illustration that sticks out
    cardSlot: {
        width: CARD_WIDTH,
        paddingTop: ILLUSTRATION_SIZE / 2,
        marginTop: metrics.hp1,
    },
    card: {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        alignItems: "center",
        paddingTop: ILLUSTRATION_SIZE / 2 + metrics.hp1,
        paddingHorizontal: metrics.hp1_5,
    },
    illustration: {
        position: "absolute",
        top: 0,
        alignSelf: "center",
        width: ILLUSTRATION_SIZE,
        height: ILLUSTRATION_SIZE,
    },
    cardTitle: {
        color: CREAM,
        textAlign: "center",
    },
    cardMessage: {
        color: MUTED,
        textAlign: "center",
        marginTop: metrics.hp0_5,
        lineHeight: 18,
    },
    actionsRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        position: "absolute",
        bottom: metrics.hp1, // the images carry their own shadow below the circle
        zIndex: 999,
        alignSelf: "center",
    },
    // The button images include a soft shadow around the circle, so they are drawn larger (same as the home card)
    dislikeButton: {
        height: metrics.hp11,
        width: metrics.hp11,
    },
    likeButton: {
        height: metrics.hp12,
        width: metrics.hp12,
        marginHorizontal: metrics.hp0_5,
    },
    chatButton: {
        height: metrics.hp11,
        width: metrics.hp11,
    },
    menuBackdrop: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 1000,
        elevation: 1000,
    },
    menu: {
        position: "absolute",
        right: metrics.hp2,
        minWidth: metrics.hp18,
        backgroundColor: CREAM,
        borderRadius: metrics.hp2,
        paddingHorizontal: metrics.hp2,
        paddingVertical: metrics.hp0_5,
        shadowColor: "#000",
        shadowOpacity: 0.3,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 8,
    },
    menuItem: {
        paddingVertical: metrics.hp1_5,
    },
    menuText: {
        color: DARK_TEXT,
    },
    menuDivider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: "#1A1A1A26",
    },
});
