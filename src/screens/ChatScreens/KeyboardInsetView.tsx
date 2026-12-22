import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { KeyboardController, KeyboardEvents, useGenericKeyboardHandler, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Lifts its children above the soft keyboard using the real IME inset reported by the OS, so it does not
 * depend on status-bar / navigation-bar / window-height quirks.
 *
 * Only a transform is ever animated (UI thread, no layout), in both directions. Any layout change tied
 * to the keyboard (padding / height) is applied on a different path than the transform, so it lands a
 * frame late and forces the whole message list to re-measure at the start of the close animation, which
 * is what showed up as a jerk when the keyboard was dismissed.
 * The parent must clip (overflow: 'hidden') so the lifted content cannot draw over the header.
 */
/** How long a new bottom inset must hold, with the keyboard closed, before the chat uses it */
const INSET_SETTLE_MS = 300;

/**
 * Height of the system navigation bar for the chat (the room under the message box, and how much less the chat is
 * lifted by the keyboard). On many Android phones the bottom inset changes while the keyboard is open (the keyboard
 * shows its own navigation bar; with gesture navigation it can drop to 0) and comes back as it closes. That change
 * reaches JS a little late, in the middle of the keyboard animation: the box's padding and the lift both jumped
 * once on opening and once on closing. So the value only changes with the keyboard closed, and only once the new
 * inset has held for a moment (it can arrive just before the keyboard reports opening). Real changes (switching
 * navigation mode, rotating) are picked up that way. All of the chat must use this one value.
 */
export const useStableNavBarInset = (): number => {
    const { bottom } = useSafeAreaInsets();
    const [stable, setStable] = useState(bottom);
    const latestRef = useRef(bottom);
    latestRef.current = bottom;
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => {
        // Checks again a moment later, with the keyboard closed (otherwise when it has closed, see below)
        const settle = () => {
            if (timerRef.current) {
                clearTimeout(timerRef.current);
            }
            timerRef.current = setTimeout(() => {
                timerRef.current = null;
                if (!KeyboardController.isVisible()) {
                    setStable(latestRef.current);
                }
            }, INSET_SETTLE_MS);
        };
        if (bottom !== stable) {
            settle();
        }
        // A change that came while the keyboard was open (and didn't go back as it closed) is taken once it has closed
        const subscription = KeyboardEvents.addListener('keyboardDidHide', () => {
            if (latestRef.current !== stable) {
                settle();
            }
        });
        return () => {
            subscription.remove();
            if (timerRef.current) {
                clearTimeout(timerRef.current);
                timerRef.current = null;
            }
        };
    }, [bottom, stable]);
    return stable;
};

/**
 * `bottomInset`: the room the message box leaves under it for the navigation bar (useStableNavBarInset). The keyboard
 * covers that bar, so the chat is lifted by the keyboard minus that room and the box sits right on the keyboard.
 */
const KeyboardInsetView = ({ children, bottomInset = 0 }: { children: React.ReactNode; bottomInset?: number }) => {
    const { height } = useReanimatedKeyboardAnimation();
    const bottom = bottomInset;
    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: Math.min(height.value + bottom, 0) }],
    }));
    return <Animated.View style={[styles.fill, animatedStyle]}>{children}</Animated.View>;
};

/**
 * Empty space at the very top of the message list (above the oldest message), as tall as the keyboard while it is
 * open. KeyboardInsetView lifts the whole chat by the keyboard's height, so that much of the list's top sits under the
 * header: scrolled all the way up, the oldest messages were hidden there. With this space they can be scrolled into
 * view. It is set once the keyboard has opened and taken away as it starts to close (as keyboard-controller's own
 * "translate-with-padding" does), never every frame; it sits at the far end of the list, so nothing on screen moves
 * unless the list is scrolled to the very top. UI thread only: no re-render.
 */
export const KeyboardListTopSpace = ({ bottomInset = 0 }: { bottomInset?: number }) => {
    const { height } = useReanimatedKeyboardAnimation();
    // As tall as KeyboardInsetView lifts the chat: the keyboard minus the room under the box (the same bottomInset)
    const bottom = bottomInset;
    const space = useSharedValue(0);
    // Open already when this mounts: the space is there from the start (read here, not during render)
    useLayoutEffect(() => {
        space.value = Math.max(-height.value - bottom, 0);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // Generic handler: unlike useKeyboardHandler it doesn't change the window's resize mode (and reset it on unmount)
    useGenericKeyboardHandler(
        {
            onStart: (event) => {
                'worklet';
                if (event.height === 0) {
                    space.value = 0;
                }
            },
            onInteractive: () => {
                'worklet';
                space.value = 0;
            },
            onEnd: (event) => {
                'worklet';
                space.value = Math.max(event.height - bottom, 0);
            },
        },
        [bottom]
    );
    const style = useAnimatedStyle(() => ({ height: space.value }));
    return <Animated.View style={style} />;
};

const styles = StyleSheet.create({ fill: { flex: 1 } });

export default KeyboardInsetView;
