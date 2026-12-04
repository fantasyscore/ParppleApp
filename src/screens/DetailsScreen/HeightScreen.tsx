import React, { useState, useRef, useEffect } from "react";
import { StyleSheet, View, ScrollView, ImageBackground, StatusBar } from "react-native";
import Animated, { useAnimatedStyle, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import metrics from "../../assets/Metrics";
import { applogo, bottomLayerShort, heightFemale, heightMale, welcomeBackground } from "../../helper/ImageAssets";
import {
  AppText,
  OUTFIT_MEDIUM,
  OUTFIT_SEMI_BOLD,
  PACIFICO_REGULAR,
  PLAYFAIR_BOLD,
  SIXTEEN,
  TWELVE,
  TWENTY_FOUR,
  WHITE,
} from "../../common/AppText";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_TRUN_ON_SCREEN } from "../../navigation/routes";
import { verticalScale } from "react-native-size-matters";
import { useDispatch, useSelector } from "react-redux";
import { setAddProfile, setfilterData } from "../../slices/loginServices/authSlice";
import { editProfile, turnOn } from "../../actions/authActions";
import FastImage from "react-native-fast-image";
import { HEIGHTS_CM, HEIGHTS_FT } from "../../helper/heights";
import FrameButton from "../../components/Onboarding/FrameButton";
import { Screen } from "../../theme/dimens";

const MARK_HEIGHT = verticalScale(14);
const ACCENT = "#E6B7A8";
const CREAM = "#F2EDE7";
/** Ruler lines: long every foot / 10 cm, medium every half foot / 5 cm, short otherwise */
const LONG_MARK = Screen.Width * 0.16;
const MID_MARK = Screen.Width * 0.11;
const SHORT_MARK = Screen.Width * 0.07;
/*
 * The figure is drawn in two parts so only the legs change with the height: the upper body (head to hips) keeps its
 * size and the legs are stretched / squashed vertically. Figure images are 615x1284; fractions are of the image height.
 */
const FIGURE_ASPECT = 1284 / 615;
/** Empty space above the head that is cut off */
const TOP_CROP = 0.17;
/** Where the legs start (below the hands, so they are not stretched) */
const LEGS_START = { male: 0.615, female: 0.65 };
/** Leg length across the height range: shortest at the lowest height, longest at the highest */
const MIN_LEG_SCALE = 0.7;
const MAX_LEG_SCALE = 1.3;
const MAX_FIGURE_WIDTH = Screen.Width * 0.5;

const HeightScreen = ({ route }: any) => {
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const addProfileData = useSelector((state: any) => state?.auth?.addProfileData);
  const userData = useSelector((state: any) => state?.auth?.userData);
  const filterData = useSelector((state: any) => state?.auth?.filterData);
  const filter = route?.params?.filter ?? "";
  const dataFilter = route?.params?.data ?? "";
  const onlyFt = route?.params?.onlyFt ?? false;
  const isAdvanceFilter = route?.params?.isAdvanceFilter ?? false;
  const gender = String(addProfileData?.gender ?? userData?.gender ?? "").toLowerCase();
  const figureImage = gender === "female" ? heightFemale : heightMale;

  const getInitialState = () => {
    const defaultFt = "5'0\"";
    const defaultCm = "170 cm";

    if (!dataFilter) {
      return { unit: "FT", height: defaultFt };
    }

    if (dataFilter.includes("cm")) {
      // Check if the CM value is valid
      if (HEIGHTS_CM.indexOf(dataFilter) !== -1) {
        return { unit: "CM", height: dataFilter };
      }
      return { unit: "CM", height: defaultCm }; // Fallback for invalid CM
    } else {
      // Assume FT
      if (HEIGHTS_FT.indexOf(dataFilter) !== -1) {
        return { unit: "FT", height: dataFilter };
      }
      return { unit: "FT", height: defaultFt }; // Fallback for invalid FT
    }
  };

  const initialState = getInitialState();
  const [selectFtCm, setSelectFtCm] = useState(onlyFt ? "FT" : initialState.unit);
  const [selectedHeight, setSelectedHeight] = useState(initialState.height);

  const scrollViewRef = useRef<ScrollView>(null);
  // The ruler fills the content area; its height is measured so the selected mark sits exactly at its middle
  const [rulerHeight, setRulerHeight] = useState(0);
  const centerOffset = Math.max(0, rulerHeight / 2 - MARK_HEIGHT / 2);
  const currentDataSource = (onlyFt || selectFtCm === "FT") ? HEIGHTS_FT : HEIGHTS_CM;

  // This logic is now simpler because the initial state is correct
  const INITIAL_INDEX = currentDataSource.indexOf(selectedHeight) !== -1
    ? currentDataSource.indexOf(selectedHeight)
    : (selectFtCm === "FT" ? HEIGHTS_FT.indexOf("5'0\"") : HEIGHTS_CM.indexOf("170 cm"));


  useEffect(() => {
    if (scrollViewRef.current) {
      // We need to scroll so the item at INITIAL_INDEX is at the top of the scroll view
      // The padding will then move it to the center.
      const offset = INITIAL_INDEX * MARK_HEIGHT;
      scrollViewRef.current.scrollTo({ y: offset, animated: false });
    }
  }, [selectFtCm, rulerHeight]);

  const handleScroll = (event: any) => {
    const yOffset = event.nativeEvent.contentOffset.y;
    // The index is simply the scroll offset divided by the height of each item
    const index = Math.round(yOffset / MARK_HEIGHT);

    if (index >= 0 && index < currentDataSource.length) {
      setSelectedHeight(currentDataSource[index]);
    }
  };

  // Only the legs follow the chosen height
  const heightIndex = Math.max(0, currentDataSource.indexOf(selectedHeight));
  const heightRatio = currentDataSource.length > 1 ? heightIndex / (currentDataSource.length - 1) : 0;
  const legScale = MIN_LEG_SCALE + (MAX_LEG_SCALE - MIN_LEG_SCALE) * heightRatio;

  // Figure size: as wide as allowed while the tallest version (longest legs) still fits the space
  const [figureAreaHeight, setFigureAreaHeight] = useState(0);
  const legsStart = gender === "female" ? LEGS_START.female : LEGS_START.male;
  const upperFraction = legsStart - TOP_CROP;
  const legsFraction = 1 - legsStart;
  const widthForArea = figureAreaHeight / (FIGURE_ASPECT * (upperFraction + legsFraction * MAX_LEG_SCALE));
  const figureWidth = Math.min(MAX_FIGURE_WIDTH, widthForArea);
  const imageHeight = figureWidth * FIGURE_ASPECT;
  const upperHeight = imageHeight * upperFraction;
  const legsHeight = imageHeight * legsFraction;

  // The legs window gets taller/shorter; the image inside is stretched by the same factor and moved up so that
  // exactly the legs fill the window
  const legsWindowStyle = useAnimatedStyle(() => ({
    height: withTiming(legsHeight * legScale, { duration: 120 }),
  }));
  const legsImageStyle = useAnimatedStyle(() => ({
    height: withTiming(imageHeight * legScale, { duration: 120 }),
    top: withTiming(-imageHeight * legsStart * legScale, { duration: 120 }),
  }));

  const renderRulerMark = (item: any, index: any) => {
    let markWidth = SHORT_MARK;
    if (selectFtCm === "FT") {
      const inches = index % 12;
      if (inches === 0) markWidth = LONG_MARK;
      else if (inches === 6) markWidth = MID_MARK;
    } else {
      const cm = parseInt(item, 10);
      if (cm % 10 === 0) markWidth = LONG_MARK;
      else if (cm % 5 === 0) markWidth = MID_MARK;
    }
    return (
      <View key={index} style={styles.rulerMarkContainer}>
        <View style={[styles.rulerMark, { width: markWidth }]} />
      </View>
    );
  };

  const onSubmit = () => {
    if (filter) {
      if (isAdvanceFilter) {
        const dataToSave = {
          ...filterData,
          prefferredHeights: selectedHeight,
        };
        dispatch(setfilterData(dataToSave));
        NavigationService.goBack();
      } else {
        const data = {
          height: selectedHeight,
          fieldVisibility: { ...addProfileData?.fieldVisibility }
        };
        dispatch(editProfile(data))
      }
    } else {
      const data = {
        ...addProfileData,
        height: selectedHeight,
        fieldVisibility: { ...addProfileData?.fieldVisibility }
      };
      dispatch(setAddProfile(data))
      dispatch(turnOn({}))
      NavigationService.navigate(NAVIGATION_TRUN_ON_SCREEN)
      // NavigationService.navigate(NAVIGATION_EDUCATION_SCREEN)
    }
  }

  return (
    <ImageBackground source={welcomeBackground} resizeMode="cover" style={styles.screen}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      <View style={[styles.content, { paddingTop: insets.top + metrics.hp4 }]}>
        {/* Ruler down the right side; the middle line is the chosen height */}
        <View style={styles.rulerContainer} onLayout={(e) => setRulerHeight(e.nativeEvent.layout.height)}>
          {rulerHeight > 0 ? (
            <ScrollView
              ref={scrollViewRef}
              contentOffset={{ x: 0, y: INITIAL_INDEX * MARK_HEIGHT }}
              showsVerticalScrollIndicator={false}
              snapToInterval={MARK_HEIGHT}
              decelerationRate="fast"
              onScroll={handleScroll}
              scrollEventThrottle={16}
              contentContainerStyle={{ paddingTop: centerOffset, paddingBottom: centerOffset }}
            >
              {currentDataSource.map(renderRulerMark)}
            </ScrollView>
          ) : null}
          <View pointerEvents="none" style={[styles.indicator, { top: centerOffset }]}>
            <AppText type={TWELVE} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.indicatorText}>
              {selectedHeight}
            </AppText>
            <View style={styles.indicatorLine} />
          </View>
        </View>

        <FastImage source={applogo} resizeMode="contain" style={styles.logo} />
        <AppText type={SIXTEEN} weight={PACIFICO_REGULAR} color={WHITE} style={styles.tagline}>
          Where Secrets Spark Love
        </AppText>

        <View style={styles.figureArea} onLayout={(e) => setFigureAreaHeight(e.nativeEvent.layout.height)}>
          {figureWidth > 0 ? (
            <>
              {/* Head to hips: fixed size */}
              <View style={[styles.figurePart, { width: figureWidth, height: upperHeight }]}>
                <FastImage
                  source={figureImage}
                  resizeMode="stretch"
                  style={[styles.figurePartImage, { height: imageHeight, top: -imageHeight * TOP_CROP }]}
                />
              </View>
              {/* Legs: stretched with the height */}
              <Animated.View style={[styles.figurePart, { width: figureWidth }, legsWindowStyle]}>
                <Animated.View style={[styles.figurePartImage, legsImageStyle]}>
                  <FastImage source={figureImage} resizeMode="stretch" style={styles.fill} />
                </Animated.View>
              </Animated.View>
            </>
          ) : null}
        </View>

        <AppText type={TWENTY_FOUR} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
          How tall are you?
        </AppText>
        <AppText type={TWENTY_FOUR} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.value}>
          {selectedHeight}
        </AppText>
      </View>

      <ImageBackground source={bottomLayerShort} resizeMode="stretch" style={[styles.panel, { paddingBottom: insets.bottom + metrics.hp2 }]}>
        <FrameButton label="Next" onPress={onSubmit} active />
      </ImageBackground>
    </ImageBackground>
  );
};

export default HeightScreen;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#212123",
  },
  content: {
    flex: 1,
  },
  logo: {
    height: metrics.hp7,
    width: metrics.hp23,
    alignSelf: "center",
  },
  tagline: {
    color: ACCENT,
    textAlign: "center",
    marginTop: metrics.hp0_5,
  },
  // The figure stands in the centre of the screen and grows from its feet
  figureArea: {
    flex: 1,
    justifyContent: "flex-end",
    alignItems: "center",
  },
  figurePart: {
    overflow: "hidden",
  },
  figurePartImage: {
    position: "absolute",
    left: 0,
    right: 0,
  },
  fill: {
    width: "100%",
    height: "100%",
  },
  title: {
    color: CREAM,
    textAlign: "center",
    marginTop: metrics.hp1,
  },
  value: {
    color: ACCENT,
    textAlign: "center",
    marginBottom: metrics.hp2,
  },
  rulerContainer: {
    position: "absolute",
    right: 0,
    top: metrics.hp12,
    bottom: 0,
    width: Screen.Width * 0.42,
    zIndex: 1,
  },
  rulerMarkContainer: {
    height: MARK_HEIGHT,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  rulerMark: {
    height: 1,
    backgroundColor: "rgba(242,237,231,0.75)",
  },
  indicator: {
    position: "absolute",
    right: 0,
    left: 0,
    height: MARK_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  indicatorText: {
    color: CREAM,
    marginRight: metrics.hp1,
  },
  indicatorLine: {
    width: Screen.Width * 0.2,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: ACCENT,
  },
  panel: {
    paddingTop: metrics.hp6,
  },
});
