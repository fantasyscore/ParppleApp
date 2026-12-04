import React from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Colour behind the status bar (time / network / battery) on the dark screens, same as Home */
export const STATUS_BAR_COLOR = "#141416";

/** Solid strip behind the status bar. Put it inside a header that starts at the very top of the screen. */
const StatusBarBackdrop = () => {
  const insets = useSafeAreaInsets();
  return <View pointerEvents="none" style={[styles.backdrop, { height: insets.top }]} />;
};

export default StatusBarBackdrop;

const styles = StyleSheet.create({
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: STATUS_BAR_COLOR,
  },
});
