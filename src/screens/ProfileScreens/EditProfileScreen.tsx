import React, { useEffect, useState, useRef } from "react";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { FlatList, ScrollView, StyleSheet, View, Modal, ImageBackground, Pressable } from "react-native";
import metrics from "../../assets/Metrics";
import { newColor } from "../../theme/colors";
import { AppText, EIGHTEEN, FORTEEN, WHITE, TWELVE, TWENTY } from "../../common/AppText";
import { bottomLayerShort, chatBackIcon, chatUnreadBg, dobConfirmCard, homeHeaderBg, verifyPillBg } from "../../helper/ImageAssets";
import { Screen } from "../../theme/dimens";
import FastImage from "react-native-fast-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import FrameButton from "../../components/Onboarding/FrameButton";
import { FIFTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, PLAYFAIR_BOLD, THIRTEEN, THIRTY } from "../../common/AppText";
import { TOP_BAR_CONTENT_SHIFT, TOP_BAR_HEIGHT, TOP_BAR_PADDING_BOTTOM } from "../HomeScreens/home/components/HomeFilterTabs";
import { TouchableOpacityView } from "../../common/TouchableOpacityView";
import NavigationService from "../../navigation/NavigationService";
import { useDispatch, useSelector } from "react-redux";
import { editProfile, getProfile } from "../../actions/authActions";
import DOBPicker from "../../components/DOBPicker";
import { scale, verticalScale } from "react-native-size-matters";
import { NAVIAGATION_PROFILE_PREVIEW_NEW_SCREEN } from "../../navigation/routes";
import { HEIGHTS_CM, HEIGHTS_FT } from "../../helper/heights";

const MARK_HEIGHT = verticalScale(20);
const CREAM = "#F2EDE7";
const MUTED = "#A9A6A8";
const GOLD = "#E2B865";
const ACCENT = "#E6B7A8";
/** Ruler lines that are not the chosen height */
const RULER_MARK = "#5A5860";

/**
 * One field on the dark rounded box: a small grey label over the value. Without a value only the label shows, as a
 * placeholder. `onPress` makes it tappable, with a ">" on the right.
 */
const ProfileField = ({ label, value, onPress }: { label: string; value?: string; onPress?: () => void }) => {
    const body = (
        <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={styles.field}>
            <View style={styles.fieldText}>
                {value ? (
                    <>
                        <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.fieldLabel}>{label}</AppText>
                        <AppText type={EIGHTEEN} weight={OUTFIT_MEDIUM} color={WHITE} numberOfLines={1} style={styles.fieldValue}>{value}</AppText>
                    </>
                ) : (
                    <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.fieldPlaceholder}>{label}</AppText>
                )}
            </View>
            {onPress ? <FastImage source={chatBackIcon} resizeMode="contain" style={styles.chevron} /> : null}
        </ImageBackground>
    );
    return onPress ? <TouchableOpacityView onPress={onPress}>{body}</TouchableOpacityView> : body;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "17 Jul, 1998" */
const formatBirthday = (d: Date | null) => (d ? `${String(d.getDate()).padStart(2, "0")} ${MONTHS[d.getMonth()]}, ${d.getFullYear()}` : "");
/** Age today (one less until this year's birthday has come) */
const ageFrom = (dob: Date) => {
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
    return age;
};
/** The confirm card image is 1056x1326; the wave under the couple ends about 32% down */
const AGE_CARD_WIDTH = Screen.Width / 1.12;
const AGE_CARD_HEIGHT = AGE_CARD_WIDTH * (1326 / 1056);

const EditProfileScreen = () => {
    const dispatch = useDispatch();
    const insets = useSafeAreaInsets();
    const userData = useSelector((state: any) => state?.auth?.userData);

    // New States
    const [localSexuality, setLocalSexuality] = useState(userData?.sexualOrientation || "");
    const [localDate, setLocalDate] = useState<Date | null>(null);
    const [localHeight, setLocalHeight] = useState(userData?.height || "4'0\"");
    const [showSexualityModal, setShowSexualityModal] = useState(false);
    const [showAgePicker, setShowAgePicker] = useState(false);
    // Picked in the wheel, waiting for the "You're X" card's Confirm
    const [pendingDate, setPendingDate] = useState<Date | null>(null);
    const [ageConfirmVisible, setAgeConfirmVisible] = useState(false);
    const [showHeightModal, setShowHeightModal] = useState(false);
    const [selectFtCm, setSelectFtCm] = useState("FT");
    const [isUpdating, setIsUpdating] = useState(false);
    const [tempSexuality, setTempSexuality] = useState("");
    const heightScrollViewRef = useRef<any>(null);
    const SEXUALITY_OPTIONS = [
        { id: "2", title: "Straight", sendTitle: "straight" },
        { id: "4", title: "HomoSexual", sendTitle: "homoSexual" },
        { id: "5", title: "Bisexual", sendTitle: "bisexual" },
        { id: "6", title: "Asexual", sendTitle: "asexual" },
        { id: "7", title: "Queer", sendTitle: "queer" },
    ];

    useEffect(() => {
        if (userData?.dateOfBirth) {
            setLocalDate(new Date(userData.dateOfBirth));
        } else if (userData?.age) {
            const today = new Date();
            setLocalDate(new Date(today.getFullYear() - userData.age, today.getMonth(), today.getDate()));
        }
    }, [userData?.dateOfBirth, userData?.age]);

    const formattedDate = localDate ? localDate.toISOString().split("T")[0] : null;

    const currentDataSource = selectFtCm === "FT" ? HEIGHTS_FT : HEIGHTS_CM;
    const centerOffset = (verticalScale(400) / 2) - (MARK_HEIGHT / 2);

    useEffect(() => {
        if (showHeightModal && heightScrollViewRef.current) {
            const index = currentDataSource.indexOf(localHeight) !== -1
                ? currentDataSource.indexOf(localHeight)
                : (selectFtCm === "FT" ? HEIGHTS_FT.indexOf("4'0\"") : HEIGHTS_CM.indexOf("170 cm"));
            const offset = index * MARK_HEIGHT;
            setTimeout(() => {
                heightScrollViewRef.current?.scrollTo({ y: offset, animated: false });
            }, 50);
        }
    }, [showHeightModal, selectFtCm]);

    useEffect(() => {
        if (showSexualityModal) {
            setTempSexuality(localSexuality);
        }
    }, [showSexualityModal]);

    const handleHeightScroll = (event: any) => {
        const yOffset = event.nativeEvent.contentOffset.y;
        const index = Math.round(yOffset / MARK_HEIGHT);
        if (index >= 0 && index < currentDataSource.length) {
            setLocalHeight(currentDataSource[index]);
        }
    };

    const renderRulerMark = (item: any, index: any) => {
        let markStyle = styles.smallMark;
        let markWidth = scale(25);
        let markText = null;
        if (selectFtCm === "FT") {
            const inches = index % 12;
            if (inches === 0) {
                markStyle = styles.largeMark;
                markWidth = scale(60);
                markText = item;
            } else if (inches === 6) {
                markWidth = scale(45);
            } else if (inches % 2 === 0) {
                markWidth = scale(30);
            }
        } else {
            const cm = parseInt(item);
            if (cm % 10 === 0) {
                markStyle = styles.largeMark;
                markWidth = scale(60);
                markText = item;
            } else if (cm % 5 === 0) {
                markWidth = scale(40);
            }
        }
        return (
            <View key={index} style={styles.rulerMarkContainer}>
                {markText && (
                    <AppText type={TWELVE} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.markText}>
                        {markText}
                    </AppText>
                )}
                <View style={[styles.rulerMark, markStyle, { width: markWidth, backgroundColor: localHeight === item ? ACCENT : RULER_MARK }]} />
            </View>
        );
    };

    const handleUpdate = async () => {
        setIsUpdating(true);
        const payload: any = {};
        if (localSexuality !== userData?.sexualOrientation) payload.sexualOrientation = localSexuality;
        if (formattedDate && formattedDate !== userData?.dateOfBirth) payload.dateOfBirth = formattedDate;
        if (localHeight !== userData?.height) payload.height = localHeight;

        if (Object.keys(payload).length > 0) {
            await dispatch(editProfile(payload, true) as any);
            dispatch(getProfile());
        }
        setIsUpdating(false);
        NavigationService.goBack();
    };

    const originalDate = userData?.dateOfBirth
        ? new Date(userData.dateOfBirth).toISOString().split("T")[0]
        : "";

    const currentDate = localDate
        ? localDate.toISOString().split("T")[0]
        : "";

    const hasChanges =
        localSexuality !== (userData?.sexualOrientation || "") ||
        localHeight !== (userData?.height || "") ||
        currentDate !== originalDate;
    return (
        <AppSafeAreaView color={newColor.blackNew}>
            {/* Header: back, "Edit Profile" and Preview, on the same wavy bar (and height) as Home */}
            <ImageBackground
                source={homeHeaderBg}
                resizeMode="stretch"
                style={[styles.header, { height: insets.top + TOP_BAR_HEIGHT, paddingTop: insets.top + metrics.hp1 + TOP_BAR_CONTENT_SHIFT }]}
            >
                <TouchableOpacityView onPress={() => NavigationService.goBack()} style={styles.headerBack}>
                    <FastImage source={chatBackIcon} resizeMode="contain" style={styles.backIcon} />
                    <AppText type={EIGHTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.headerTitle}>Edit Profile</AppText>
                </TouchableOpacityView>
                <TouchableOpacityView onPress={() => NavigationService.navigate(NAVIAGATION_PROFILE_PREVIEW_NEW_SCREEN)}>
                    {/* Same outlined pill as "Verify" on My Profile */}
                    <ImageBackground source={verifyPillBg} resizeMode="stretch" style={styles.previewPill}>
                        <AppText type={THIRTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.goldText}>Preview</AppText>
                    </ImageBackground>
                </TouchableOpacityView>
            </ImageBackground>

            <ScrollView contentContainerStyle={styles.fields} showsVerticalScrollIndicator={false}>
                {/* Username and location can't be changed here: no arrow */}
                <ProfileField label="Username" value={userData?.username ? userData?.username : userData?.firstName} />
                <ProfileField label="Sexuality" value={localSexuality} onPress={() => setShowSexualityModal(true)} />
                <ProfileField
                    label="Age"
                    value={localDate ? `${ageFrom(localDate)} years` : undefined}
                    onPress={() => setShowAgePicker(true)}
                />
                <ProfileField label="Height" value={localHeight} onPress={() => setShowHeightModal(true)} />
                <ProfileField label="Location" value={userData?.city || userData?.homeTown || ""} />
            </ScrollView>

            {/* Peach once something changed, dark (and inactive) before */}
            <ImageBackground source={bottomLayerShort} resizeMode="stretch" style={[styles.bottomLayer, { paddingBottom: insets.bottom + metrics.hp2 }]}>
                <FrameButton
                    label="Update Profile"
                    onPress={handleUpdate}
                    active={hasChanges}
                    disabled={!hasChanges}
                    loading={isUpdating}
                />
            </ImageBackground>

            {/* Sexuality Modal */}
            <Modal visible={showSexualityModal} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setShowSexualityModal(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.modalTitle}>Select Sexuality</AppText>
                        <FlatList
                            data={SEXUALITY_OPTIONS}
                            keyExtractor={(item, idx) => String(idx)}
                            scrollEnabled={false}
                            renderItem={({ item, index }) => {
                                const isSelected = tempSexuality === item.title;
                                return (
                                    <TouchableOpacityView
                                        style={[styles.sexualityOption, index === SEXUALITY_OPTIONS.length - 1 && styles.lastOption]}
                                        onPress={() => setTempSexuality(item.title)}
                                    >
                                        <AppText type={FIFTEEN} weight={isSelected ? OUTFIT_SEMI_BOLD : OUTFIT_REGULAR} color={WHITE} style={isSelected ? styles.optionSelected : styles.optionText}>
                                            {item.title}
                                        </AppText>
                                        <View style={[styles.radioOuter, isSelected && styles.radioOuterSelected]}>
                                            {isSelected && <View style={styles.radioInner} />}
                                        </View>
                                    </TouchableOpacityView>
                                )
                            }}
                        />
                        <View style={styles.modalActions}>
                            <FrameButton pill label="Cancel" onPress={() => setShowSexualityModal(false)} style={styles.modalButton} />
                            <FrameButton pill
                                label="Save"
                                active
                                onPress={() => { setLocalSexuality(tempSexuality); setShowSexualityModal(false); }}
                                style={styles.modalButton}
                            />
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Height Modal */}
            <Modal visible={showHeightModal} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setShowHeightModal(false)}>
                <View style={styles.modalOverlay}>
                    {/* Tapping outside the card closes it (the chosen height stays, same as Confirm) */}
                    <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowHeightModal(false)} />
                    <View style={styles.rulerModalContent}>
                        <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.modalTitle}>Select Height</AppText>
                        {/* <View style={styles.selectCm}>
                            <TouchableOpacityView onPress={() => setSelectFtCm("FT")} style={[styles.selectedBack, { backgroundColor: selectFtCm === "FT" ? colors.green : colors.lightBack }]}>
                                <AppText type={TWELVE} color={selectFtCm === "FT" ? BLACK : OPECITY} weight={INTER_SEMI_BOLD}>FT</AppText>
                            </TouchableOpacityView>
                            <TouchableOpacityView onPress={() => setSelectFtCm("CM")} style={[styles.selectedBack, { backgroundColor: selectFtCm === "CM" ? colors.green : colors.lightBack }]}>
                                <AppText type={TWELVE} color={selectFtCm === "CM" ? BLACK : OPECITY} weight={INTER_SEMI_BOLD}>CM</AppText>
                            </TouchableOpacityView>
                        </View> */}

                        <View style={{ height: verticalScale(300), width: '100%', marginTop: metrics.hp2 }}>
                            <ScrollView
                                ref={heightScrollViewRef}
                                showsVerticalScrollIndicator={false}
                                snapToInterval={MARK_HEIGHT}
                                decelerationRate="fast"
                                onScroll={handleHeightScroll}
                                scrollEventThrottle={16}
                                contentContainerStyle={{ paddingTop: centerOffset, paddingBottom: centerOffset }}
                            >
                                {currentDataSource.map(renderRulerMark)}
                            </ScrollView>
                        </View>

                        <AppText type={THIRTY} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.heightValue}>{localHeight}</AppText>

                        <FrameButton label="Confirm Height" active onPress={() => setShowHeightModal(false)} style={styles.confirmHeightBtn} />
                    </View>
                </View>
            </Modal>

            {/* Age: same flow as the sign-up birthday step - the wheel picker, then the "You're X" card to confirm */}
            {showAgePicker && (
                <DOBPicker
                    visible={showAgePicker}
                    onClose={() => setShowAgePicker(false)}
                    initialDate={pendingDate || localDate || new Date(1998, 6, 17)}
                    onConfirm={(d) => {
                        setPendingDate(d);
                        setShowAgePicker(false);
                        // After the picker has closed (two modals at once don't show on iOS)
                        setTimeout(() => setAgeConfirmVisible(true), 500);
                    }}
                />
            )}
            <Modal transparent animationType="fade" statusBarTranslucent visible={ageConfirmVisible} onRequestClose={() => setAgeConfirmVisible(false)}>
                <View style={styles.ageConfirmBackdrop}>
                    {/* The whole card (couple on top, wave, rounded body) is one image; the content sits below the wave */}
                    <ImageBackground source={dobConfirmCard} resizeMode="stretch" style={styles.ageConfirmCard}>
                        <AppText type={THIRTY} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.ageConfirmAge}>
                            {pendingDate ? `You’re ${ageFrom(pendingDate)}` : ""}
                        </AppText>
                        <AppText type={FORTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.ageConfirmBorn}>
                            Born {formatBirthday(pendingDate)}
                        </AppText>
                        <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.ageConfirmNote}>
                            Saved when you tap Update Profile.
                        </AppText>
                        <FrameButton
                            label="Confirm"
                            active
                            onPress={() => {
                                if (pendingDate) setLocalDate(pendingDate);
                                setAgeConfirmVisible(false);
                            }}
                            style={styles.ageConfirmButton}
                        />
                        <FrameButton
                            label="Edit date"
                            onPress={() => {
                                setAgeConfirmVisible(false);
                                setTimeout(() => setShowAgePicker(true), 400);
                            }}
                            style={styles.ageEditButton}
                        />
                    </ImageBackground>
                </View>
            </Modal>

        </AppSafeAreaView>
    );
};
export default EditProfileScreen;

const styles = StyleSheet.create({
    header: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: metrics.hp2,
        // The content sits a little lower, closer to the wavy edge (same as Home and Chats)
    paddingBottom: TOP_BAR_PADDING_BOTTOM - TOP_BAR_CONTENT_SHIFT,
    },
    headerBack: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
    },
    backIcon: {
        height: metrics.hp3_5,
        width: metrics.hp3_5,
    },
    headerTitle: {
        color: CREAM,
        marginLeft: metrics.hp1,
    },
    previewPill: {
        height: metrics.hp4,
        paddingHorizontal: metrics.hp2,
        alignItems: "center",
        justifyContent: "center",
    },
    goldText: {
        color: GOLD,
    },
    fields: {
        paddingHorizontal: metrics.hp2,
        paddingTop: metrics.hp2,
        paddingBottom: metrics.hp20,
        gap: metrics.hp1_2,
    },
    field: {
        minHeight: metrics.hp8,
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: metrics.hp2,
        paddingVertical: metrics.hp1_2,
    },
    fieldText: {
        flex: 1,
    },
    fieldLabel: {
        color: MUTED,
    },
    fieldValue: {
        color: CREAM,
        marginTop: metrics.hp0_3,
        textTransform: "capitalize",
    },
    fieldPlaceholder: {
        color: MUTED,
    },
    // The back arrow turned round
    chevron: {
        height: metrics.hp2_5,
        width: metrics.hp2_5,
        transform: [{ rotate: "180deg" }],
        marginLeft: metrics.hp1,
    },
    bottomLayer: {
        width: "100%",
        paddingTop: metrics.hp5,
        position: "absolute",
        bottom: 0,
    },
    ageConfirmBackdrop: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#00000095",
    },
    ageConfirmCard: {
        width: AGE_CARD_WIDTH,
        height: AGE_CARD_HEIGHT,
        paddingTop: AGE_CARD_HEIGHT * 0.32,
    },
    ageConfirmAge: {
        color: "#E6B7A8",
        textAlign: "center",
    },
    ageConfirmBorn: {
        color: CREAM,
        textAlign: "center",
        marginTop: metrics.hp0_5,
    },
    ageConfirmNote: {
        color: "#BDBABC",
        textAlign: "center",
        marginTop: metrics.hp0_8,
    },
    ageConfirmButton: {
        marginTop: metrics.hp2_5,
    },
    ageEditButton: {
        marginTop: metrics.hp1_5,
    },
    // Sexuality / height popups: same look as the popups in Settings
    modalOverlay: {
        flex: 1,
        backgroundColor: "rgba(12, 12, 14, 0.8)",
        justifyContent: "center",
        paddingHorizontal: metrics.hp2,
    },
    modalCard: {
        backgroundColor: "#2A2A2D",
        borderRadius: metrics.hp2,
        paddingHorizontal: metrics.hp2_5,
        paddingVertical: metrics.hp3,
    },
    modalTitle: {
        color: CREAM,
        textAlign: "center",
        marginBottom: metrics.hp1_5,
    },
    sexualityOption: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingVertical: metrics.hp1_8,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: "#FFFFFF1A",
    },
    lastOption: {
        borderBottomWidth: 0,
    },
    optionText: {
        color: MUTED,
    },
    optionSelected: {
        color: CREAM,
    },
    radioOuter: {
        width: metrics.hp2_5,
        height: metrics.hp2_5,
        borderRadius: metrics.hp1_5,
        borderWidth: 2,
        borderColor: "#5A5860",
        justifyContent: "center",
        alignItems: "center",
    },
    radioOuterSelected: {
        borderColor: ACCENT,
    },
    radioInner: {
        width: metrics.hp1_2,
        height: metrics.hp1_2,
        borderRadius: metrics.hp0_6,
        backgroundColor: ACCENT,
    },
    modalActions: {
        flexDirection: "row",
        marginTop: metrics.hp2_5,
    },
    modalButton: {
        flex: 1,
        marginHorizontal: metrics.hp0_5,
    },
    rulerModalContent: {
        backgroundColor: "#2A2A2D",
        borderRadius: metrics.hp2,
        paddingHorizontal: metrics.hp2,
        paddingVertical: metrics.hp3,
        alignItems: "center",
    },
    heightValue: {
        color: ACCENT,
        marginTop: metrics.hp1,
        fontVariant: ["lining-nums"],
    },
    rulerMarkContainer: {
        height: MARK_HEIGHT,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
    },
    rulerMark: {
        height: verticalScale(2),
    },
    smallMark: {
        width: scale(25),
    },
    largeMark: {
        width: scale(60),
    },
    markText: {
        color: MUTED,
        marginRight: scale(10),
        minWidth: scale(40),
        textAlign: "right",
    },
    confirmHeightBtn: {
        alignSelf: "stretch",
        marginTop: metrics.hp2,
    }
});
