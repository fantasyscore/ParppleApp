import React, { useEffect } from 'react';
import { StyleSheet, View, TouchableOpacity, StatusBar, ImageBackground } from 'react-native';
import FastImage from 'react-native-fast-image';
import Animated, { Easing, useSharedValue, useAnimatedStyle, withTiming, withDelay, withSpring, withSequence, withRepeat } from 'react-native-reanimated';
import { matchbackground, matchText, seeMoreBackground } from '../../helper/ImageAssets';
import { dummyProfileFor, profilePhotoUrl } from '../../helper/profileImage';
import metrics from '../../assets/Metrics';
import { AppText, EIGHTEEN, INTER_MEDIUM, SCHEHERAZADE_BOLD, SIXTEEN, WHITE } from '../../common/AppText';
import { AppSafeAreaView } from '../../common/AppSafeAreaView';

const createGlowingHeartAnimation = (delay: number, startY: number, finalY: number) => {
    const translateY = useSharedValue(startY);
    const opacity = useSharedValue(0);
    const scale = useSharedValue(0.5);
    useEffect(() => {
        opacity.value = withDelay(
            delay,
            withTiming(1, { duration: 500 })
        );
        translateY.value = withDelay(
            delay,
            withSpring(finalY, { damping: 10, stiffness: 80 })
        );
        scale.value = withDelay(
            delay + 1000,
            withRepeat(
                withSequence(
                    withTiming(0.8, { duration: 1500 }),
                    withTiming(1, { duration: 1500 })
                ),
                -1,
                true
            )
        );
    }, []);

    const animatedStyle = useAnimatedStyle(() => {
        return {
            opacity: opacity.value,
            transform: [
                { translateY: translateY.value },
                { scale: scale.value }
            ],
        };
    });

    return animatedStyle;
};

/**
 * Photo for one of the two matched users: their first photo, otherwise the dummy image for their own gender
 * (a man without photos must not show the female dummy). `profilePicture` may be missing, an array or one object.
 * `fallbackGender` only applies when the server sent no gender.
 */
const matchPhotoSource = (user: any, fallbackGender: "male" | "female") => {
    const url = profilePhotoUrl(user);
    return url ? { uri: url, priority: FastImage.priority.high } : dummyProfileFor(user?.gender ?? fallbackGender);
};

// Fast: the popup should feel instant, so everything is on screen within about half a second
const PROFILES_IN_MS = 350;
const MATCH_TEXT_DELAY_MS = 150;
const MATCH_TEXT_IN_MS = 350;
/** Starts fast and settles gently, so the cards glide in instead of stopping hard */
const EASE_OUT = Easing.out(Easing.cubic);
/**
 * Main colour of `matchbackground`. Shown while that picture is decoded on the first frames (the default safe-area
 * background is white, which flashed for a moment = the flicker).
 */
const MATCH_BG = '#1A181A';

const MatchScreen = ({ matchData, setMatchVisible }: any) => {
    const profile1TranslateX = useSharedValue(-200);
    const profile2TranslateX = useSharedValue(200);
    const profilesOpacity = useSharedValue(0);
    const profilesScale = useSharedValue(0.5);
    const matchTextOpacity = useSharedValue(0);
    const matchTextTranslateY = useSharedValue(50);
    const bigHeartAnim = createGlowingHeartAnimation(500, -20, 0);
    const heartOneAnim = createGlowingHeartAnimation(1500, -20, 0);
    const heartTwoAnim = createGlowingHeartAnimation(1600, -10, 10);
    const heartFourAnim = createGlowingHeartAnimation(1800, 0, 15);
    const heartFiveAnim = createGlowingHeartAnimation(1900, -5, -5);
    const heartSixAnim = createGlowingHeartAnimation(2000, 20, 25);
    const heartSevenAnim = createGlowingHeartAnimation(2100, -15, -10);
    const heartEightAnim = createGlowingHeartAnimation(2200, 10, 5);

    useEffect(() => {
        const profilesIn = { duration: PROFILES_IN_MS, easing: EASE_OUT };
        const textIn = { duration: MATCH_TEXT_IN_MS, easing: EASE_OUT };
        profilesOpacity.value = withTiming(1, profilesIn);
        profilesScale.value = withTiming(1, profilesIn);
        profile1TranslateX.value = withTiming(-20, profilesIn);
        profile2TranslateX.value = withTiming(20, profilesIn);
        matchTextOpacity.value = withDelay(MATCH_TEXT_DELAY_MS, withTiming(1, textIn));
        matchTextTranslateY.value = withDelay(MATCH_TEXT_DELAY_MS, withTiming(0, textIn));
    }, []);

    const animatedProfile1Style = useAnimatedStyle(() => ({
        opacity: profilesOpacity.value,
        transform: [
            { translateX: profile1TranslateX.value },
            { scale: profilesScale.value },
            { rotate: '-15deg' }
        ],
    }));

    const animatedProfile2Style = useAnimatedStyle(() => ({
        opacity: profilesOpacity.value,
        transform: [
            { translateX: profile2TranslateX.value },
            { scale: profilesScale.value },
            { rotate: '15deg' }
        ],
    }));

    const animatedMatchTextStyle = useAnimatedStyle(() => ({
        opacity: matchTextOpacity.value,
        transform: [{ translateY: matchTextTranslateY.value }],
    }));

    return (
        <AppSafeAreaView color={MATCH_BG}>
            <ImageBackground source={matchbackground} resizeMode='cover' fadeDuration={0} style={styles.container}>
                <StatusBar barStyle="light-content" />
                {/* <Animated.Image source={heartEight} resizeMode='contain' style={[styles.cascadingHeart, { top: metrics.hp17, left: metrics.hp10, width: metrics.hp4, height: metrics.hp4 }, heartEightAnim]} />
                <Animated.Image source={heartTwo} resizeMode='contain' style={[styles.cascadingHeart, { top: metrics.hp20, left: metrics.hp15, width: metrics.hp5, height: metrics.hp5 }, heartTwoAnim]} />
                <Animated.Image source={heartSeven} resizeMode='contain' style={[styles.cascadingHeart, { top: metrics.hp14, left: metrics.hp25, width: metrics.hp6, height: metrics.hp6 }, heartSevenAnim]} />
                <Animated.Image source={heartSix} resizeMode='contain' style={[styles.cascadingHeart, { top: metrics.hp18, left: metrics.hp28, width: metrics.hp7, height: metrics.hp7 }, heartSixAnim]} />
                <Animated.Image source={heartFive} resizeMode='contain' style={[styles.cascadingHeart, { top: metrics.hp10, right: metrics.hp25, width: metrics.hp8, height: metrics.hp8 }, heartFiveAnim]} />
                <Animated.Image source={heartFour} resizeMode='contain' style={[styles.cascadingHeart, { top: metrics.hp20, right: metrics.hp20, width: metrics.hp5, height: metrics.hp5 }, heartFourAnim]} />
                <Animated.Image source={heartOne} resizeMode='contain' style={[styles.cascadingHeart, { top: metrics.hp15, right: metrics.hp20, width: metrics.hp7, height: metrics.hp7 }, heartOneAnim]} /> */}
                <View style={styles.profilesWrapper}>
                    {/* FastImage: the photos are usually in its cache already (feed / likes), so they show at once */}
                    <Animated.View renderToHardwareTextureAndroid style={[styles.profileImage, animatedProfile1Style, styles.profile1Position]}>
                        <FastImage source={matchPhotoSource(matchData?.[0], "female")} resizeMode="cover" style={styles.photoFill} />
                    </Animated.View>
                    <Animated.View renderToHardwareTextureAndroid style={[styles.profileImage, animatedProfile2Style, styles.profile2Position]}>
                        <FastImage source={matchPhotoSource(matchData?.[1], "male")} resizeMode="cover" style={styles.photoFill} />
                    </Animated.View>
                    {/* <Animated.Image source={bigHeart} style={[styles.centralHeartWrapper, bigHeartAnim]} /> */}
                </View>
                <View style={styles.textContainer}>
                    <Animated.Image source={matchText} resizeMode={'contain'} fadeDuration={0} style={[styles.matchText, animatedMatchTextStyle]} />
                </View>
                <View style={styles.buttonsContainer}>
                    <AppText type={EIGHTEEN} color={WHITE} weight={INTER_MEDIUM}>Start a conversation now!</AppText>
                    <TouchableOpacity onPress={() => setMatchVisible(false)}>
                        <ImageBackground source={seeMoreBackground} resizeMode='stretch' fadeDuration={0} style={{ height: metrics.hp6, width: metrics.hp20, alignItems: "center", justifyContent: "center", marginTop: metrics.hp4 }}>
                            <AppText type={SIXTEEN} weight={SCHEHERAZADE_BOLD}>Go Back</AppText>
                        </ImageBackground>
                    </TouchableOpacity>

                </View>
            </ImageBackground>
        </AppSafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        alignItems: 'center',
    },
    profilesWrapper: {
        position: 'relative',
        width: metrics.hp35,
        marginTop: metrics.hp40,
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1,
    },
    profileImage: {
        width: metrics.hp18,
        height: metrics.hp25,
        // Dark card instead of an empty hole while a photo that isn't cached yet loads
        backgroundColor: '#2A2A2C',
        // borderRadius: 20,
        position: 'absolute',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.4,
        shadowRadius: 10,
        elevation: 10,
    },
    photoFill: {
        width: '100%',
        height: '100%',
    },
    profile1Position: {
        left: '10%',
        zIndex: 1,
    },
    profile2Position: {
        right: '10%',
        zIndex: 2,
    },    textContainer: {
        marginTop: metrics.hp12,
        alignItems: 'center',
        zIndex: 4,
    },
    matchText: {
        height: metrics.hp20,
        width: metrics.hp28
    },
    buttonsContainer: {
        marginTop: metrics.hp1,
        alignItems: 'center',
    },});

export default MatchScreen;