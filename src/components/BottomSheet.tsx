import React from "react";
import {
    Modal,
    Pressable,
    StyleSheet,
    StyleProp,
    View,
    ViewStyle,
} from "react-native";
import metrics from "../assets/Metrics";
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface BottomSheetProps {
    visible: boolean;
    onClose: () => void;
    children: React.ReactNode;
    containerStyle?: StyleProp<ViewStyle>;
}

/**
 * Reusable bottom sheet rendered inside a transparent Modal.
 * Tapping the dimmed backdrop dismisses it.
 */
const BottomSheet = ({
    visible,
    onClose,
    children,
    containerStyle,
}: BottomSheetProps) => {
    // The sheet ends at the bottom of the screen: its content stays above the system navigation bar (3-button
    // navigation is tall, and on Android 15+ the app draws under it)
    const insets = useSafeAreaInsets();
    return (
        <Modal
            transparent
            statusBarTranslucent
            // Under the navigation bar on every Android version, so the room left for it (below) is right everywhere
            navigationBarTranslucent
            animationType="slide"
            visible={visible}
            onRequestClose={onClose}
            
        >
            <Pressable style={styles.backdrop} onPress={onClose} />
            <View style={[styles.sheet, containerStyle, { paddingBottom: metrics.hp2_7 + insets.bottom }]}>{children}</View>
        </Modal>
    );
};

export default BottomSheet;

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.1)",
    },
    sheet: {
        backgroundColor: "#151517",
        borderTopLeftRadius: metrics.hp2_7,
        borderTopRightRadius: metrics.hp2_7,
        paddingHorizontal: metrics.hp2,
        paddingTop: metrics.hp2,
        paddingBottom: metrics.hp2_7,
    },
});
