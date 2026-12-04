import React from 'react';
import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import FastImage from 'react-native-fast-image';
import { newColor } from '../theme/colors';
import metrics from '../assets/Metrics';
import { newLikeIcon, newCloseIcon, directChatIcon, likeEffect, dislikeEffect } from '../helper/ImageAssets';

interface LikeDislikeOverlaysProps {
    likeOverlayStyle: any;
    likeIconAnimatedStyle: any;
    dislikeOverlayStyle: any;
    dislikeIconAnimatedStyle: any;
    crushlikeIconAnimatedStyle: any;
    crushlikeOverlayStyle: any
}

export const LikeDislikeOverlays = ({
    likeOverlayStyle,
    likeIconAnimatedStyle,
    dislikeOverlayStyle,
    dislikeIconAnimatedStyle,
    crushlikeOverlayStyle,
    crushlikeIconAnimatedStyle,
}: LikeDislikeOverlaysProps) => {
    return (
        <>
            <Animated.View pointerEvents="none" style={[styles.dislikeFxOverlay, dislikeOverlayStyle]}>
                <Animated.View style={dislikeIconAnimatedStyle}>
                    <FastImage source={newCloseIcon} resizeMode="contain" style={styles.dislikeFxIcon} />
                    <FastImage source={dislikeEffect} resizeMode='contain' style={styles.likeFxIcon} />
                    
                </Animated.View>
            </Animated.View>

            <Animated.View pointerEvents="none" style={[styles.likeFxOverlay, likeOverlayStyle]}>
                <Animated.View style={likeIconAnimatedStyle}>
                    <FastImage source={newLikeIcon} resizeMode="contain" style={styles.likeFxIcon} />
                    <FastImage source={likeEffect} resizeMode='contain' style={styles.likeFxIcon} />
                </Animated.View>
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.likeFxOverlay, crushlikeOverlayStyle]}>
                <Animated.View style={crushlikeIconAnimatedStyle}>
                    <FastImage source={directChatIcon} resizeMode="contain" style={styles.likeFxIcon} />
                </Animated.View>
            </Animated.View>
        </>
    );
};

const styles = StyleSheet.create({
    dislikeFxOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: newColor.blackNew,
        alignItems: "center",
        justifyContent: "center",
        zIndex: 999,
    },
    dislikeFxIcon: {
        // Larger than before: the new button images have a shadow margin around the circle
        height: metrics.hp14,
        width: metrics.hp14,
    },
    likeFxOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: newColor.blackNew,
        alignItems: "center",
        justifyContent: "center",
        zIndex: 999,
    },
    likeFxIcon: {
        // Larger than before: the new button images have a shadow margin around the circle
        height: metrics.hp14,
        width: metrics.hp14,
    },
});
