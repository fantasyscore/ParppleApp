import React, { useState } from "react";
import { ImageBackground, StatusBar, StyleSheet, TouchableOpacity, View } from "react-native";
import FastImage from "react-native-fast-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";
import metrics from "../../assets/Metrics";
import { applogo, bottomLayerShort, genderFemale, genderFemaleSelected, genderMale, genderMaleSelected, welcomeBackground } from "../../helper/ImageAssets";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_DOB_SCREEN } from "../../navigation/routes";
import { setAddProfile } from "../../slices/loginServices/authSlice";
import { Screen } from "../../theme/dimens";
import { editProfile } from "../../actions/authActions";
import FrameButton from "../../components/Onboarding/FrameButton";
import { AppText, OUTFIT_REGULAR, PACIFICO_REGULAR, PLAYFAIR_BOLD, SIXTEEN, THIRTEEN, TWENTY, TWENTY_FOUR, WHITE } from "../../common/AppText";

const ACCENT = "#E6B7A8";
const MUTED = "#8A8789";
const CREAM = "#F2EDE7";

/** Figure images are 585x948 */
const FIGURE_WIDTH = Screen.Width * 0.45;
const FIGURE_HEIGHT = FIGURE_WIDTH * (948 / 585);

type Gender = "Male" | "Female";

/** Each figure, plus the same figure standing in the spotlight (shown when selected) */
const FIGURES: Record<Gender, { image: any; selectedImage: any }> = {
  Male: { image: genderMale, selectedImage: genderMaleSelected },
  Female: { image: genderFemale, selectedImage: genderFemaleSelected },
};

/** One choice. Selected: the spotlight version of the figure, and the label turns peach. */
const GenderOption = ({ gender, selected, onPress }: { gender: Gender; selected: boolean; onPress: () => void }) => {
  const figure = FIGURES[gender];
  return (
    <TouchableOpacity activeOpacity={1} onPress={onPress} style={styles.option}>
      <FastImage source={selected ? figure.selectedImage : figure.image} resizeMode="contain" style={styles.figureBox} />
      <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} style={[styles.optionLabel, { color: selected ? ACCENT : MUTED }]}>
        {gender}
      </AppText>
    </TouchableOpacity>
  );
};

const GanderScreen = ({ route }: any) => {
    const dispatch = useDispatch();
    const insets = useSafeAreaInsets();
    const filter = route?.params?.filter ?? "";
    const fieldVisibility = route?.params?.fieldVisibility ?? "";
    const addProfileData = useSelector((state: any) => state?.auth?.addProfileData);
    const [selectPronoun, setSelectPronoun] = useState('');
    const [showProfile] = useState(fieldVisibility ? fieldVisibility?.gender : true);

    const onSubmit = () => {
        if (!selectPronoun) return
        if (filter) {
            const dataToSave = {
                gender: selectPronoun,
                fieldVisibility: { gender: showProfile }
            };
            dispatch(editProfile(dataToSave))
        } else {
            const data = {
                ...addProfileData,
                gender: selectPronoun === "Male" ? "male" : "female",
                fieldVisibility: { gender: showProfile }
            };
            dispatch(setAddProfile(data))
            NavigationService.navigate(NAVIGATION_DOB_SCREEN)
        }
    }

    return (
        <ImageBackground source={welcomeBackground} resizeMode="cover" style={styles.screen}>
            <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
            <View style={[styles.content, { paddingTop: insets.top + metrics.hp4 }]}>
                <FastImage source={applogo} resizeMode="contain" style={styles.logo} />
                <AppText type={SIXTEEN} weight={PACIFICO_REGULAR} color={WHITE} style={styles.tagline}>
                    Where Secrets Spark Love
                </AppText>

                <View style={styles.options}>
                    <GenderOption gender="Male" selected={selectPronoun === "Male"} onPress={() => setSelectPronoun("Male")} />
                    <GenderOption gender="Female" selected={selectPronoun === "Female"} onPress={() => setSelectPronoun("Female")} />
                </View>

                <AppText type={TWENTY_FOUR} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
                    Tell us about your gender?
                </AppText>
                <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.subtitle}>
                    Select your gender correctly.{'\n'}You won’t be able to change it later
                </AppText>
            </View>

            <ImageBackground source={bottomLayerShort} resizeMode="stretch" style={[styles.panel, { paddingBottom: insets.bottom + metrics.hp1 }]}>
                <FrameButton label="Next" onPress={onSubmit} active={!!selectPronoun} />
            </ImageBackground>
        </ImageBackground>
    )
};
export default GanderScreen;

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
    // The figures sit low, just above the title, like the design
    options: {
        flex: 1,
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-evenly",
        paddingHorizontal: metrics.hp1,
    },
    option: {
        alignItems: "center",
    },
    figureBox: {
        width: FIGURE_WIDTH,
        height: FIGURE_HEIGHT,
    },
    optionLabel: {
        marginTop: metrics.hp1,
    },
    title: {
        color: CREAM,
        textAlign: "center",
        marginTop: metrics.hp3,
        paddingHorizontal: metrics.hp2,
    },
    subtitle: {
        color: "#BDBABC",
        textAlign: "center",
        marginTop: metrics.hp1,
        lineHeight: 20,
        marginBottom: metrics.hp4,
    },
    // The dark panel with the rough top edge, holding the button
    panel: {
        paddingTop: metrics.hp5,
    },
});
