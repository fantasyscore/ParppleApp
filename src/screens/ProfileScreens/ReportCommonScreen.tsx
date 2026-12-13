import React, { useCallback, useState } from "react";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { ScrollView, View } from "react-native";
import { AppText, OUTFIT_REGULAR, PLAYFAIR_BOLD, THIRTEEN, TWENTY, WHITE } from "../../common/AppText";
import NavigationService from "../../navigation/NavigationService";
import { newColor } from "../../theme/colors";
import FrameButton from "../../components/Onboarding/FrameButton";
import { ReportOption, ReportFooter, reportStyles } from "./report/ReportParts";
import { NAVIGATION_BOTTOMTAB_SCREEN, NAVIGATION_OHTER_REPORT_SCREEN, NAVIGATION_SUCCES_REPORTING_SCREEN } from "../../navigation/routes";
import { useDispatch } from "react-redux";
import { reportUserAPI } from "../../actions/authActions";

const ReportCommonScreen = ({ route }: any) => {
    const data = route?.params ?? "";
    const [selectReport, setSelectReport] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const dispatch = useDispatch();

    const onSubmit = useCallback(async () => {
        if (isSubmitting) return;
        if (!data?.reportedUserId || !selectReport) return;

        // If "Other" is selected, navigate to OtherReport screen (same flow as ReportScreen → Other)
        if (selectReport === "Other") {
            NavigationService.navigate(NAVIGATION_OHTER_REPORT_SCREEN, {
                reportedUserId: data.reportedUserId,
                returnToOrigin: data?.returnToOrigin,
                subject: "Other",
                headline: "Other",
                inLine: "Please tell us more about the issue in your own words.",
            });
            return;
        }

        // Otherwise, submit the report directly with the selected option as body
        if (!data?.subject) return;

        setIsSubmitting(true);
        try {
            const res: any = await (dispatch as any)(
                reportUserAPI({
                    reportedUserId: String(data.reportedUserId),
                    subject: String(data.subject),
                    body: String(selectReport),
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
    }, [data?.reportedUserId, data?.subject, dispatch, isSubmitting, selectReport]);

    return (
        <AppSafeAreaView color={newColor.blackNew}>
            {/* "Report" and Cancel are the fixed header of the report flow (ReportFlow) */}
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={reportStyles.content}>
                <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={reportStyles.title}>
                    {data?.headline}
                </AppText>
                <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={reportStyles.accentText}>
                    {data?.inLine}
                </AppText>
                <View style={reportStyles.options}>
                    {data?.data?.map((item: any, index: any) => (
                        <ReportOption key={index} title={item.title} selected={selectReport == item.title} onPress={() => setSelectReport(item.title)} />
                    ))}
                </View>
            </ScrollView>
            <ReportFooter>
                <FrameButton
                    label="Submit"
                    active={!!selectReport}
                    disabled={!selectReport || isSubmitting}
                    loading={isSubmitting}
                    onPress={onSubmit}
                    style={reportStyles.footerButton}
                />
            </ReportFooter>
        </AppSafeAreaView>
    )
};
export default ReportCommonScreen;
