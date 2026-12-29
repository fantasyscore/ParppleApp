import React, { useCallback, useEffect, useState } from "react";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { ImageBackground, Modal, ScrollView, StyleSheet, View } from "react-native";
import { openWebPage, PARPPLE_LINKS } from "./WebPageScreen";
import { emailNewIcon, privacyNewIcon, termsandConditionNewIcon, safetyCenterNewIcon, helpAndSupportNewIcon, blackIcon as blockUserNewIcon, deleteNewIcon, applogo, childIcon, bottomLayerShort, chatBackIcon, chatUnreadBg, homeHeaderBg } from "../../helper/ImageAssets";
import metrics from "../../assets/Metrics";
import FastImage from "react-native-fast-image";
import Svg, { Path } from "react-native-svg";
import Toast from "react-native-toast-message";

import { AppText, EIGHTEEN, FIFTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, PLAYFAIR_BOLD, THIRTEEN, TWELVE, TWENTY, WHITE } from "../../common/AppText";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import FrameButton from "../../components/Onboarding/FrameButton";
import { TOP_BAR_CONTENT_SHIFT, TOP_BAR_HEIGHT, TOP_BAR_PADDING_BOTTOM } from "../HomeScreens/home/components/HomeFilterTabs";


import { TouchableOpacityView } from "../../common/TouchableOpacityView";
import { useDispatch, useSelector } from "react-redux";
import { endSession, logoutUser } from "../../actions/sessionActions";
import { getBlockedUsersAPI } from "../../actions/authActions";
import NavigationService from "../../navigation/NavigationService";
import { appOperation } from "../../appOperation";
import { NAVIGATION_BLOCKED_USERS_SCREEN, NAVIGATION_DELETE_ACCOUNT_SCREEN, NAVIGATION_HELP_FEEDBACK_SCREEN, NAVIGATION_MY_FEEDBACK_SCREEN } from "../../navigation/routes";
import { usePublishToggle } from './profile/hooks/usePublishToggle';

/** The account's phone number (phone sign-in), in the shapes the profile may carry it */
const accountPhoneOf = (user: any): string => String(user?.phoneNumber || user?.phone || user?.mobileNumber || "").trim();
/** "9876543210" -> "+91 98765 43210"; anything else as it is */
const formatAccountPhone = (phone: string) => {
    const digits = phone.replace(/\D/g, "");
    const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
    return local.length === 10 ? `+91 ${local.slice(0, 5)} ${local.slice(5)}` : phone;
};

const PhoneRowIcon = ({ color, size }: { color: string; size: number }) => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
            d="M6.6 10.8a15.1 15.1 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11.4 11.4 0 003.6.57 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.57 3.57a1 1 0 01-.25 1l-2.22 2.23z"
            fill={color}
        />
    </Svg>
);

/** A clipboard with lines: the feedback I sent */
const MyFeedbackRowIcon = ({ color, size }: { color: string; size: number }) => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
            d="M9 4h6M9 4a1 1 0 00-1 1v1h8V5a1 1 0 00-1-1M9 4H8.5M15 4h.5M8 5H6.5A1.5 1.5 0 005 6.5v13A1.5 1.5 0 006.5 21h11a1.5 1.5 0 001.5-1.5v-13A1.5 1.5 0 0017.5 5H16M8.5 11h7M8.5 14.5h7M8.5 18h4"
            stroke={color}
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
        />
    </Svg>
);

type ConfirmAction = "logout" | "delete";

const CREAM = "#F2EDE7";
const MUTED = "#A9A6A8";
const DANGER = "#E5534B";
const SCREEN_COLOR = "#212123";

/** The back arrow turned round */
const Chevron = ({ danger }: { danger?: boolean }) => (
    <FastImage source={chatBackIcon} resizeMode="contain" tintColor={danger ? DANGER : undefined} style={styles.chevron} />
);

/** One row: icon, title and (when it opens something) a ">" */
const SettingRow = ({ icon, iconNode, title, onPress, danger }: { icon?: any; iconNode?: React.ReactNode; title: string; onPress?: () => void; danger?: boolean }) => (
    <TouchableOpacityView onPress={onPress} disabled={!onPress} style={styles.row}>
        {iconNode ? (
            <View style={styles.rowIcon}>{iconNode}</View>
        ) : (
            <FastImage source={icon} resizeMode="contain" tintColor={danger ? DANGER : CREAM} style={styles.rowIcon} />
        )}
        <AppText type={FIFTEEN} weight={OUTFIT_MEDIUM} color={WHITE} numberOfLines={1} style={[styles.rowTitle, danger && styles.dangerText]}>
            {title}
        </AppText>
        {onPress ? <Chevron danger={danger} /> : null}
    </TouchableOpacityView>
);

/** A group of rows on the dark rounded box (same as an unread chat on the Chats screen) */
const Card = ({ children }: { children: React.ReactNode }) => (
    <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={styles.card}>
        {children}
    </ImageBackground>
);

const Divider = () => <View style={styles.divider} />;

const SectionTitle = ({ children }: { children: string }) => (
    <AppText type={THIRTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.sectionHeader}>
        {children}
    </AppText>
);

const SettingScreen = () => {
    const insets = useSafeAreaInsets();
    const userData = useSelector((state: any) => state.auth.userData);
    const dispatch = useDispatch();
    const [confirmVisible, setConfirmVisible] = useState(false);
    const [confirmAction, setConfirmAction] = useState<ConfirmAction>("logout");
    const [isProcessing, setIsProcessing] = useState(false);
    const [deleteSuccessVisible, setDeleteSuccessVisible] = useState(false);
    // "Delete Account Permanently" first offers to hide the profile instead (the same Hide Profile as on the Profile screen)
    const [leavePromptVisible, setLeavePromptVisible] = useState(false);
    const publish = usePublishToggle(userData);
    // Offered only when the Profile screen's button says "Hide Profile": not when the profile is already hidden ("Publish
    // Profile") and not for men without a publish plan ("Get Subscription", they can't hide it)
    const canHideInstead = !publish.isHidden && !publish.needsSubscription;

    const closeLeavePrompt = useCallback(() => setLeavePromptVisible(false), []);
    // Hide Profile: exactly what the Profile screen's button does
    const hideInstead = useCallback(() => {
        setLeavePromptVisible(false);
        publish.onPress();
    }, [publish]);
    // Still wants to go: the delete account page, as before
    const continueToDelete = useCallback(() => {
        setLeavePromptVisible(false);
        NavigationService.navigate(NAVIGATION_DELETE_ACCOUNT_SCREEN);
    }, []);

    // Load the blocked users while Settings is open, so the list is already there when its page opens
    useEffect(() => {
        dispatch(getBlockedUsersAPI());
    }, [dispatch]);

    const openBlockedUsers = useCallback(() => {
        // Refresh once more on the way in; the page shows what is already in the store meanwhile
        dispatch(getBlockedUsersAPI());
        NavigationService.navigate(NAVIGATION_BLOCKED_USERS_SCREEN);
    }, [dispatch]);

    // After "delete account": the account is gone, so only the phone side is torn down (no logout API call)
    const handleLogoutConfirmed = () => {
        dispatch(endSession());
    };

    const openConfirm = useCallback((action: ConfirmAction) => {
        setConfirmAction(action);
        setConfirmVisible(true);
    }, []);

    const closeConfirm = useCallback(() => {
        if (isProcessing) return;
        setConfirmVisible(false);
    }, [isProcessing]);

    const handleConfirmYes = useCallback(async () => {
        if (confirmAction === "logout") {
            setConfirmVisible(false);
            // Tells the server (push token, auth token, socket), then logs out on the phone even if that failed
            dispatch(logoutUser());
            return;
        }

        // delete flow
        setIsProcessing(true);
        try {
            const response: any = await appOperation.customer.deleteAccount();
            if (response?.statusCode === 200) {
                setConfirmVisible(false);
                setDeleteSuccessVisible(true);
            } else {
                Toast.show({
                    type: "error",
                    text2: "Unable to delete your account. Please try again.",
                });
            }
        } catch {
            Toast.show({
                type: "error",
                text2: "Unable to delete your account. Please try again.",
            });
        } finally {
            setIsProcessing(false);
        }
    }, [confirmAction, dispatch]);
    return (
        <AppSafeAreaView color={SCREEN_COLOR}>
            {/* Header: back and "Settings", on the same wavy bar (and height) as Home */}
            <ImageBackground
                source={homeHeaderBg}
                resizeMode="stretch"
                style={[styles.header, { height: insets.top + TOP_BAR_HEIGHT, paddingTop: insets.top + metrics.hp1 + TOP_BAR_CONTENT_SHIFT }]}
            >
                <TouchableOpacityView onPress={() => NavigationService.goBack()} style={styles.headerBack}>
                    <FastImage source={chatBackIcon} resizeMode="contain" style={styles.backIcon} />
                    <AppText type={EIGHTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.headerTitle}>Settings</AppText>
                </TouchableOpacityView>
            </ImageBackground>

            {/* The logout bar below grows with the system navigation bar: the list leaves that much more room */}
            <ScrollView contentContainerStyle={[styles.content, { paddingBottom: metrics.hp18 + insets.bottom }]} showsVerticalScrollIndicator={false}>
                <SectionTitle>Account</SectionTitle>
                <Card>
                    {/* Signed in with a phone number: the number; otherwise (Google / Apple) the email */}
                    <View style={styles.row}>
                        {accountPhoneOf(userData) ? (
                            <View style={styles.rowIcon}>
                                <PhoneRowIcon color={CREAM} size={metrics.hp2_5} />
                            </View>
                        ) : (
                            <FastImage source={emailNewIcon} resizeMode="contain" tintColor={CREAM} style={styles.rowIcon} />
                        )}
                        <AppText type={FIFTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.mutedText}>
                            {accountPhoneOf(userData) ? "Phone Number" : "Email Id"}
                        </AppText>
                        <AppText type={FIFTEEN} weight={OUTFIT_MEDIUM} color={WHITE} numberOfLines={1} style={styles.emailValue}>
                            {accountPhoneOf(userData) ? formatAccountPhone(accountPhoneOf(userData)) : userData?.email || ""}
                        </AppText>
                    </View>
                </Card>

                <SectionTitle>Legal</SectionTitle>
                <Card>
                    <SettingRow icon={privacyNewIcon} title="Privacy Policy" onPress={() => openWebPage(PARPPLE_LINKS.privacy)} />
                    <Divider />
                    <SettingRow icon={termsandConditionNewIcon} title="Terms & Conditions" onPress={() => openWebPage(PARPPLE_LINKS.terms)} />
                    <Divider />
                    <SettingRow icon={safetyCenterNewIcon} title="Safety Center" onPress={() => openWebPage(PARPPLE_LINKS.safety)} />
                    <Divider />
                    <SettingRow icon={childIcon} title="Child Safety Standards" onPress={() => openWebPage(PARPPLE_LINKS.childSafety)} />
                </Card>

                <SectionTitle>Blocked</SectionTitle>
                <Card>
                    <SettingRow icon={blockUserNewIcon} title="Blocked Users" onPress={openBlockedUsers} />
                </Card>

                <SectionTitle>Contact Us</SectionTitle>
                {/* Opens the in-app form: feedback and safety concerns must be sendable without leaving the app */}
                <Card>
                    <SettingRow icon={helpAndSupportNewIcon} title="Help & Feedback" onPress={() => NavigationService.navigate(NAVIGATION_HELP_FEEDBACK_SCREEN)} />
                    <Divider />
                    {/* What I sent and where each one stands (Submitted / In review / Resolved / Closed) */}
                    <SettingRow
                        iconNode={<MyFeedbackRowIcon color={CREAM} size={metrics.hp2_5} />}
                        title="My Feedback"
                        onPress={() => NavigationService.navigate(NAVIGATION_MY_FEEDBACK_SCREEN)}
                    />
                </Card>

                <SectionTitle>Leaving Soon</SectionTitle>
                <Card>
                    <SettingRow icon={deleteNewIcon} title="Delete Account Permanently" onPress={() => setLeavePromptVisible(true)} danger />
                </Card>
            </ScrollView>

            <ImageBackground source={bottomLayerShort} resizeMode="stretch" style={[styles.bottomLayer, { paddingBottom: insets.bottom + metrics.hp2 }]}>
                <FrameButton label="Logout" onPress={() => openConfirm("logout")} />
            </ImageBackground>

            {/* Before deleting: hide the profile instead (when it can be hidden) or go on to delete */}
            <Modal animationType="fade" transparent statusBarTranslucent navigationBarTranslucent visible={leavePromptVisible} onRequestClose={closeLeavePrompt}>
                <View style={styles.modalBackdrop}>
                    <View style={styles.modalCard}>
                        <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.modalTitle}>
                            {canHideInstead ? 'Take a break instead?' : 'Delete account?'}
                        </AppText>
                        <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.modalText}>
                            {canHideInstead
                                ? 'Hide your profile and nobody will see you on Parpple. Your matches and chats stay, and you can publish it again anytime.'
                                : publish.isHidden
                                    ? 'Your profile is already hidden. Deleting your account removes your profile, matches and chats for good.'
                                    : 'Deleting your account removes your profile, matches and chats for good.'}
                        </AppText>
                        {canHideInstead ? (
                            <FrameButton label="Hide Profile" active onPress={hideInstead} style={styles.okButton} />
                        ) : null}
                        <FrameButton label="Delete Account" onPress={continueToDelete} style={styles.okButton} />
                        <AppText type={FIFTEEN} weight={OUTFIT_MEDIUM} color={WHITE} onPress={closeLeavePrompt} style={styles.leaveCancel}>
                            Cancel
                        </AppText>
                    </View>
                </View>
            </Modal>

            {/* Confirm (Logout / Delete) */}
            <Modal animationType="fade" transparent statusBarTranslucent visible={confirmVisible} onRequestClose={closeConfirm}>
                <View style={styles.modalBackdrop}>
                    <View style={styles.modalCard}>
                        <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.modalTitle}>
                            {confirmAction === "delete" ? "Delete account" : "Logout"}
                        </AppText>
                        <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.modalText}>
                            {confirmAction === "delete"
                                ? "Are you sure you want to delete your Parpple account?"
                                : "Are you sure you want to log out of Parpple?"}
                        </AppText>
                        {confirmAction === "delete" ? (
                            <AppText type={TWELVE} weight={OUTFIT_MEDIUM} color={WHITE} style={[styles.modalWarning, styles.dangerText]}>
                                This action cannot be undone.
                            </AppText>
                        ) : null}
                        <View style={styles.modalButtons}>
                            <FrameButton pill label="No" onPress={closeConfirm} disabled={isProcessing} style={styles.modalButton} />
                            <FrameButton pill
                                label={confirmAction === "delete" ? "Yes, delete" : "Yes"}
                                active
                                onPress={handleConfirmYes}
                                loading={isProcessing}
                                style={styles.modalButton}
                            />
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Account deleted */}
            <Modal
                animationType="fade"
                transparent
                statusBarTranslucent
                visible={deleteSuccessVisible}
                onRequestClose={() => {
                    setDeleteSuccessVisible(false);
                    handleLogoutConfirmed();
                }}
            >
                <View style={styles.modalBackdrop}>
                    <View style={[styles.modalCard, styles.centered]}>
                        <FastImage source={applogo} resizeMode="contain" style={styles.appLogo} />
                        <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.modalText}>
                            Your Parpple account has been deleted successfully.
                        </AppText>
                        <FrameButton
                            label="OK"
                            active
                            onPress={() => {
                                setDeleteSuccessVisible(false);
                                handleLogoutConfirmed();
                            }}
                            style={styles.okButton}
                        />
                    </View>
                </View>
            </Modal>
        </AppSafeAreaView>
    )
};

export default SettingScreen;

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
    content: {
        paddingHorizontal: metrics.hp2,
        paddingTop: metrics.hp1,
        paddingBottom: metrics.hp18,
    },
    sectionHeader: {
        color: MUTED,
        marginTop: metrics.hp2_5,
        marginBottom: metrics.hp1,
        marginLeft: metrics.hp1,
    },
    card: {
        paddingHorizontal: metrics.hp2,
        paddingVertical: metrics.hp0_5,
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        minHeight: metrics.hp6_5,
    },
    rowIcon: {
        height: metrics.hp2_5,
        width: metrics.hp2_5,
        marginRight: metrics.hp1_5,
    },
    rowTitle: {
        flex: 1,
        color: CREAM,
    },
    mutedText: {
        color: MUTED,
    },
    emailValue: {
        flex: 1,
        color: CREAM,
        textAlign: "right",
        marginLeft: metrics.hp2,
    },
    dangerText: {
        color: DANGER,
    },
    chevron: {
        height: metrics.hp2_5,
        width: metrics.hp2_5,
        transform: [{ rotate: "180deg" }],
        marginLeft: metrics.hp1,
    },
    divider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: "#FFFFFF1A",
        marginLeft: metrics.hp2_5 + metrics.hp1_5,
    },
    bottomLayer: {
        position: "absolute",
        bottom: 0,
        width: "100%",
        paddingTop: metrics.hp5,
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: "rgba(12, 12, 14, 0.8)",
        justifyContent: "center",
        paddingHorizontal: metrics.hp2,
    },
    modalCard: {
        backgroundColor: "#2A2A2D",
        borderRadius: metrics.hp2,
        paddingHorizontal: metrics.hp2,
        paddingVertical: metrics.hp3,
    },
    centered: {
        alignItems: "center",
    },
    modalTitle: {
        color: CREAM,
        textAlign: "center",
    },
    modalText: {
        color: MUTED,
        textAlign: "center",
        lineHeight: 22,
        marginTop: metrics.hp1,
    },
    modalWarning: {
        textAlign: "center",
        marginTop: metrics.hp1,
    },
    modalButtons: {
        flexDirection: "row",
        marginTop: metrics.hp3,
    },
    modalButton: {
        flex: 1,
        marginHorizontal: metrics.hp0_5,
    },
    appLogo: {
        width: metrics.hp10,
        height: metrics.hp10,
    },
    okButton: {
        alignSelf: "stretch",
        marginTop: metrics.hp2,
    },
    leaveCancel: {
        color: MUTED,
        textAlign: 'center',
        marginTop: metrics.hp2,
        paddingVertical: metrics.hp0_5,
    },
});
