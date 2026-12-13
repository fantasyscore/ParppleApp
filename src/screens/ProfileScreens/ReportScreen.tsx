import React, { useState } from "react";
import metrics from "../../assets/Metrics";
import { newColor } from "../../theme/colors";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { ImageBackground, ScrollView, View } from "react-native";
import { AppText, OUTFIT_REGULAR, PLAYFAIR_BOLD, THIRTEEN, TWENTY, WHITE } from "../../common/AppText";
import FrameButton from "../../components/Onboarding/FrameButton";
import { chatUnreadBg } from "../../helper/ImageAssets";
import { ReportOption, ReportFooter, reportStyles } from "./report/ReportParts";
import NavigationService from "../../navigation/NavigationService";
import { ChildSafetyReport, fakeProfileReport, HarassmentReport, InappropriatePhotosReport, reportData, ScamsFraudReport, SexualReport } from "../../common/UiltData";
import { NAVIGATION_OHTER_REPORT_SCREEN, NAVIGATION_REPORT_COMMON_SCREEN } from "../../navigation/routes";
import Toast from "react-native-toast-message";

const ReportScreen = ({ route }: any) => {
    const [selectReport, setSelectReport] = useState("");
    const reportedUserId =
        route?.params?.reportedUserId ||
        route?.params?.otherUserId ||
        route?.params?.userId ||
        "";
    const returnToOrigin = !!route?.params?.returnToOrigin;
    const onSubmit = () => {
        if (!reportedUserId) {
            Toast.show({ type: "error", text2: "Unable to report this user. Please try again." });
            return;
        }

        if (selectReport == "Fake Profile / Impersonation") NavigationService.navigate(NAVIGATION_REPORT_COMMON_SCREEN, { reportedUserId, returnToOrigin, subject: selectReport, headline: "Fake Profile / Impersonation", inLine: "Please tell us what seems suspicious about this profile:", data: fakeProfileReport })
        if (selectReport == "Inappropriate Photos or Content") NavigationService.navigate(NAVIGATION_REPORT_COMMON_SCREEN, { reportedUserId, returnToOrigin, subject: selectReport, headline: "Inappropriate Photos or Content", inLine: "What type of content do you want to report?", data: InappropriatePhotosReport })
        if (selectReport == "Harassment or Abusive Behavior") NavigationService.navigate(NAVIGATION_REPORT_COMMON_SCREEN, { reportedUserId, returnToOrigin, subject: selectReport, headline: "Harassment or Abusive Behavior", inLine: "What happened in your interaction?", data: HarassmentReport })
        if (selectReport == "Sexual Misconduct or Solicitation") NavigationService.navigate(NAVIGATION_REPORT_COMMON_SCREEN, { reportedUserId, returnToOrigin, subject: selectReport, headline: "Sexual Misconduct or Solicitation", inLine: "What describes the issue best?", data: SexualReport })
        if (selectReport == "Scams, Fraud, or Money Requests") NavigationService.navigate(NAVIGATION_REPORT_COMMON_SCREEN, { reportedUserId, returnToOrigin, subject: selectReport, headline: "Scams, Fraud, or Money Requests", inLine: "What type of suspicious activity are you reporting?", data: ScamsFraudReport })
        if (selectReport == "Child Safety Standards") NavigationService.navigate(NAVIGATION_REPORT_COMMON_SCREEN, { reportedUserId, returnToOrigin, subject: selectReport, headline: "Child Safety Standards", inLine: "What child safety concern do you want to report?", data: ChildSafetyReport })
        if (selectReport == "Other") NavigationService.navigate(NAVIGATION_OHTER_REPORT_SCREEN, { reportedUserId, returnToOrigin, subject: "Other", headline: "Other", inLine: "Please tell us more about the issue in your own words." })

    }
    return (
        <AppSafeAreaView color={newColor.blackNew}>
            {/* "Report" and Cancel are the fixed header of the report flow (ReportFlow) */}
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={reportStyles.content}>
                <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={reportStyles.title}>
                    What would you like to report to us?
                </AppText>
                <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={reportStyles.accentText}>
                    Your safety and comfort are our top priority. If you come across someone whose behavior makes you feel uncomfortable, unsafe, or who seems to be violating our community guidelines, please don’t hesitate to report them.
                </AppText>
                <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={[reportStyles.mutedText, { marginTop: metrics.hp1_5 }]}>
                    Please select the reason that best describes your concern:
                </AppText>
                <View style={reportStyles.options}>
                    {reportData?.map((item, index) => (
                        <ReportOption key={index} title={item.title} selected={selectReport == item.title} onPress={() => setSelectReport(item.title)} />
                    ))}
                </View>
                <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={reportStyles.note}>
                    <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={reportStyles.mutedText}>
                        When you report a user, our Trust & Safety team reviews the case carefully and takes appropriate action. Reports are always kept confidential, and the person you report will never know it was you who submitted it. By reporting, you’re helping us keep this community safe, respectful, and enjoyable for everyone.
                    </AppText>
                </ImageBackground>
            </ScrollView>
            <ReportFooter>
                <FrameButton label="Next" active={!!selectReport} disabled={!selectReport} onPress={onSubmit} style={reportStyles.footerButton} />
            </ReportFooter>
        </AppSafeAreaView>
    )
};
export default ReportScreen;
