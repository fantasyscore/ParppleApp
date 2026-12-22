import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View, Platform } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
    withSpring,
    runOnJS,
    Easing,
} from 'react-native-reanimated';
import FastImage from 'react-native-fast-image';
import { AppText, FORTEEN, INTER_MEDIUM, INTER_REGULAR, SIXTEEN, WHITE } from './AppText';
import metrics from '../assets/Metrics';
import { useDispatch, useSelector } from 'react-redux';
import { openMatchChat } from '../actions/authActions';
import { areChatsLocked, LOCKED_CHAT_NAME } from '../utils/profile';

/** The banner's text for a locked chat (see areChatsLocked): that someone wrote, not who or what */
const LOCKED_PREVIEW = 'Sent you a message';
import { dummyfemaleProfile, dummyMaleProfile } from '../helper/ImageAssets';

interface NotificationData {
    matchId: string;
    senderId: string;
    senderName: string;
    messagePreview: string;
    profilePicture?: string;
    timestamp: string;
    gender?: string;
    /** false: there is no chat to open (a crush note from someone with no match yet) */
    openable?: boolean;
}

interface GlobalNotificationBannerProps {
    notification: NotificationData | null;
    onDismiss: () => void;
}

// Swipe-up to dismiss: a drag this far up (or a quick flick up) closes the banner; a shorter one springs it back
const DISMISS_DRAG = 24;
const DISMISS_VELOCITY = 500;
// A finger that moves further than this is a drag, not a tap: only a real tap opens the chat
const TAP_MAX_DISTANCE = 10;

const GlobalNotificationBanner: React.FC<GlobalNotificationBannerProps> = ({
    notification,
    onDismiss,
}) => {
    const dispatch = useDispatch();
    const userData = useSelector((state: any) => state.auth.userData);
    const newMatches = useSelector((state: any) => state.auth.newMatches);
    const recentMatches = useSelector((state: any) => state.auth.recentMatches);

    const translateY = useSharedValue(-100);
    const opacity = useSharedValue(0);
    const timeoutRef = useRef<NodeJS.Timeout | null>(null);
    const isShowingRef = useRef(false);
    const previousNotificationRef = useRef<NotificationData | null>(null);
    const isMountedRef = useRef(true);
    // True while the finger drags the banner: the auto-dismiss timer waits and a new message doesn't move it
    const isDraggingRef = useRef(false);
    // Pressed look while a finger is down (what TouchableOpacity used to show)
    const pressed = useSharedValue(0);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
                timeoutRef.current = null;
            }
        };
    }, []);

    // Bumped every time a banner is shown (or updated in place): a dismissal that finishes after that belongs to the
    // previous banner and must not close the new one
    const showGenerationRef = useRef(0);
    const handleDismissComplete = useCallback((generation?: number) => {
        if (!isMountedRef.current) {
            return;
        }
        // The slide-out finished, but a newer message's banner was shown meanwhile: that one stays
        if (generation !== undefined && generation !== showGenerationRef.current) {
            return;
        }
        isShowingRef.current = false;
        isDraggingRef.current = false;
        onDismiss();
    }, [onDismiss]);

    const handleDismiss = useCallback(() => {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
        const generation = showGenerationRef.current;
        translateY.value = withTiming(-100, {
            duration: 200,
            easing: Easing.out(Easing.ease),
        });
        opacity.value = withTiming(0, {
            duration: 200,
            easing: Easing.out(Easing.ease),
        }, (finished) => {
            if (finished) {
                runOnJS(handleDismissComplete)(generation);
            }
        });
    }, [handleDismissComplete, translateY, opacity]);

    const handleDismissInstant = useCallback(() => {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
        // Instantly hide (WhatsApp-like on tap)
        translateY.value = -100;
        opacity.value = 0;
        handleDismissComplete();
    }, [handleDismissComplete, translateY, opacity]);

    const handlePress = useCallback(() => {
        if (!notification) return;
        // Hide banner immediately on tap
        handleDismissInstant();

        // Chats list first, then the recent matches (a match with no messages yet is only there): either has the name and photo
        const inList = (list: any) => (Array.isArray(list) ? list.find((c: any) => c?.matchId === notification.matchId) : undefined);
        const chat = inList(newMatches) || inList(recentMatches);
        if (chat) {
            // Opened exactly like from the chats list: the cached messages show at once (the cache is kept fresh as
            // messages arrive), a loader when nothing is cached, and the history loads in the background. It used to
            // open an empty chat with no loader.
            dispatch(openMatchChat(chat, { force: true }));
        } else if (notification.openable !== false && notification.matchId && notification.senderId) {
            // The chat isn't in the loaded part of the chats list: opened with its ids, like a notification tap, plus
            // the name and photo the banner already shows (it used to close the banner and open nothing)
            dispatch(openMatchChat({
                matchId: notification.matchId,
                userId: notification.senderId,
                username: notification.senderName,
                name: notification.senderName,
                gender: notification.gender,
                ...(notification.profilePicture ? { profilePicture: { url: notification.profilePicture } } : {}),
            }, { force: true }));
        }
    }, [notification, newMatches, recentMatches, dispatch, handleDismissInstant]);

    const showNotification = useCallback(() => {
        if (!notification) return;

        showGenerationRef.current += 1;
        isShowingRef.current = true;
        isDraggingRef.current = false;
        previousNotificationRef.current = notification;

        // Reset and animate in
        translateY.value = -100;
        opacity.value = 0;

        // Immediate smooth animation
        translateY.value = withSpring(0, {
            damping: 25,
            stiffness: 400,
            mass: 0.7,
        });
        opacity.value = withTiming(1, {
            duration: 200,
            easing: Easing.out(Easing.ease),
        });

        // Auto dismiss after 3 seconds
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
        }
        timeoutRef.current = setTimeout(() => {
            handleDismiss();
        }, 3000);
    }, [notification, handleDismiss, translateY, opacity]);

    useEffect(() => {
        if (!notification) {
            if (isShowingRef.current) {
                handleDismiss();
            }
            return;
        }

        // Clear existing timeout
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }

        const isSameNotification = previousNotificationRef.current?.matchId === notification.matchId;
        const wasShowing = isShowingRef.current;

        if (wasShowing && isSameNotification) {
            // Another message from the chat already on the banner: the banner stays where it is and only its text
            // changes (no slide-in again for every message). If it was just sliding away, it comes back. Its 3
            // seconds start again.
            previousNotificationRef.current = notification;
            showGenerationRef.current += 1;
            // The finger is dragging it: the drag decides where it goes (it restarts the 3 seconds if let go)
            if (isDraggingRef.current) {
                return;
            }
            translateY.value = withTiming(0, { duration: 150, easing: Easing.out(Easing.ease) });
            opacity.value = withTiming(1, { duration: 150, easing: Easing.out(Easing.ease) });
            timeoutRef.current = setTimeout(() => {
                handleDismiss();
            }, 3000);
        } else if (wasShowing && !isSameNotification) {
            // A different chat while one is showing: dismiss quickly then show new
            // Quickly dismiss current
            translateY.value = withTiming(-100, {
                duration: 150,
                easing: Easing.in(Easing.ease),
            });
            opacity.value = withTiming(0, {
                duration: 150,
                easing: Easing.in(Easing.ease),
            }, (finished) => {
                if (finished) {
                    runOnJS(showNotification)();
                }
            });
        } else {
            showNotification();
        }

        return () => {
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
                timeoutRef.current = null;
            }
        };
    }, [notification, handleDismiss, showNotification, translateY, opacity]);

    // The drag started: the banner stays until the finger lets go
    const onDragStart = useCallback(() => {
        isDraggingRef.current = true;
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
    }, []);
    // Let go without dismissing: it springs back and gets its 3 seconds again
    const onDragCancel = useCallback(() => {
        isDraggingRef.current = false;
        if (!isMountedRef.current || !isShowingRef.current) {
            return;
        }
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
        }
        timeoutRef.current = setTimeout(() => {
            handleDismiss();
        }, 3000);
    }, [handleDismiss]);
    const onDragDismiss = useCallback(() => {
        isDraggingRef.current = false;
        handleDismiss();
    }, [handleDismiss]);

    // Latest handlers for the gesture callbacks (the gesture itself is built once)
    const handlersRef = useRef({ handlePress, onDragStart, onDragCancel, onDragDismiss });
    handlersRef.current = { handlePress, onDragStart, onDragCancel, onDragDismiss };
    const fire = useRef((name: 'handlePress' | 'onDragStart' | 'onDragCancel' | 'onDragDismiss') => {
        handlersRef.current[name]();
    }).current;

    const gesture = useMemo(() => {
        // Swipe up closes it (as in WhatsApp / iOS banners). Pulling down only gives a little, then springs back.
        const pan = Gesture.Pan()
            .activeOffsetY([-8, 8])
            .onStart(() => {
                'worklet';
                runOnJS(fire)('onDragStart');
            })
            .onUpdate((event) => {
                'worklet';
                const y = event.translationY;
                translateY.value = y < 0 ? y : y * 0.2;
            })
            .onEnd((event) => {
                'worklet';
                if (event.translationY < -DISMISS_DRAG || event.velocityY < -DISMISS_VELOCITY) {
                    runOnJS(fire)('onDragDismiss');
                } else {
                    translateY.value = withSpring(0, { damping: 25, stiffness: 400, mass: 0.7 });
                    runOnJS(fire)('onDragCancel');
                }
            });
        // Only a tap without movement opens the chat
        const tap = Gesture.Tap()
            .maxDistance(TAP_MAX_DISTANCE)
            .maxDuration(2000)
            .onBegin(() => {
                'worklet';
                pressed.value = 1;
            })
            .onEnd((_event, success) => {
                'worklet';
                if (success) {
                    runOnJS(fire)('handlePress');
                }
            })
            .onFinalize(() => {
                'worklet';
                pressed.value = 0;
            });
        return Gesture.Race(pan, tap);
    }, [fire, translateY, pressed]);

    const animatedStyle = useAnimatedStyle(() => {
        return {
            transform: [{ translateY: translateY.value }],
            opacity: opacity.value,
        };
    }, []);
    const pressedStyle = useAnimatedStyle(() => ({ opacity: pressed.value ? 0.9 : 1 }));

    if (!notification) {
        return null;
    }

    // Locked chats: who wrote and what stay hidden (no name, photo or text); a tap opens the subscription (openMatchChat)
    const locked = areChatsLocked(userData);
    const senderName = locked ? LOCKED_CHAT_NAME : notification.senderName?.trim() || 'New message';
    const messagePreview = locked ? LOCKED_PREVIEW : notification.messagePreview;
    const showPhoto = !!notification.profilePicture && !locked;

    return (
        <Animated.View style={[styles.container, animatedStyle]} pointerEvents="box-none">
            <GestureDetector gesture={gesture}>
            <Animated.View style={[styles.banner, pressedStyle]}>
                <View style={styles.content}>
                        <FastImage
                            source={showPhoto ? { uri: notification.profilePicture } : String(notification?.gender ?? '').trim().toLowerCase() === 'female' ? dummyfemaleProfile : dummyMaleProfile}
                            style={styles.avatar}
                            resizeMode="cover"
                        />
                    <View style={styles.textContainer}>
                        <AppText type={SIXTEEN} weight={INTER_MEDIUM} color={WHITE} numberOfLines={1}>
                            {senderName}
                        </AppText>
                        <AppText
                            type={FORTEEN}
                            weight={INTER_REGULAR}
                            color={WHITE}
                            style={styles.messageText}
                            numberOfLines={1}
                        >
                            {messagePreview}
                        </AppText>
                    </View>
                </View>
            </Animated.View>
            </GestureDetector>
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        top: Platform.OS === 'ios' ? 50 : metrics.hp6,
        left: 0,
        right: 0,
        zIndex: 10000,
        // Android draws native screens by elevation; without this the banner can sit underneath them
        elevation: 24,
        paddingHorizontal: metrics.hp2,
        pointerEvents: 'box-none',
    },
    banner: {
        backgroundColor: "#555359",
        borderRadius: metrics.hp1,
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 2,
        },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
        elevation: 5,
        overflow: 'hidden',
    },
    content: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: metrics.hp1_5,
    },
    avatar: {
        width: metrics.hp5,
        height: metrics.hp5,
        borderRadius: metrics.hp2_5,
        marginRight: metrics.hp1_5,
    },    textContainer: {
        flex: 1,
        marginLeft: metrics.hp0_5,
    },
    messageText: {
        marginTop: metrics.hp0_3,
        opacity: 0.7,
    },
});

export default GlobalNotificationBanner;

