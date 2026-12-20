import React, { memo, useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, TouchableOpacity } from 'react-native';
import FastImage from 'react-native-fast-image';
import NavigationService from '../../../../navigation/NavigationService';
import { NAVIGATION_SUBSCRIPTION_SCREEN } from '../../../../navigation/routes';
import { unlockProfilesBanner } from '../../../../helper/ImageAssets';
import { Screen } from '../../../../theme/dimens';

/** The artwork is 1170 x 954 and is drawn across the whole screen width */
export const UNLOCK_BANNER_HEIGHT = Math.round(Screen.Width * (954 / 1170));
/** The artwork is see-through above its wavy line (the two figures stand over the profile's photos): its dark panel starts this far down */
export const UNLOCK_BANNER_PANEL_TOP = Math.round(UNLOCK_BANNER_HEIGHT * 0.27);
/** It rises from this far below as it comes in */
const RISE_FROM = 80;
const SHOW_MS = 420;
const HIDE_MS = 180;

const goToSubscription = () => NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN);

/**
 * Home, a man without a plan who reached the last profile he can see: "Unlock Profiles" over the lower part of that profile.
 * `shown`: it is on screen, so it rises in from below and fades in (and goes again when the user scrolls back up).
 * A tap opens the plans.
 */
const UnlockProfilesBanner = ({ shown }: { shown: boolean }) => {
    const anim = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        anim.stopAnimation();
        Animated.timing(anim, {
            toValue: shown ? 1 : 0,
            duration: shown ? SHOW_MS : HIDE_MS,
            easing: shown ? Easing.out(Easing.cubic) : Easing.in(Easing.quad),
            useNativeDriver: true,
        }).start();
    }, [shown, anim]);
    const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [RISE_FROM, 0] });

    return (
        <Animated.View
            // Not touchable until it shows
            pointerEvents={shown ? 'auto' : 'none'}
            style={[styles.banner, { opacity: anim, transform: [{ translateY }] }]}
        >
            <TouchableOpacity activeOpacity={0.9} onPress={goToSubscription} accessibilityRole="button" accessibilityLabel="Unlock profiles">
                <FastImage source={unlockProfilesBanner} resizeMode="contain" style={styles.image} />
            </TouchableOpacity>
        </Animated.View>
    );
};

export default memo(UnlockProfilesBanner);

const styles = StyleSheet.create({
    banner: {
        width: Screen.Width,
        height: UNLOCK_BANNER_HEIGHT,
    },
    image: {
        width: Screen.Width,
        height: UNLOCK_BANNER_HEIGHT,
    },
});
