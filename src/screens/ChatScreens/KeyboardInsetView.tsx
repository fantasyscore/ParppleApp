import React, { useLayoutEffect } from 'react';
import { StyleSheet } from 'react-native';
import { useGenericKeyboardHandler, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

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
const KeyboardInsetView = ({ children }: { children: React.ReactNode }) => {
    const { height } = useReanimatedKeyboardAnimation();
    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: Math.min(height.value, 0) }],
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
export const KeyboardListTopSpace = () => {
    const { height } = useReanimatedKeyboardAnimation();
    const space = useSharedValue(0);
    // Open already when this mounts: the space is there from the start (read here, not during render)
    useLayoutEffect(() => {
        space.value = Math.max(-height.value, 0);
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
                space.value = Math.max(event.height, 0);
            },
        },
        []
    );
    const style = useAnimatedStyle(() => ({ height: space.value }));
    return <Animated.View style={style} />;
};

const styles = StyleSheet.create({ fill: { flex: 1 } });

export default KeyboardInsetView;
