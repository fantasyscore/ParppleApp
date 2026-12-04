import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { createNativeStackNavigator, NativeStackNavigationOptions } from "@react-navigation/native-stack";
import FastImage from "react-native-fast-image";
import * as routes from "./routes";
import NavigationService from "./NavigationService";
import metrics from "../assets/Metrics";
import { ImageBackground } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { newColor } from "../theme/colors";
import { AppSafeAreaView } from "../common/AppSafeAreaView";
import { AppText, EIGHTEEN, FIFTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, TWELVE, WHITE } from "../common/AppText";
import { TouchableOpacityView } from "../common/TouchableOpacityView";
import StatusBarBackdrop from "../common/StatusBarBackdrop";
import { homeHeaderBg, reportProfileIcon } from "../helper/ImageAssets";
import { TOP_BAR_CONTENT_SHIFT, TOP_BAR_HEIGHT, TOP_BAR_PADDING_BOTTOM } from "../screens/HomeScreens/home/components/HomeFilterTabs";

const CREAM = "#F2EDE7";
const MUTED = "#A9A6A8";
const ACCENT = "#E6B7A8";
import ReportScreen from "../screens/ProfileScreens/ReportScreen";
import ReportCommonScreen from "../screens/ProfileScreens/ReportCommonScreen";
import OtherReport from "../screens/ProfileScreens/OtherReport";

const ReportStack = createNativeStackNavigator();
const TOTAL_STEPS = 2;

/** Step shown in the header for each screen of the flow */
const STEP_OF: Record<string, number> = {
  [routes.NAVIGATION_REPORT_SCREEN]: 1,
  [routes.NAVIGATION_REPORT_COMMON_SCREEN]: 2,
  [routes.NAVIGATION_OHTER_REPORT_SCREEN]: 2,
};

const stepScreenOptions: NativeStackNavigationOptions = {
  headerShown: false,
  animation: "slide_from_right",
  contentStyle: { backgroundColor: newColor.blackNew },
};

/** Opens the report flow on its first step (pick a reason) for the given user */
export const openReport = (params: { reportedUserId?: string; returnToOrigin?: boolean }) =>
  NavigationService.navigate(routes.NAVIGATION_REPORT_FLOW, { screen: routes.NAVIGATION_REPORT_SCREEN, params });

/** One segment of the step bar; fills smoothly when its step is reached */
const StepSegment = ({ filled }: { filled: boolean }) => {
  const fill = useRef(new Animated.Value(filled ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(fill, { toValue: filled ? 1 : 0, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [fill, filled]);
  return (
    <View style={styles.segment}>
      <Animated.View style={[styles.segmentFill, { width: fill.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]} />
    </View>
  );
};

/**
 * The report steps in their own stack under one fixed header ("Report" + Cancel, the same header the report screens
 * had, and a step bar), so only the content slides between steps. Cancel leaves the whole flow.
 */
const ReportFlow = ({ navigation }: any) => {
  const [current, setCurrent] = useState(routes.NAVIGATION_REPORT_SCREEN);
  const step = STEP_OF[current] ?? 1;
  const insets = useSafeAreaInsets();

  // Keeps the header in step with whichever screen is in front (also after going back)
  const screenListeners = useMemo(() => ({ route }: any) => ({ focus: () => setCurrent(route.name) }), []);

  return (
    <AppSafeAreaView color={newColor.blackNew}>
      {/* Same wavy bar (and height) as the other headers: flag + "Report", Cancel on the right */}
      <ImageBackground
        source={homeHeaderBg}
        resizeMode="stretch"
        style={[styles.header, { height: insets.top + TOP_BAR_HEIGHT, paddingTop: insets.top + metrics.hp1 + TOP_BAR_CONTENT_SHIFT }]}
      >
        <StatusBarBackdrop />
        <View style={styles.headerTitle}>
          <FastImage source={reportProfileIcon} tintColor={CREAM} resizeMode="contain" style={styles.flag} />
          <AppText type={EIGHTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.titleText}>
            Report
          </AppText>
        </View>
        <TouchableOpacityView onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <AppText type={FIFTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.cancelText}>
            Cancel
          </AppText>
        </TouchableOpacityView>
      </ImageBackground>
      <View style={styles.steps}>
        {Array.from({ length: TOTAL_STEPS }, (_, index) => (
          <StepSegment key={index} filled={index < step} />
        ))}
        <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.stepText}>
          Step {step} of {TOTAL_STEPS}
        </AppText>
      </View>

      {/* Clips the sliding steps so they pass under the header, not over it */}
      <View style={styles.body}>
        <ReportStack.Navigator id={undefined} screenOptions={stepScreenOptions} screenListeners={screenListeners}>
          <ReportStack.Screen name={routes.NAVIGATION_REPORT_SCREEN} component={ReportScreen} />
          <ReportStack.Screen name={routes.NAVIGATION_REPORT_COMMON_SCREEN} component={ReportCommonScreen} />
          <ReportStack.Screen name={routes.NAVIGATION_OHTER_REPORT_SCREEN} component={OtherReport} />
        </ReportStack.Navigator>
      </View>
    </AppSafeAreaView>
  );
};

export default ReportFlow;

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: metrics.hp2,
    // The content sits a little lower, closer to the wavy edge (same as Home and Chats)
    paddingBottom: TOP_BAR_PADDING_BOTTOM - TOP_BAR_CONTENT_SHIFT,
  },
  headerTitle: {
    flexDirection: "row",
    alignItems: "center",
  },
  flag: {
    height: metrics.hp2_5,
    width: metrics.hp2_5,
  },
  titleText: {
    color: CREAM,
    marginLeft: metrics.hp1,
  },
  cancelText: {
    color: ACCENT,
  },
  steps: {
    flexDirection: "row",
    alignItems: "center",
    gap: metrics.hp0_8,
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp1_5,
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#35343A",
    overflow: "hidden",
  },
  segmentFill: {
    height: "100%",
    borderRadius: 2,
    backgroundColor: "#E6B7A8",
  },
  stepText: {
    marginLeft: metrics.hp0_5,
    color: MUTED,
  },
  body: {
    flex: 1,
    overflow: "hidden",
  },
});
