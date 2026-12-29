import React, { memo, useEffect, useMemo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ComposedGesture, GestureDetector, GestureType } from 'react-native-gesture-handler';
import Reanimated, {
    cancelAnimation,
    Easing,
    Extrapolation,
    interpolate,
    SharedValue,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSequence,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import metrics from '../../../assets/Metrics';
import { AppText, INTER_BOLD, INTER_MEDIUM, TEN, TWELVE, WHITE } from '../../../common/AppText';
import { TouchableOpacityView } from '../../../common/TouchableOpacityView';
import { formatVoiceDuration, useVoicePlayback } from './voiceAudio';
import { getSentVoiceUri } from './sentVoiceCache';
import { DISSOLVE_DURATION_MS } from '../viewOnce/useViewOncePhotos';
import { CANCEL_SLIDE_DISTANCE, HoldMode, LOCK_SLIDE_DISTANCE } from './useHoldToRecord';

/** Same peach and dark ink as the send button's artwork */
const PEACH = '#E7B7A9';
const INK = '#211819';
const MINE_BUBBLE = '#555359';
const THEIR_BUBBLE = '#7A4E40';
const RECORDING_RED = '#E5534B';
const WHITE_COLOR = '#FFFFFF';
const BAR_COUNT = 26;

const MicIcon = ({ size, color }: { size: number; color: string }) => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Rect x={9} y={3} width={6} height={11} rx={3} fill={color} />
        <Path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
);

const PlayIcon = ({ size, color }: { size: number; color: string }) => (
    <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill={color} />
    </Svg>
);

const LockIcon = ({ size, color }: { size: number; color: string }) => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path d="M8 10V7a4 4 0 0 1 8 0v3" stroke={color} strokeWidth={2} strokeLinecap="round" />
        <Rect x={5} y={10} width={14} height={11} rx={2.5} fill={color} />
    </Svg>
);

const ChevronUpIcon = ({ size, color }: { size: number; color: string }) => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path d="M6 15l6-6 6 6" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
);

const SendArrowIcon = ({ size, color }: { size: number; color: string }) => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path d="M4 12l15-7-5 15-2.5-6.2L4 12z" stroke={color} strokeWidth={2} strokeLinejoin="round" />
    </Svg>
);

const PauseIcon = ({ size, color }: { size: number; color: string }) => (
    <Svg width={size} height={size} viewBox="0 0 24 24">
        <Rect x={6.5} y={5} width={4} height={14} rx={1.4} fill={color} />
        <Rect x={13.5} y={5} width={4} height={14} rx={1.4} fill={color} />
    </Svg>
);

interface VoiceHoldButtonProps {
    mode: HoldMode;
    gesture: ComposedGesture | GestureType;
    press: SharedValue<number>;
    dragX: SharedValue<number>;
    dragY: SharedValue<number>;
}

/**
 * The send button's place while the box is empty: hold to record a voice message (see useHoldToRecord). While held it
 * grows and follows the finger (left to cancel, up to the lock above it); once locked it turns into a send button.
 * Always the same view, so the touch that started the recording is never cut off. All movement runs on the UI thread.
 */
export const VoiceHoldButton = memo(({ mode, gesture, press, dragX, dragY }: VoiceHoldButtonProps) => {
    const locked = mode === 'locked';
    const holding = mode === 'holding';
    // The little arrow under the lock nudges up and down while holding, as a hint to slide up
    const nudge = useSharedValue(0);
    useEffect(() => {
        if (holding) {
            nudge.value = withRepeat(withSequence(withTiming(-4, { duration: 450 }), withTiming(0, { duration: 450 })), -1);
        } else {
            cancelAnimation(nudge);
            nudge.value = withTiming(0, { duration: 120 });
        }
    }, [holding, nudge]);

    const buttonStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: dragX.value }, { translateY: dragY.value }, { scale: 1 + 0.4 * press.value }],
    }));
    // Rises out from behind the button as it is pressed, and climbs a little as the finger slides up to it
    const lockStyle = useAnimatedStyle(() => {
        const towardsLock = Math.min(1, -dragY.value / LOCK_SLIDE_DISTANCE);
        return {
            opacity: press.value * (1 - Math.min(1, -dragX.value / (CANCEL_SLIDE_DISTANCE * 0.4))),
            transform: [
                { translateY: interpolate(press.value, [0, 1], [metrics.hp3, 0]) - towardsLock * metrics.hp1_5 },
                { scale: 0.85 + 0.15 * press.value + 0.1 * towardsLock },
            ],
        };
    });
    const nudgeStyle = useAnimatedStyle(() => ({ transform: [{ translateY: nudge.value }] }));

    return (
        <View style={styles.holdPlace}>
            <Reanimated.View pointerEvents="none" style={[styles.lockHint, lockStyle]}>
                <LockIcon size={metrics.hp2} color={WHITE_COLOR} />
                <Reanimated.View style={nudgeStyle}>
                    <ChevronUpIcon size={metrics.hp2} color={WHITE_COLOR} />
                </Reanimated.View>
            </Reanimated.View>
            <GestureDetector gesture={gesture}>
                <Reanimated.View
                    style={[styles.micButton, buttonStyle]}
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={locked ? 'Send voice message' : 'Hold to record a voice message'}
                >
                    {locked ? <SendArrowIcon size={metrics.hp2_5} color={INK} /> : <MicIcon size={metrics.hp3} color={INK} />}
                </Reanimated.View>
            </GestureDetector>
        </View>
    );
});

interface RecordingPillProps {
    seconds: number;
    /** Locked: Cancel is shown; otherwise "slide to cancel", moving with the finger */
    locked: boolean;
    onCancel: () => void;
    dragX: SharedValue<number>;
}

/** Over the text box while recording: a blinking red dot, the time, and "slide to cancel" (or Cancel when locked) */
export const RecordingPill = memo(({ seconds, locked, onCancel, dragX }: RecordingPillProps) => {
    const appear = useSharedValue(0);
    const blink = useSharedValue(1);
    useEffect(() => {
        appear.value = withTiming(1, { duration: 160, easing: Easing.out(Easing.quad) });
        blink.value = withRepeat(withTiming(0.25, { duration: 550, easing: Easing.inOut(Easing.quad) }), -1, true);
        return () => cancelAnimation(blink);
    }, [appear, blink]);
    const pillStyle = useAnimatedStyle(() => ({
        opacity: appear.value,
        transform: [{ translateX: interpolate(appear.value, [0, 1], [metrics.hp2, 0]) }],
    }));
    const dotStyle = useAnimatedStyle(() => ({ opacity: blink.value }));
    // Follows the finger at half its speed and fades out towards the cancel point
    const hintStyle = useAnimatedStyle(() => ({
        opacity: interpolate(dragX.value, [-CANCEL_SLIDE_DISTANCE, -CANCEL_SLIDE_DISTANCE * 0.35, 0], [0, 0.55, 1], Extrapolation.CLAMP),
        transform: [{ translateX: dragX.value * 0.5 }],
    }));
    return (
        <Reanimated.View style={[styles.recordingPill, pillStyle]}>
            <Reanimated.View style={[styles.recordingDot, dotStyle]} />
            <AppText type={TWELVE} weight={INTER_MEDIUM} color={WHITE} style={styles.recordingTime}>
                {formatVoiceDuration(seconds)}
            </AppText>
            {locked ? (
                <>
                    <AppText type={TWELVE} weight={INTER_MEDIUM} color={WHITE} style={styles.recordingHint} numberOfLines={1}>
                        Recording...
                    </AppText>
                    <TouchableOpacityView onPress={onCancel} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={styles.cancelButton}>
                        <AppText type={TWELVE} weight={INTER_BOLD} color={WHITE} style={styles.cancelText}>
                            Cancel
                        </AppText>
                    </TouchableOpacityView>
                </>
            ) : (
                <Reanimated.View style={[styles.slideHint, hintStyle]}>
                    <AppText type={TWELVE} weight={INTER_MEDIUM} color={WHITE} style={styles.slideHintText} numberOfLines={1}>
                        {'‹  Slide to cancel'}
                    </AppText>
                </Reanimated.View>
            )}
        </Reanimated.View>
    );
});

/** Bar heights (0.25 - 1) that look like speech, the same every time for the same message (a small seeded random) */
/* eslint-disable no-bitwise */
const barsFor = (seed: string) => {
    let hash = 0;
    for (let index = 0; index < seed.length; index += 1) {
        hash = (hash * 31 + seed.charCodeAt(index)) | 0;
    }
    return Array.from({ length: BAR_COUNT }, (_, index) => {
        hash = (hash * 1103515245 + 12345) | 0;
        const random = ((hash >>> 8) % 1000) / 1000;
        // A little louder in the middle, quieter at the ends
        const shape = 0.55 + 0.45 * Math.sin((Math.PI * (index + 0.5)) / BAR_COUNT);
        return Math.max(0.25, Math.min(1, shape * (0.45 + 0.55 * random)));
    });
};
/* eslint-enable no-bitwise */

interface VoiceMessageBubbleProps {
    message: any;
    /** A voice message I received: play it (once) */
    onPlay: (messageId: string) => void;
    /** One of my own: play / stop my recording kept on this phone */
    onPlayOwn: (messageId: string, uri: string) => void;
    /** Long press on my own voice message (to delete it) */
    onLongPress?: () => void;
}

/**
 * A voice message in the chat. Listen-once for the receiver: one tap downloads and plays it, and then it is "Played".
 * The sender can listen to their own as often as they like (from the recording kept on this phone, see
 * sentVoiceCache; a tap while it plays stops it) and sees whether the other person has played it. A received one that
 * was played or has expired stays in the chat, greyed out.
 */
export const VoiceMessageBubble = memo(({ message, onPlay, onPlayOwn, onLongPress }: VoiceMessageBubbleProps) => {
    const messageId = String(message?._id);
    const playback = useVoicePlayback(messageId);
    const isMine = message?.isMine === true;
    const sending = message?.sending === true || messageId.startsWith('pending-');
    const status: string = message?.mediaStatus || 'unopened';
    const loading = playback.phase === 'loading';
    const playing = playback.phase === 'playing';
    const paused = playback.phase === 'paused';
    const active = playing || paused;
    // My own recording on this phone (while sending: the recording itself)
    const ownUri: string | undefined = isMine ? message?.localUri || getSentVoiceUri(messageId) : undefined;
    const canPlayOwn = isMine && !!ownUri && !loading;
    // Received: once (a tap while it plays pauses / goes on)
    const canPlayReceived = !isMine && !sending && !loading && (active || status === 'unopened');
    const canPlay = canPlayOwn || canPlayReceived;
    const bars = useMemo(() => barsFor(messageId), [messageId]);
    const progress = active && playback.durationMs > 0 ? Math.min(1, playback.positionMs / playback.durationMs) : 0;
    const playedBars = Math.round(progress * BAR_COUNT);
    const durationSeconds = active && playback.durationMs > 0 ? playback.durationMs / 1000 : Number(message?.durationSeconds) || 0;
    const timeText = active ? formatVoiceDuration(playback.positionMs / 1000) : durationSeconds > 0 ? formatVoiceDuration(durationSeconds) : '';
    const used = !active && !loading && status !== 'unopened' && !canPlayOwn;
    const caption = playing
        ? 'Playing...'
        : paused
            ? 'Paused'
            : sending
                ? 'Sending...'
                : loading
                    ? 'Loading...'
                    : status === 'opened'
                        ? 'Played'
                        : status === 'expired'
                            ? 'Expired'
                            : isMine
                                ? 'They can listen to it once'
                                : 'Tap to listen. You can play it only once.';

    // Listened to: fades and shrinks away (the same timing as a viewed photo), then it leaves the chat
    const dissolving = message?.dissolving === true;
    const dissolve = useSharedValue(0);
    useEffect(() => {
        // The chat list reuses bubbles for other messages: a reused one starts fully visible again
        dissolve.value = dissolving ? withTiming(1, { duration: DISSOLVE_DURATION_MS, easing: Easing.out(Easing.quad) }) : 0;
    }, [messageId, dissolving, dissolve]);
    const dissolveStyle = useAnimatedStyle(() => ({
        opacity: interpolate(dissolve.value, [0, 0.7, 1], [1, 0.45, 0]),
        transform: [{ scale: 1 - 0.3 * dissolve.value }, { translateY: -10 * dissolve.value }],
    }));

    const onPress = canPlayOwn ? () => onPlayOwn(messageId, ownUri as string) : canPlayReceived ? () => onPlay(messageId) : undefined;

    return (
        <Reanimated.View style={dissolveStyle}>
            <TouchableOpacityView
                activeOpacity={canPlay ? 0.8 : 1}
                disabled={dissolving || (!canPlay && !(isMine && onLongPress))}
                onPress={onPress}
                onLongPress={isMine && !sending ? onLongPress : undefined}
                style={[styles.bubble, isMine ? styles.mine : styles.theirs, used && styles.used]}
                accessibilityRole="button"
                accessibilityLabel={`Voice message ${timeText}. ${caption}`}
            >
                <View style={styles.row}>
                    <View style={[styles.playCircle, !canPlay && !loading && !active && styles.playCircleIdle]}>
                        {loading || (sending && !canPlayOwn) ? (
                            <ActivityIndicator size="small" color={loading ? INK : WHITE} />
                        ) : playing ? (
                            <PauseIcon size={metrics.hp2_5} color={INK} />
                        ) : canPlay ? (
                            <PlayIcon size={metrics.hp2_5} color={INK} />
                        ) : (
                            <MicIcon size={metrics.hp2_5} color={WHITE} />
                        )}
                    </View>
                    <View style={styles.bars}>
                        {bars.map((height, index) => (
                            <View
                                key={index}
                                style={[
                                    styles.bar,
                                    { height: `${Math.round(height * 100)}%` as any },
                                    index < playedBars ? styles.barPlayed : null,
                                ]}
                            />
                        ))}
                    </View>
                    <AppText type={TEN} weight={INTER_BOLD} color={WHITE} style={styles.time}>
                        {timeText}
                    </AppText>
                </View>
                <AppText type={TEN} weight={INTER_MEDIUM} color={WHITE} style={styles.caption}>
                    {caption}
                </AppText>
            </TouchableOpacityView>
        </Reanimated.View>
    );
});

const styles = StyleSheet.create({
    // Where the send button sits (same size and spacing)
    holdPlace: {
        marginLeft: 6,
        height: metrics.hp5_5,
        width: metrics.hp5_5,
        marginBottom: metrics.hp1,
    },
    micButton: {
        height: metrics.hp5_5,
        width: metrics.hp5_5,
        borderRadius: metrics.hp5_5 / 2,
        backgroundColor: PEACH,
        alignItems: 'center',
        justifyContent: 'center',
    },
    // Above the microphone while holding: slide up to here to lock
    lockHint: {
        position: 'absolute',
        bottom: metrics.hp5_5 + metrics.hp2,
        alignSelf: 'center',
        alignItems: 'center',
        paddingVertical: metrics.hp1,
        paddingHorizontal: metrics.hp0_8,
        borderRadius: metrics.hp3,
        backgroundColor: '#1F272A',
    },
    // Fills the text box's place (the box stays underneath, so an open keyboard stays open)
    recordingPill: {
        borderRadius: metrics.hp3,
        paddingHorizontal: metrics.hp1_5,
        alignItems: 'center',
        flexDirection: 'row',
        backgroundColor: '#1F272A',
        overflow: 'hidden',
        ...StyleSheet.absoluteFillObject,
    },
    slideHint: {
        flex: 1,
        alignItems: 'center',
    },
    slideHintText: {
        color: '#A9A6A8',
    },
    recordingDot: {
        width: metrics.hp1_2,
        height: metrics.hp1_2,
        borderRadius: metrics.hp1,
        backgroundColor: RECORDING_RED,
    },
    recordingTime: {
        marginLeft: metrics.hp1,
        minWidth: metrics.hp4_5,
    },
    recordingHint: {
        flex: 1,
        color: '#A9A6A8',
        marginLeft: metrics.hp0_5,
    },
    cancelButton: {
        paddingHorizontal: metrics.hp1,
        paddingVertical: metrics.hp0_5,
    },
    cancelText: {
        color: PEACH,
    },
    bubble: {
        width: metrics.hp30,
        paddingHorizontal: metrics.hp1_2,
        paddingTop: metrics.hp1_2,
        paddingBottom: metrics.hp0_8,
        borderRadius: metrics.hp1,
    },
    // Same colours and corners as the text and photo bubbles
    mine: {
        backgroundColor: MINE_BUBBLE,
        borderBottomRightRadius: 0,
        marginRight: metrics.hp0_3,
    },
    theirs: {
        backgroundColor: THEIR_BUBBLE,
        borderBottomLeftRadius: 0,
        // The profile photo beside it sits a little above the row's bottom: lift the bubble so both share a centre line
        marginBottom: metrics.hp1,
    },
    used: {
        opacity: 0.65,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    playCircle: {
        width: metrics.hp4_5,
        height: metrics.hp4_5,
        borderRadius: metrics.hp4_5 / 2,
        backgroundColor: PEACH,
        alignItems: 'center',
        justifyContent: 'center',
    },
    playCircleIdle: {
        backgroundColor: 'rgba(255,255,255,0.15)',
    },
    bars: {
        flex: 1,
        height: metrics.hp3,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginHorizontal: metrics.hp1,
    },
    bar: {
        width: 2.5,
        borderRadius: 2,
        backgroundColor: 'rgba(255,255,255,0.45)',
    },
    barPlayed: {
        backgroundColor: PEACH,
    },
    time: {
        minWidth: metrics.hp3_5,
        textAlign: 'right',
    },
    caption: {
        marginTop: metrics.hp0_8,
        color: 'rgba(255,255,255,0.75)',
    },
});
