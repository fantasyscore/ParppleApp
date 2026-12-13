import React, { useCallback, useState } from "react";
import { ImageBackground, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import FastImage from "react-native-fast-image";
import { AppText, fontSize, OUTFIT_REGULAR, PLAYFAIR_BOLD, THIRTEEN, TWELVE, TWENTY, WHITE } from "../../common/AppText";
import metrics from "../../assets/Metrics";
import { chatUnreadBg, shieldIcon } from "../../helper/ImageAssets";
import NavigationService from "../../navigation/NavigationService";
import { newColor } from "../../theme/colors";
import { OutfitRegular } from "../../theme/typography";
import FrameButton from "../../components/Onboarding/FrameButton";
import { REPORT_CREAM, REPORT_MUTED, ReportFooter, reportStyles } from "./report/ReportParts";
import { NAVIGATION_BOTTOMTAB_SCREEN, NAVIGATION_SUCCES_REPORTING_SCREEN } from "../../navigation/routes";
import { useDispatch } from "react-redux";
import { reportUserAPI } from "../../actions/authActions";
import Toast from "react-native-toast-message";

const OtherReport = ({ route }: any) => {
    const data = route?.params ?? "";
    const dispatch = useDispatch();
    const [text, setText] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    const onSubmit = useCallback(async () => {
        const body = text.trim();
        if (!data?.reportedUserId) {
            Toast.show({ type: "error", text2: "Unable to report this user. Please try again." });
            return;
        }
        if (!body) {
            Toast.show({ type: "error", text2: "Please enter details to submit your report." });
            return;
        }
        if (isSubmitting) return;

        setIsSubmitting(true);
        try {
            const res: any = await (dispatch as any)(
                reportUserAPI({
                    reportedUserId: String(data.reportedUserId),
                    subject: String(data?.subject || "Other"),
                    body,
                })
            );
            if (res?.statusCode == 200) {
                if (data?.returnToOrigin) {
                    // Opened from Home / Likes / Views: keep that screen in the stack so Done can return to it
                    NavigationService.navigate(NAVIGATION_SUCCES_REPORTING_SCREEN, { returnToOrigin: true });
                } else {
                    NavigationService.resetStack(
                        [{ name: NAVIGATION_BOTTOMTAB_SCREEN }, { name: NAVIGATION_SUCCES_REPORTING_SCREEN }],
                        1
                    );
                }
            }
        } finally {
            setIsSubmitting(false);
        }
    }, [data?.reportedUserId, data?.subject, dispatch, isSubmitting, text]);

    return (
        <AppSafeAreaView color={newColor.blackNew}>
            {/* "Report" and Cancel are the fixed header of the report flow (ReportFlow) */}
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={reportStyles.content}>
                <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={reportStyles.title}>
                    {data?.headline}
                </AppText>
                <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={reportStyles.accentText}>
                    {data?.inLine}
                </AppText>
                <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={styles.inputContainer}>
                    <TextInput
                        allowFontScaling={false}
                        placeholder="Write here..."
                        placeholderTextColor="#6E7380"
                        selectionColor="#E6B7A8"
                        multiline={true}
                        maxLength={200}
                        value={text}
                        onChangeText={setText}
                        textAlignVertical="top"
                        style={styles.input}
                    />
                </ImageBackground>
                <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.counter}>
                    {text.length}/200
                </AppText>
            </ScrollView>
            <ReportFooter>
                {/* Confidential note (same look as the requests note on the Chats screen) */}
                <View style={styles.confidential}>
                    <FastImage source={shieldIcon} resizeMode="contain" style={styles.shieldIcon} />
                    <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.confidentialText}>
                        Your report is confidential. The user will never know it was you who reported them.
                    </AppText>
                </View>
                <FrameButton label="Submit" active={!!text.trim()} disabled={isSubmitting} loading={isSubmitting} onPress={onSubmit} style={reportStyles.footerButton} />
            </ReportFooter>
        </AppSafeAreaView>
    )
};
export default OtherReport;
const styles = StyleSheet.create({
    inputContainer: {
        marginTop: metrics.hp2,
        paddingHorizontal: metrics.hp1_5,
        paddingVertical: metrics.hp1_2,
    },
    input: {
        height: metrics.hp15,
        padding: 0,
        fontSize: fontSize(15),
        fontFamily: OutfitRegular,
        color: REPORT_CREAM,
    },
    counter: {
        alignSelf: "flex-end",
        marginTop: metrics.hp0_5,
        color: REPORT_MUTED,
    },
    confidential: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: metrics.hp1_5,
        paddingVertical: metrics.hp1_2,
        borderRadius: metrics.hp2,
        backgroundColor: "#372B27",
        marginBottom: metrics.hp1_5,
    },
    shieldIcon: {
        height: metrics.hp3,
        width: metrics.hp3,
        marginRight: metrics.hp1,
    },
    confidentialText: {
        flex: 1,
        color: "#B5ADA6",
        lineHeight: 18,
    },
})
