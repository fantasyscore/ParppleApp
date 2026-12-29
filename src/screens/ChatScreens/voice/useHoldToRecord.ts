import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gesture, State } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue, withSpring } from 'react-native-reanimated';
import { toastAlert } from '../../../actions/UploadImageActions';
import { Screen } from '../../../theme/dimens';
import { HOLD_TO_RECORD_HINT } from './voiceAudio';
import type { RecorderPhase } from './useVoiceRecorder';

/** Sliding this far left while holding throws the recording away */
export const CANCEL_SLIDE_DISTANCE = Math.round(Screen.Width * 0.32);
/** Sliding this far up while holding locks the recording (the finger can be lifted, it keeps recording) */
export const LOCK_SLIDE_DISTANCE = 100;
/** The finger has to move this far before it is decided whether it slides left (cancel) or up (lock) */
const AXIS_SLOP = 8;

/**
 * - idle: the microphone, waiting
 * - holding: the finger is on the microphone and it records; lift to send, slide left to cancel, slide up to lock
 * - locked: records hands-free; the button turns into send, and the box shows Cancel
 */
export type HoldMode = 'idle' | 'holding' | 'locked';

// The same modes on the UI thread (the gesture runs there)
const IDLE = 0;
const HOLDING = 1;
const LOCKED = 2;
const AXIS_NONE = 0;
const AXIS_X = 1;
const AXIS_Y = 2;
const CANCELLED_STATE = State.CANCELLED;

/** Soft, quick settle (no wobble) for the button growing, shrinking and coming back */
export const HOLD_SPRING = { damping: 20, stiffness: 260, mass: 0.6 };

interface Recorder {
    phase: RecorderPhase;
    start: () => void;
    cancel: () => void;
    finish: () => void;
    getPhase: () => RecorderPhase;
}

/**
 * WhatsApp-style recording on the microphone button: hold to record, release to send, slide left to cancel, slide up
 * to lock. The gesture and every movement run on the UI thread (react-native-gesture-handler + Reanimated), so the
 * button follows the finger smoothly even while JS is busy; JS only hears about start / cancel / lock / release.
 * The finger moves the button along one direction at a time (left or up), decided by its first few points.
 */
export function useHoldToRecord(recorder: Recorder) {
    const [mode, setModeState] = useState<HoldMode>('idle');
    const recorderRef = useRef(recorder);
    recorderRef.current = recorder;

    const holdMode = useSharedValue(IDLE);
    const axis = useSharedValue(AXIS_NONE);
    // 0 -> 1 while the finger is down (the button grows, the lock appears)
    const press = useSharedValue(0);
    // How far the finger has slid: left (<= 0) and up (<= 0)
    const dragX = useSharedValue(0);
    const dragY = useSharedValue(0);
    // Locked: this touch is a tap on the send button
    const tapOnLocked = useSharedValue(false);

    // ---- JS side (called from the gesture) ----
    const handlers = useRef({
        onHoldStart: () => {
            setModeState('holding');
            recorderRef.current.start();
        },
        onSlideCancel: () => {
            setModeState('idle');
            recorderRef.current.cancel();
        },
        onLock: () => setModeState('locked'),
        onRelease: (cancelledBySystem: boolean) => {
            setModeState('idle');
            // The touch was taken away (the permission dialog, a call): thrown away without a word
            if (cancelledBySystem) {
                recorderRef.current.cancel();
                return;
            }
            if (recorderRef.current.getPhase() === 'recording') {
                recorderRef.current.finish();
            } else {
                // Lifted before the recording had started (a quick tap)
                recorderRef.current.cancel();
                toastAlert.showToastError(HOLD_TO_RECORD_HINT);
            }
        },
        onSendLocked: () => {
            setModeState('idle');
            recorderRef.current.finish();
        },
    }).current;
    const fire = useRef((name: 'onHoldStart' | 'onSlideCancel' | 'onLock' | 'onSendLocked') => handlers[name]()).current;
    const fireRelease = useRef((cancelledBySystem: boolean) => handlers.onRelease(cancelledBySystem)).current;

    const gesture = useMemo(
        () =>
            Gesture.Pan()
                .minDistance(0)
                .shouldCancelWhenOutside(false)
                .onBegin(() => {
                    'worklet';
                    if (holdMode.value === LOCKED) {
                        tapOnLocked.value = true;
                        return;
                    }
                    tapOnLocked.value = false;
                    holdMode.value = HOLDING;
                    axis.value = AXIS_NONE;
                    dragX.value = 0;
                    dragY.value = 0;
                    press.value = withSpring(1, HOLD_SPRING);
                    runOnJS(fire)('onHoldStart');
                })
                .onUpdate((event) => {
                    'worklet';
                    if (holdMode.value !== HOLDING) {
                        return;
                    }
                    const x = event.translationX;
                    const y = event.translationY;
                    // Back near where it started: either direction can be chosen again
                    if (axis.value === AXIS_X && x > -AXIS_SLOP) {
                        axis.value = AXIS_NONE;
                    } else if (axis.value === AXIS_Y && y > -AXIS_SLOP) {
                        axis.value = AXIS_NONE;
                    }
                    if (axis.value === AXIS_NONE) {
                        if (x <= -AXIS_SLOP && -x >= -y) {
                            axis.value = AXIS_X;
                        } else if (y <= -AXIS_SLOP) {
                            axis.value = AXIS_Y;
                        }
                    }
                    if (axis.value === AXIS_X) {
                        dragX.value = Math.max(-CANCEL_SLIDE_DISTANCE, Math.min(0, x));
                        dragY.value = 0;
                        if (x <= -CANCEL_SLIDE_DISTANCE) {
                            holdMode.value = IDLE;
                            dragX.value = withSpring(0, HOLD_SPRING);
                            press.value = withSpring(0, HOLD_SPRING);
                            runOnJS(fire)('onSlideCancel');
                        }
                    } else if (axis.value === AXIS_Y) {
                        dragY.value = Math.max(-LOCK_SLIDE_DISTANCE, Math.min(0, y));
                        dragX.value = 0;
                        if (y <= -LOCK_SLIDE_DISTANCE) {
                            holdMode.value = LOCKED;
                            dragY.value = withSpring(0, HOLD_SPRING);
                            press.value = withSpring(0, HOLD_SPRING);
                            runOnJS(fire)('onLock');
                        }
                    } else {
                        dragX.value = 0;
                        dragY.value = 0;
                    }
                })
                .onFinalize((event) => {
                    'worklet';
                    if (tapOnLocked.value) {
                        tapOnLocked.value = false;
                        if (holdMode.value === LOCKED && event.state !== CANCELLED_STATE) {
                            holdMode.value = IDLE;
                            runOnJS(fire)('onSendLocked');
                        }
                        return;
                    }
                    // Already cancelled or locked while holding: lifting the finger does nothing more
                    if (holdMode.value !== HOLDING) {
                        return;
                    }
                    holdMode.value = IDLE;
                    dragX.value = withSpring(0, HOLD_SPRING);
                    dragY.value = withSpring(0, HOLD_SPRING);
                    press.value = withSpring(0, HOLD_SPRING);
                    runOnJS(fireRelease)(event.state === CANCELLED_STATE);
                }),
        [holdMode, axis, press, dragX, dragY, tapOnLocked, fire, fireRelease]
    );

    /** Back to the plain microphone (on the UI thread too) */
    const resetToIdle = useCallback(() => {
        holdMode.value = IDLE;
        tapOnLocked.value = false;
        press.value = withSpring(0, HOLD_SPRING);
        dragX.value = withSpring(0, HOLD_SPRING);
        dragY.value = withSpring(0, HOLD_SPRING);
        setModeState('idle');
    }, [holdMode, tapOnLocked, press, dragX, dragY]);

    // The recorder stopped by itself (permission asked, an error, the length limit, the app went to the background):
    // the box goes back to normal
    useEffect(() => {
        if (recorder.phase === 'idle' && mode !== 'idle') {
            resetToIdle();
        }
        // Only when the recorder's phase changes: a mode change on its own (hold just started) must not reset it
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [recorder.phase]);

    /** Cancel on the locked box */
    const cancelLocked = useCallback(() => {
        resetToIdle();
        recorderRef.current.cancel();
    }, [resetToIdle]);

    return { mode, gesture, press, dragX, dragY, cancelLocked };
}
