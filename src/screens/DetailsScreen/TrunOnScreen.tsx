import React, { useState } from "react";
import { FlatList, ImageBackground, StatusBar, StyleSheet, TouchableOpacity, View } from "react-native";
import FastImage from "react-native-fast-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { applogo, bottomLayerShort, turnOnCard, turnOnCardSelected, turnOnCheck, welcomeBackground } from "../../helper/ImageAssets";
import metrics from "../../assets/Metrics";
import { AppText, EIGHTEEN, OUTFIT_REGULAR, PACIFICO_REGULAR, PLAYFAIR_BOLD, SIXTEEN, THIRTEEN, TWENTY_FOUR, WHITE } from "../../common/AppText";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_ADD_PHOTOS_SCREEN } from "../../navigation/routes";
import { useDispatch, useSelector } from "react-redux";
import { setAddProfile } from "../../slices/loginServices/authSlice";
import { TURN_ON_IMAGES } from "../../helper/turnOnImages";
import FrameButton from "../../components/Onboarding/FrameButton";
import { Screen } from "../../theme/dimens";

const ACCENT = "#E6B7A8";
const CREAM = "#F2EDE7";
const SIDE_PADDING = metrics.hp2;
const COLUMN_GAP = metrics.hp1_5;
/** Card board images are 515x631; the card is drawn a bit shorter than that (the board stretches) */
// Rounded down: two columns plus the gap filled the width exactly, and pixel rounding could push the second one onto the next line
const CARD_WIDTH = Math.floor((Screen.Width - SIDE_PADDING * 2 - COLUMN_GAP) / 2);
const CARD_HEIGHT = CARD_WIDTH * (631 / 515) * 1.05;
/** The illustration sits on the top edge of the card: half above it, half inside */
const ILLUSTRATION_SIZE = CARD_WIDTH * 0.82;

const TrunOnScreen = () => {
    const dispatch = useDispatch();
    const insets = useSafeAreaInsets();
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const turnOnData = useSelector((state: any) => state?.auth?.turnOnData);
    const addProfileData = useSelector((state: any) => state?.auth?.addProfileData);


    const handleSelect = (id: any) => {
        setSelectedIds((prev: any) =>
            prev.includes(id)
                ? prev.filter((item: any) => item !== id) // Remove
                : [...prev, id] // Add
        );
    };

    const renderItem = ({ item }: any) => {
        const isSelected = selectedIds.includes(item._id);

        return (
            <TouchableOpacity activeOpacity={1} onPress={() => handleSelect(item._id)} style={styles.cardSlot}>
                {/* Selected: the board with the peach outline */}
                <ImageBackground source={isSelected ? turnOnCardSelected : turnOnCard} resizeMode="stretch" style={styles.card}>
                    <AppText type={EIGHTEEN} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.cardTitle} numberOfLines={1}>
                        {item.value}
                    </AppText>
                    <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.cardMessage} numberOfLines={3}>
                        {item.message}
                    </AppText>
                    {isSelected ? <FastImage source={turnOnCheck} resizeMode="contain" style={styles.check} /> : null}
                </ImageBackground>
                <FastImage source={TURN_ON_IMAGES[item.value]} resizeMode="contain" style={styles.illustration} />
            </TouchableOpacity>
        );
    };
    const onSubmit = () => {
        if (selectedIds?.length === 0) return;
        const selectedTurnOns = turnOnData
            .filter((item: any) => selectedIds.includes(item._id))
            .map((item: any) => item._id);
        const data = {
            ...addProfileData,
            attributes: selectedTurnOns,
            fieldVisibility: { ...addProfileData?.fieldVisibility }
        };
        dispatch(setAddProfile(data))
        NavigationService.navigate(NAVIGATION_ADD_PHOTOS_SCREEN)
    }
    return (
        <ImageBackground source={welcomeBackground} resizeMode="cover" style={styles.screen}>
            <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
            <View style={{ paddingTop: insets.top + metrics.hp4 }}>
                <FastImage source={applogo} resizeMode="contain" style={styles.logo} />
                <AppText type={SIXTEEN} weight={PACIFICO_REGULAR} color={WHITE} style={styles.tagline}>
                    Where Secrets Spark Love
                </AppText>
                <AppText type={TWENTY_FOUR} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.title}>
                    What makes you turn-on?
                </AppText>
            </View>

            <FlatList
                data={turnOnData}
                renderItem={renderItem}
                keyExtractor={(item) => item._id.toString()}
                numColumns={2}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.listContent}
                columnWrapperStyle={styles.row}
            />
            {/* The panel overlaps the list a little, so the cards slide under its rough edge */}
            <ImageBackground source={bottomLayerShort} resizeMode="stretch" style={[styles.panel, { paddingBottom: insets.bottom + metrics.hp2 }]}>
                <FrameButton label="Next" onPress={onSubmit} active={!!selectedIds?.length} />
            </ImageBackground>
        </ImageBackground>
    )
};
export default TrunOnScreen;
const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: "#212123",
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
    title: {
        color: CREAM,
        textAlign: "center",
        marginTop: metrics.hp2,
    },
    listContent: {
        paddingHorizontal: SIDE_PADDING,
        paddingBottom: metrics.hp8,
    },
    row: {
        columnGap: COLUMN_GAP,
    },
    // Room above each card for the half of the illustration that sticks out
    cardSlot: {
        width: CARD_WIDTH,
        paddingTop: ILLUSTRATION_SIZE / 2,
        marginTop: metrics.hp1,
    },
    card: {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        alignItems: "center",
        paddingTop: ILLUSTRATION_SIZE / 2 + metrics.hp1,
        paddingHorizontal: metrics.hp1_5,
    },
    illustration: {
        position: "absolute",
        top: 0,
        alignSelf: "center",
        width: ILLUSTRATION_SIZE,
        height: ILLUSTRATION_SIZE,
    },
    cardTitle: {
        color: CREAM,
        textAlign: "center",
    },
    cardMessage: {
        color: "#BDBABC",
        textAlign: "center",
        marginTop: metrics.hp0_5,
        lineHeight: 18,
    },
    // Small tick in the bottom-left corner of a selected card
    check: {
        position: "absolute",
        bottom: metrics.hp1_5,
        left: metrics.hp1_5,
        width: metrics.hp3,
        height: metrics.hp3,
    },
    panel: {
        marginTop: -metrics.hp6,
        paddingTop: metrics.hp6,
    },
})
