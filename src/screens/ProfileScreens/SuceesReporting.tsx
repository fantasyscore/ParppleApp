import React from "react";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { StyleSheet, View } from "react-native";
import FastImage from "react-native-fast-image";
import { rightSuccesIcon } from "../../helper/ImageAssets";
import metrics from "../../assets/Metrics";
import { AppText, FIFTEEN, OUTFIT_REGULAR, PLAYFAIR_BOLD, TWENTY_TWO, WHITE } from "../../common/AppText";
import FrameButton from "../../components/Onboarding/FrameButton";
import { ReportFooter, reportStyles } from "./report/ReportParts";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_BOTTOMTAB_SCREEN, NAVIGATION_CHATS_SCREEN } from "../../navigation/routes";
import { newColor } from "../../theme/colors";

const DEFAULT_TITLE = "Thank you for reporting.";
const DEFAULT_MESSAGE =
    "Our Trust & Safety team will review your report\nas soon as possible and take action if the user\nhas violated our guidelines.";

/**
 * Confirmation after a report. Also used by Settings → Help & Feedback, which passes its own `title`/`message` and
 * `backOnDone` so Done returns to Settings.
 */
const SuceesReporting = ({ route }: any) => {
    const returnToOrigin = !!route?.params?.returnToOrigin;
    const backOnDone = !!route?.params?.backOnDone;
    const title = route?.params?.title ?? DEFAULT_TITLE;
    const message = route?.params?.message ?? DEFAULT_MESSAGE;
    return (
        <AppSafeAreaView color={newColor.blackNew}>
            <View style={{ flex: 1 }}>
                <FastImage source={rightSuccesIcon} resizeMode="cover" style={styles.icons} />
                <AppText type={TWENTY_TWO} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
                    {title}
                </AppText>
                <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.message}>
                    {message}
                </AppText>
            </View>
            <ReportFooter>
                <FrameButton
                    label="Done"
                    active
                    style={reportStyles.footerButton}
                    onPress={() => {
                        if (backOnDone) {
                            NavigationService.goBack();
                            return;
                        }
                        if (returnToOrigin) {
                            // Back to the Home / Likes / Views screen the report was started from
                            NavigationService.popTo(NAVIGATION_BOTTOMTAB_SCREEN);
                            return;
                        }
                        // If we arrived via resetStack([Chat, Success]) this will go back to Chat.
                        // Otherwise, fall back to resetting to Chat.
                        NavigationService.goBack();
                        NavigationService.reset(NAVIGATION_CHATS_SCREEN);
                    }}
                />
            </ReportFooter>
        </AppSafeAreaView>
    )
};
export default SuceesReporting;
const styles = StyleSheet.create({
    icons: {
        height: metrics.hp35,
        width: metrics.hp35,
        alignSelf: "center",
        marginTop: metrics.hp20,
    },
    title: {
        color: "#F2EDE7",
        textAlign: "center",
        paddingHorizontal: metrics.hp2,
    },
    message: {
        color: "#A9A6A8",
        textAlign: "center",
        lineHeight: 22,
        marginTop: metrics.hp1,
        paddingHorizontal: metrics.hp2,
    },
})
