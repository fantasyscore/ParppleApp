import React, { useState } from "react";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { FlatList, ImageBackground, Platform, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import metrics from "../../assets/Metrics";
import FastImage from "react-native-fast-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText, EIGHTEEN, fontSize, FIFTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, PLAYFAIR_BOLD, THIRTEEN, TWELVE, TWENTY, TWENTY_TWO, WHITE } from "../../common/AppText";
import { TouchableOpacityView } from "../../common/TouchableOpacityView";
import { useDispatch, useSelector } from "react-redux";
import { OutfitRegular } from "../../theme/typography";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import { getProfile, sendCrushNotesAPI } from "../../actions/authActions";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_CRUSH_PURCHESE_SCREEN } from "../../navigation/routes";
import { toastAlert } from "../../actions/UploadImageActions";
import {
    bioQuote,
    chatSendButton,
    heightIconWhiteNew,
    homeHeaderBg,
    locationIconWhiteNew,
    profileBioBox,
    profileChipOutline,
    profileCloseIcon,
    pronounIcon,
    sexualityIcon,
    trunOnIcon,
    turnOnCard,
    verifiedBadgeIcon,
} from "../../helper/ImageAssets";
import PortraitAvatar from "../../common/PortraitAvatar";
import { PHOTO_ASPECT_RATIO } from "../../helper/Constants";
import { TURN_ON_IMAGES } from "../../helper/turnOnImages";
import { profileImageSource } from "../../helper/profileImage";
import { capitalizeFirstLetter } from "../../utils/profile";
import { Screen } from "../../theme/dimens";
import { TOP_BAR_CONTENT_SHIFT, TOP_BAR_HEIGHT, TOP_BAR_PADDING_BOTTOM } from "./home/components/HomeFilterTabs";

const CREAM = "#F2EDE7";
const MUTED = "#BDBABC";
const ACCENT = "#E6B7A8";

// Same layout as the profile view (ViewProfileAndroid): one big 3:4 photo, the neighbours peeking in at the sides
const ITEM_WIDTH = Screen.Width * 0.7;
const ITEM_HEIGHT = ITEM_WIDTH / PHOTO_ASPECT_RATIO;
const SPACING = metrics.hp1;
const CAROUSEL_SIDE = (Screen.Width - ITEM_WIDTH) / 2;
const SIDE_PADDING = metrics.hp2;
const COLUMN_GAP = metrics.hp1_5;
// Rounded down: two columns plus the gap filled the width exactly, and pixel rounding could push the second one onto the next line
const CARD_WIDTH = Math.floor((Screen.Width - SIDE_PADDING * 2 - COLUMN_GAP) / 2);
const CARD_HEIGHT = CARD_WIDTH * (631 / 515) * 0.95;
const ILLUSTRATION_SIZE = CARD_WIDTH * 0.82;

const InfoChip = ({ icon, text }: { icon: any; text: string }) => (
    <ImageBackground source={profileChipOutline} resizeMode="stretch" style={styles.chip}>
        <FastImage source={icon} resizeMode="contain" tintColor={CREAM} style={styles.chipIcon} />
        <AppText type={THIRTEEN} weight={OUTFIT_MEDIUM} color={WHITE} numberOfLines={1} style={[styles.creamText, styles.shrink]}>
            {text}
        </AppText>
    </ImageBackground>
);

/**
 * Write someone a message before matching (a crush note): their profile in the new design (photos, details, bio,
 * turn-ons) with the message box and the number of chats left at the bottom.
 */
const CrushNotesSender = ({ setCrushNoteVisible, crushNoteVisible, currentProfileData, handleCrushNotes }: any) => {


    const dispatch = useDispatch();
    const insets = useSafeAreaInsets();
    const [inputText, setInputText] = useState('');
    const userData = useSelector((state: any) => state.auth.userData);
    const turnOnData = useSelector((state: any) => state?.auth?.turnOnData);
    // Crush notes the user can still send (from the profile); null when the profile doesn't say
    const remainingRaw = Number(userData?.crushNotesRemaining);
    const crushNotesRemaining = userData?.crushNotesRemaining != null && Number.isFinite(remainingRaw) ? Math.max(remainingRaw, 0) : null;
    const selectedTurnOnList = React.useMemo(() => {
        if (!turnOnData?.length || !currentProfileData?.turnOns?.length) {
            return [];
        }

        return turnOnData.filter((item: any) =>
            currentProfileData.turnOns.some((turnOn: any) => String(turnOn?._id ?? turnOn?.id ?? turnOn) === String(item._id))
        );
    }, [turnOnData, currentProfileData?.turnOns]);
    // Photos for the big carousel; without photos it is hidden (the dummy picture shows only in the round avatar)
    const carouselPhotos = React.useMemo(() => {
        const pictures = Array.isArray(currentProfileData?.profilePicture)
            ? currentProfileData.profilePicture
            : currentProfileData?.profilePicture ? [currentProfileData.profilePicture] : [];
        const source = pictures.length ? pictures : (Array.isArray(currentProfileData?.gallery) ? currentProfileData.gallery : []);
        return source.filter((photo: any) => !!photo?.url);
    }, [currentProfileData?.profilePicture, currentProfileData?.gallery]);
    const sendCrushNote = async () => {
        if (!inputText.trim()) return;
        const remaining = Number(userData?.crushNotesRemaining);
        if (Number.isFinite(remaining) && remaining <= 0) {
            if (setCrushNoteVisible) setCrushNoteVisible(false);
            NavigationService.navigate(NAVIGATION_CRUSH_PURCHESE_SCREEN);
            return;
        }
        const datasend = {
            receiverId: currentProfileData?.userId,
            message: inputText
        };

        try {
            const response = await dispatch(sendCrushNotesAPI(datasend));
            if (response?.statusCode === 200) {
                toastAlert.showToastError(response.message)
                if (crushNoteVisible) {
                    setCrushNoteVisible(false);
                    handleCrushNotes(currentProfileData)
                }
                dispatch(getProfile(true));
            }
        } catch (error) {
            if (setCrushNoteVisible) setCrushNoteVisible(false);
            setTimeout(() => {
                toastAlert.showToastError("You can only send one crush note to this user per 24 hours");
            }, 500);
            console.log("Error sending crush note:", error);
        }
    };

    const name = currentProfileData?.username ? currentProfileData?.username : currentProfileData?.name;
    const city = capitalizeFirstLetter(currentProfileData?.city) || currentProfileData?.homeTown || "";

    return (
        <AppSafeAreaView color="#212123">
            {/* Header: close and title, on the same wavy bar (and height) as Home */}
            <ImageBackground
                source={homeHeaderBg}
                resizeMode="stretch"
                style={[styles.header, { height: insets.top + TOP_BAR_HEIGHT, paddingTop: insets.top + metrics.hp1 + TOP_BAR_CONTENT_SHIFT }]}
            >
                <TouchableOpacity onPress={() => setCrushNoteVisible(false)} activeOpacity={0.7} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={styles.closeArea}>
                    <FastImage source={profileCloseIcon} resizeMode="contain" style={styles.closeIcon} />
                    <AppText type={EIGHTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} numberOfLines={1} style={styles.headerTitle}>
                        Send a message
                    </AppText>
                </TouchableOpacity>
            </ImageBackground>

            {/* The message bar is outside this list, so the list has nothing to scroll to when the keyboard opens */}
            <ScrollView
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <AppText weight={PLAYFAIR_BOLD} color={WHITE} type={TWENTY} style={styles.tagline}>
                    Turn Every Crush into a Real Chance — 4x More Connections!
                </AppText>

                {carouselPhotos.length > 0 ? (
                    <FlatList
                        data={carouselPhotos}
                        keyExtractor={(item: any, index: number) => String(item?._id || item?.url || index)}
                        renderItem={({ item, index }: any) => (
                            <FastImage
                                source={{ uri: item.url, priority: FastImage.priority.normal, cache: FastImage.cacheControl.immutable }}
                                resizeMode="cover"
                                style={[styles.photo, index === carouselPhotos.length - 1 && styles.lastPhoto]}
                            />
                        )}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        snapToInterval={ITEM_WIDTH + SPACING}
                        decelerationRate="fast"
                        bounces={false}
                        contentContainerStyle={styles.carousel}
                    />
                ) : null}

                <View style={styles.body}>
                    <View style={styles.identityRow}>
                        <PortraitAvatar source={profileImageSource(currentProfileData)} style={styles.avatar} />
                        <View style={styles.identityText}>
                            <View style={styles.row}>
                                <AppText type={TWENTY} weight={OUTFIT_SEMI_BOLD} color={WHITE} numberOfLines={1} style={[styles.creamText, styles.shrink]}>
                                    {name}
                                </AppText>
                                {currentProfileData?.faceVerified ? (
                                    <FastImage source={verifiedBadgeIcon} resizeMode="contain" style={styles.verifiedBadge} />
                                ) : null}
                            </View>
                            {currentProfileData?.age ? (
                                <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.creamText}>
                                    {currentProfileData.age} years
                                </AppText>
                            ) : null}
                        </View>
                    </View>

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
                                    <View key={String(item._id)} style={styles.cardSlot}>
                                        <ImageBackground source={turnOnCard} resizeMode="stretch" style={styles.card}>
                                            <AppText type={EIGHTEEN} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.cardTitle} numberOfLines={1}>
                                                {item.value}
                                            </AppText>
                                            <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.cardMessage} numberOfLines={3}>
                                                {item.message}
                                            </AppText>
                                        </ImageBackground>
                                        <FastImage source={TURN_ON_IMAGES[item.value]} resizeMode="contain" style={styles.illustration} />
                                    </View>
                                ))}
                            </View>
                        </>
                    ) : null}
                </View>
            </ScrollView>

            {/* Moves with the keyboard frame by frame */}
            <KeyboardStickyView style={styles.stickyBar}>
                {crushNotesRemaining !== null && (
                    <View style={[styles.remainingPill, crushNotesRemaining === 0 && styles.remainingPillEmpty]}>
                        <AppText type={TWELVE} weight={OUTFIT_MEDIUM} style={styles.remainingIcon}>
                            {"💌"}
                        </AppText>
                        <AppText type={TWELVE} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.creamText}>
                            {crushNotesRemaining === 0 ? "No Chat left" : "Chat left: "}
                        </AppText>
                        {crushNotesRemaining > 0 && (
                            <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} style={styles.remainingCount}>
                                {crushNotesRemaining}
                            </AppText>
                        )}
                    </View>
                )}
                {/* Same message box as a chat */}
                <View style={[styles.inputBar, { paddingBottom: insets.bottom + metrics.hp1_5 }]}>
                    <View style={styles.inputBox}>
                        <TextInput
                            allowFontScaling={false}
                            style={styles.textInput}
                            value={inputText}
                            onChangeText={setInputText}
                            placeholder="Message..."
                            multiline
                            placeholderTextColor="#6E7380"
                        />
                    </View>
                    <TouchableOpacityView onPress={sendCrushNote} style={styles.sendButton}>
                        <FastImage source={chatSendButton} resizeMode="contain" style={styles.sendIcon} />
                    </TouchableOpacityView>
                </View>
            </KeyboardStickyView>
        </AppSafeAreaView>
    )
};
export default CrushNotesSender;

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
        // The content sits a little lower, closer to the wavy edge (same as Home and Chats)
    paddingBottom: TOP_BAR_PADDING_BOTTOM - TOP_BAR_CONTENT_SHIFT,
    },
    closeArea: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
    },
    closeIcon: {
        height: metrics.hp3_5,
        width: metrics.hp3_5,
    },
    headerTitle: {
        flexShrink: 1,
        color: CREAM,
        marginLeft: metrics.hp1_5,
    },
    scrollContent: {
        paddingBottom: metrics.hp20,
    },
    tagline: {
        color: CREAM,
        textAlign: "center",
        paddingHorizontal: metrics.hp3,
        marginTop: metrics.hp2,
        marginBottom: metrics.hp2,
    },
    carousel: {
        paddingLeft: CAROUSEL_SIDE,
        paddingRight: CAROUSEL_SIDE,
    },
    photo: {
        width: ITEM_WIDTH,
        height: ITEM_HEIGHT,
        marginRight: SPACING,
        borderWidth: 1,
        borderColor: "#FFFFFFCC",
    },
    lastPhoto: {
        marginRight: 0,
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
    stickyBar: { position: "absolute", left: 0, right: 0, bottom: 0 },
    remainingPill: {
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "center",
        paddingHorizontal: metrics.hp2,
        paddingVertical: metrics.hp0_7,
        marginBottom: metrics.hp1,
        borderRadius: metrics.hp4,
        borderWidth: 1,
        borderColor: ACCENT,
        backgroundColor: "rgba(33,33,35,0.92)",
    },
    remainingPillEmpty: { borderColor: "#FF5A5F" },
    remainingIcon: { marginRight: metrics.hp0_7 },
    remainingCount: { color: ACCENT },
    inputBar: {
        flexDirection: "row",
        alignItems: "flex-end",
        paddingHorizontal: metrics.hp2,
        paddingTop: metrics.hp1_5,
        backgroundColor: "#151517",
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: "#FAFAFA1A",
    },
    inputBox: {
        flex: 1,
        minHeight: metrics.hp5_5,
        justifyContent: "center",
        borderRadius: metrics.hp5,
        backgroundColor: "#1F272A",
        paddingHorizontal: metrics.hp2,
        paddingVertical: metrics.hp0_5,
    },
    textInput: {
        color: CREAM,
        maxHeight: metrics.hp12,
        fontSize: fontSize(15),
        fontFamily: OutfitRegular,
        paddingVertical: Platform.OS === "ios" ? metrics.hp1 : metrics.hp0_5,
    },
    sendButton: {
        marginLeft: metrics.hp1,
    },
    sendIcon: {
        height: metrics.hp5_5,
        width: metrics.hp5_5,
    },
});
