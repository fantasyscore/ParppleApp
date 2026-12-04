import React from "react";
import { StyleSheet, View } from "react-native";

/**
 * A "×" drawn from two crossed lines. Unlike the text character it sits exactly in the middle of its box on
 * every font and platform.
 */
const CloseCross = ({ size, color, thickness = 1.75 }: { size: number; color: string; thickness?: number }) => (
  <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
    <View style={[styles.line, { width: size, height: thickness, borderRadius: thickness / 2, backgroundColor: color, transform: [{ rotate: "45deg" }] }]} />
    <View style={[styles.line, { width: size, height: thickness, borderRadius: thickness / 2, backgroundColor: color, transform: [{ rotate: "-45deg" }] }]} />
  </View>
);

export default CloseCross;

const styles = StyleSheet.create({
  line: {
    position: "absolute",
  },
});
