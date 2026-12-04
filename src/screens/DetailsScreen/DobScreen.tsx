import React, { useEffect, useRef, useState } from "react";
import {
    BackHandler,
    StatusBar,
    StyleSheet,
    View,
    ImageBackground,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import FrameButton from "../../components/Onboarding/FrameButton";
import metrics from "../../assets/Metrics";
import {
    AppText,
    EIGHTEEN,
    FORTEEN,
    OUTFIT_REGULAR,
    OUTFIT_SEMI_BOLD,
    PACIFICO_REGULAR,
    PLAYFAIR_BOLD,
    SIXTEEN,
    THIRTEEN,
    THIRTY,
    TWELVE,
    TWENTY_FOUR,
    WHITE,
} from "../../common/AppText";
import FastImage from "react-native-fast-image";
import { TouchableOpacityView } from "../../common/TouchableOpacityView";
import { Screen } from "../../theme/dimens";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_AGE_RESTRICTED_SCREEN, NAVIGATION_HEIGHT_SCREEN } from "../../navigation/routes";
import { checkAgeWithPlay } from "../../services/ageSignals";
import { useDispatch, useSelector } from "react-redux";
import { setAddProfile } from "../../slices/loginServices/authSlice";
import { applogo, digitBoxFrame, dobConfirmCard, dobCouple, welcomeBackground } from "../../helper/ImageAssets";
import DOBPicker from "../../components/DOBPicker";

const ACCENT = "#E6B7A8";
const CREAM = "#F2EDE7";
/** The confirm card image is 1056x1326; the wave under the couple ends about 32% down */
const CARD_WIDTH = Screen.Width / 1.12;
const CARD_HEIGHT = CARD_WIDTH * (1326 / 1056);

const DobScreen = ({ route }: any) => {
    const dispatch = useDispatch();
    const insets = useSafeAreaInsets();
    const addProfileData = useSelector((state: any) => state?.auth?.addProfileData);
    const todaynew = new Date();
    const [date, setDate] = useState<Date | null>(null);
    const [showPicker, setShowPicker] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    // Confirm can be tapped twice before the screen changes: only the first one counts
    const submittedRef = useRef(false);

    // Android back closes the confirm card instead of leaving the screen
    useEffect(() => {
        if (!modalVisible) return;
        const sub = BackHandler.addEventListener("hardwareBackPress", () => {
            setModalVisible(false);
            return true;
        });
        return () => sub.remove();
    }, [modalVisible]);

    // Play Age Signals (Android): Google Play's age range for the account, before the date of birth. Under 18, or age
    // verification required in the user's region, stops the sign-up; otherwise the date of birth below decides as before.
    // Skipped when coming back from the age screen after "Check again" passed.
    useEffect(() => {
        if (route?.params?.ageChecked) return;
        let cancelled = false;
        checkAgeWithPlay().then((decision) => {
            if (cancelled) return;
            if (decision === "minor" || decision === "verification_required") {
                NavigationService.replace(NAVIGATION_AGE_RESTRICTED_SCREEN, { mode: decision });
            }
        });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const today = new Date();

    const getDateDigits = (d: Date) => {
        const day = String(d.getDate()).padStart(2, "0");
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const year = String(d.getFullYear());
        return `${day}${month}${year}`.split("");
    };

    const dateDigits = date
        ? getDateDigits(date)
        : ["D", "D", "M", "M", "Y", "Y", "Y", "Y"];

    const formattedDate = date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}` : undefined;

    const formatDate = (d: Date | null) => {
        if (!d) return "";
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const day = String(d.getDate()).padStart(2, "0");
        const month = months[d.getMonth()];
        return `${day} ${month}, ${d.getFullYear()}`;
    };

    const calculateAge = (dob: Date) => {
        let age = today.getFullYear() - dob.getFullYear();
        const m = today.getMonth() - dob.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
            age--;
        }
        return age;
    };

    const onSubmit = () => {
        if (submittedRef.current || !formattedDate) return;
        submittedRef.current = true;
        dispatch(
            setAddProfile({
                ...addProfileData,
                dateOfBirth: formattedDate,
            })
        );
        setModalVisible(false);
        NavigationService.navigate(NAVIGATION_HEIGHT_SCREEN);
        // Coming back here (Back from Height) allows confirming again
        setTimeout(() => {
            submittedRef.current = false;
        }, 1000);
    };

    const openPicker = () => setShowPicker(true);

    return (
        <ImageBackground source={welcomeBackground} resizeMode="cover" style={styles.screen}>
            <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
            <View style={[styles.content, { paddingTop: insets.top + metrics.hp4 }]}>
                <FastImage source={applogo} resizeMode="contain" style={styles.logo} />
                <AppText type={SIXTEEN} weight={PACIFICO_REGULAR} color={WHITE} style={styles.tagline}>
                    Where Secrets Spark Love
                </AppText>

                <FastImage source={dobCouple} resizeMode="contain" style={styles.illustration} />

                {/* D D - M M - Y Y Y Y: tapping anywhere opens the date picker */}
                <TouchableOpacityView onPress={openPicker} style={[styles.digitsRow, styles.digitsRowTop]}>
                    {dateDigits.map((digit, index) => (
                        <React.Fragment key={index}>
                            {index === 2 || index === 4 ? <View style={styles.dash} /> : null}
                            <ImageBackground source={digitBoxFrame} resizeMode="stretch" style={styles.digitBox}>
                                <AppText type={EIGHTEEN} weight={PLAYFAIR_BOLD} color={WHITE} style={date ? styles.digitFilled : styles.digitEmpty}>
                                    {digit}
                                </AppText>
                            </ImageBackground>
                        </React.Fragment>
                    ))}
                </TouchableOpacityView>
            </View>

            <View style={[styles.panel, { paddingBottom: insets.bottom + metrics.hp6 }]}>
                {/* Title under the date boxes */}
                <AppText type={TWENTY_FOUR} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
                    When do you celebrate your birthday?
                </AppText>
                <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.subtitle}>
                    Choose your date of birth.
                </AppText>
            </View>

            {/* Same themed wheel picker on Android and iOS */}
            <DOBPicker
                visible={showPicker}
                onClose={() => setShowPicker(false)}
                initialDate={date || todaynew}
                onConfirm={(selectedDate) => {
                    setDate(selectedDate);
                    setModalVisible(true);
                }}
            />
            {/*
              The confirm card is drawn on this screen, not in a second native Modal: on Android a Modal opened while
              the picker's Modal is still closing could stay invisible yet catch taps (a tap anywhere hit "Confirm" and
              jumped to Height), and could leave its half-faded backdrop over the next screen.
            */}
            {modalVisible ? (
                <View style={styles.centeredView}>
                    {/* The whole card (couple on top, wave, rounded body) is one image; the content sits below the wave */}
                    <ImageBackground source={dobConfirmCard} resizeMode="stretch" style={styles.confirmContainer}>

                        <AppText type={THIRTY} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.confirmAge}>
                            {date ? `You’re ${calculateAge(date)}` : ""}
                        </AppText>
                        <AppText type={FORTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.confirmBorn}>
                            Born {formatDate(date)}
                        </AppText>
                        <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.confirmNote}>
                            Can’t change later. Confirm it now.
                        </AppText>

                        <FrameButton label="Confirm" onPress={onSubmit} active style={styles.confirmButton} />
                        <FrameButton label="Edit date" onPress={() => setModalVisible(false)} style={styles.editButton} />
                    </ImageBackground>
                </View>
            ) : null}
        </ImageBackground>
    );
};

export default DobScreen;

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
    // Takes whatever room is left between the tagline and the title
    illustration: {
        flex: 1,
        width: "100%",
        marginTop: metrics.hp0_5,
    },
    title: {
        color: CREAM,
        textAlign: "center",
        paddingHorizontal: metrics.hp1,
    },
    subtitle: {
        color: "#BDBABC",
        textAlign: "center",
        marginTop: metrics.hp1,
    },
    // The dark panel with the rough top edge, holding the date boxes
    // Title and subtitle under the date boxes, straight on the screen background (no dark panel)
    panel: {
        paddingTop: 0,
        paddingHorizontal: metrics.hp2,
    },
    digitsRow: {
        flexDirection: "row",
        alignItems: "center",
    },
    // Under the picture, where the title used to be; pulled up onto the empty space at the bottom of the picture
    digitsRowTop: {
        paddingHorizontal: metrics.hp2,
        marginTop: -metrics.hp0,
        marginBottom: metrics.hp3,
    },
    digitBox: {
        flex: 1,
        height: metrics.hp7,
        marginHorizontal: 3,
        alignItems: "center",
        justifyContent: "center",
    },
    digitEmpty: {
        color: "#7C7A7D",
    },
    digitFilled: {
        color: CREAM,
    },
    dash: {
        width: 4,
        height: 1.5,
        backgroundColor: "#7C7A7D",
    },
    centeredView: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 10,
        elevation: 10,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#00000095",
    },
    confirmContainer: {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        paddingTop: CARD_HEIGHT * 0.32,
    },
    confirmAge: {
        color: ACCENT,
        textAlign: "center",
    },
    confirmBorn: {
        color: CREAM,
        textAlign: "center",
        marginTop: metrics.hp0_5,
    },
    confirmNote: {
        color: "#BDBABC",
        textAlign: "center",
        marginTop: metrics.hp0_8,
    },
    confirmButton: {
        marginTop: metrics.hp2_5,
    },
    editButton: {
        marginTop: metrics.hp1_5,
    },
});
