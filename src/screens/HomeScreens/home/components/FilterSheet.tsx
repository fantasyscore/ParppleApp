import React from "react";
import { ImageBackground, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import RBSheet from "react-native-raw-bottom-sheet";
import MultiSlider from "@ptomasroos/react-native-multi-slider";
import FastImage from "react-native-fast-image";
import metrics from "../../../../assets/Metrics";
import { AppText, EIGHTEEN, FIFTEEN, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, PLAYFAIR_BOLD, TWENTY_TWO, WHITE } from "../../../../common/AppText";
import { sheetBg, toggleOffNew, toggleOnNew } from "../../../../helper/ImageAssets";
import FrameButton from "../../../../components/Onboarding/FrameButton";
import { Screen } from "../../../../theme/dimens";
import { SearchFilters } from "../hooks/useSearchFilters";
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const CREAM = "#F2EDE7";
const MUTED = "#A9A6A8";
const GOLD = "#E3B45F";
const SIDE_PADDING = metrics.hp3;
const SLIDER_LENGTH = Screen.Width - SIDE_PADDING * 2 - metrics.hp2;
const MARKER = metrics.hp3;

// Gold between the handles, a dark track elsewhere, dark round handles with a cream ring
const SLIDER_STYLE = {
  selectedStyle: { backgroundColor: GOLD },
  unselectedStyle: { backgroundColor: "#2B2A2F" },
  trackStyle: { height: 6, borderRadius: 3 },
  markerStyle: {
    backgroundColor: "#141416",
    height: MARKER,
    width: MARKER,
    borderRadius: MARKER / 2,
    borderWidth: 1.5,
    borderColor: CREAM,
    marginTop: 6,
  },
  pressedMarkerStyle: { height: MARKER, width: MARKER, borderRadius: MARKER / 2 },
};

const ToggleRow = ({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) => (
  <View style={styles.row}>
    <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.mutedText}>
      {label}
    </AppText>
    <TouchableOpacity activeOpacity={0.8} onPress={onPress} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
      <FastImage source={on ? toggleOnNew : toggleOffNew} resizeMode="contain" style={styles.toggle} />
    </TouchableOpacity>
  </View>
);

const Divider = () => <View style={styles.divider} />;

/** "Search Priority" bottom sheet: age range, global radius on/off with the distance slider, photos only. */
const FilterSheet = ({ filters }: { filters: SearchFilters }) => {
  const insets = useSafeAreaInsets();
  const {
    sheetRef,
    ageRange,
    setAgeRange,
    locationRadiusEnabled,
    toggleLocationRadius,
    radius,
    setRadius,
    photosOnly,
    togglePhotosOnly,
    isApplying,
    reset,
    apply,
  } = filters;

  return (
    <RBSheet
      ref={sheetRef}
      draggable={true}
      // Taller by the system navigation bar, which the buttons stay above; drawn under it on every Android version
      height={metrics.hp60 + insets.bottom}
      customModalProps={{ statusBarTranslucent: true, navigationBarTranslucent: true }}
      customStyles={{
        wrapper: { backgroundColor: "rgba(12, 12, 14, 0.6)" },
        draggableIcon: { backgroundColor: CREAM, width: metrics.hp6 },
        // The sheet's colour and hand-drawn top edge come from the background image
        container: { backgroundColor: "transparent" },
      }}
    >
      {/* Behind everything, including the sheet's own drag handle */}
      <ImageBackground source={sheetBg} resizeMode="stretch" style={styles.background} />
      <AppText type={TWENTY_TWO} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
        Search Priority
      </AppText>
      <View style={styles.titleDivider} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.labelRow}>
          <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.mutedText}>
            Age range
          </AppText>
          <AppText type={EIGHTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={[styles.creamText, styles.ageValue]}>
            {ageRange[0]} - {ageRange[1]}
          </AppText>
        </View>
        <View style={styles.slider}>
          <MultiSlider
            values={[ageRange[0], ageRange[1]]}
            sliderLength={SLIDER_LENGTH}
            onValuesChange={(values) => setAgeRange(values)}
            min={18}
            max={80}
            step={1}
            {...SLIDER_STYLE}
          />
        </View>

        <Divider />

        <ToggleRow label="Global radius" on={locationRadiusEnabled} onPress={toggleLocationRadius} />
        {!locationRadiusEnabled ? (
          <>
            <View style={styles.radiusLabels}>
              <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.creamText}>
                {radius[0]} Km
              </AppText>
              <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.creamText}>
                200 Km
              </AppText>
            </View>
            <View style={styles.slider}>
              <MultiSlider
                values={[radius[0]]}
                sliderLength={SLIDER_LENGTH}
                onValuesChange={(values) => setRadius(values)}
                min={0}
                max={200}
                step={1}
                {...SLIDER_STYLE}
              />
            </View>
          </>
        ) : null}

        <Divider />

        <ToggleRow label="Photos only" on={photosOnly} onPress={togglePhotosOnly} />

        <Divider />
      </ScrollView>

      <View style={[styles.actions, { paddingBottom: metrics.hp3 + insets.bottom }]}>
        <FrameButton pill label="Reset" onPress={reset} style={styles.actionButton} />
        <FrameButton pill label="Search" active onPress={apply} loading={isApplying} style={styles.actionButton} />
      </View>
    </RBSheet>
  );
};

export default FilterSheet;

const styles = StyleSheet.create({
  background: {
    ...StyleSheet.absoluteFillObject,
    zIndex: -1,
  },
  creamText: {
    color: CREAM,
  },
  mutedText: {
    color: MUTED,
  },
  title: {
    color: CREAM,
    textAlign: "center",
    marginTop: metrics.hp1,
  },
  titleDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.12)",
    marginTop: metrics.hp2,
  },
  content: {
    paddingHorizontal: SIDE_PADDING,
    paddingTop: metrics.hp2_5,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  ageValue: {
    marginLeft: metrics.hp1,
  },
  slider: {
    alignItems: "center",
    marginTop: metrics.hp0_5,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.12)",
    marginVertical: metrics.hp1_5,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  toggle: {
    height: metrics.hp3_5,
    width: metrics.hp3_5 * (156 / 84),
  },
  radiusLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: metrics.hp2,
  },
  actions: {
    flexDirection: "row",
    paddingHorizontal: SIDE_PADDING - metrics.hp0_5,
    paddingTop: metrics.hp1,
    paddingBottom: metrics.hp3,
  },
  actionButton: {
    flex: 1,
    marginHorizontal: metrics.hp0_5,
  },
});
