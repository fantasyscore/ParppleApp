import React from "react";
import { ImageBackground, StyleSheet, TouchableOpacity, View } from "react-native";
import FastImage from "react-native-fast-image";
import metrics from "../../../../assets/Metrics";
import { AppText, EIGHTEEN, OUTFIT_REGULAR, PLAYFAIR_BOLD, THIRTEEN, WHITE } from "../../../../common/AppText";
import { turnOnCard, turnOnCardSelected, turnOnCheck } from "../../../../helper/ImageAssets";
import { TURN_ON_IMAGES } from "../../../../helper/turnOnImages";
import { Screen } from "../../../../theme/dimens";

const SIDE_PADDING = metrics.hp2;
const COLUMN_GAP = metrics.hp1_5;
/**
 * Same cards as the sign-up turn-on screen (board image 515x631). Rounded down: two cards plus the gap filled the
 * width exactly, and pixel rounding could push the second one onto the next line (one card per row).
 */
const CARD_WIDTH = Math.floor((Screen.Width - SIDE_PADDING * 2 - COLUMN_GAP) / 2);
const CARD_HEIGHT = CARD_WIDTH * (631 / 515);
const ILLUSTRATION_SIZE = CARD_WIDTH * 0.82;

interface TurnOnTabProps {
  turnOns: any[];
  selectedIds: any[];
  onToggle: (id: any) => void;
}

/** The "Turn-Ons" tab: tap a card to add / remove that turn-on from the profile (selected: peach outline + tick). */
const TurnOnTab = ({ turnOns, selectedIds, onToggle }: TurnOnTabProps) => (
  <View style={styles.grid}>
    {(turnOns ?? []).map((item: any) => {
      const itemId = item._id || item.id;
      const isSelected = selectedIds.includes(itemId);
      return (
        <TouchableOpacity key={String(itemId)} activeOpacity={1} onPress={() => onToggle(itemId)} style={styles.cardSlot}>
          <ImageBackground source={isSelected ? turnOnCardSelected : turnOnCard} resizeMode="stretch" style={styles.card}>
            <AppText type={EIGHTEEN} weight={PLAYFAIR_BOLD} color={WHITE} numberOfLines={1} style={styles.title}>
              {item.value}
            </AppText>
            <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} numberOfLines={3} style={styles.message}>
              {item.message}
            </AppText>
            {isSelected ? <FastImage source={turnOnCheck} resizeMode="contain" style={styles.check} /> : null}
          </ImageBackground>
          <FastImage source={TURN_ON_IMAGES[item.value]} resizeMode="contain" style={styles.illustration} />
        </TouchableOpacity>
      );
    })}
  </View>
);

export default TurnOnTab;

const styles = StyleSheet.create({
  // Two columns: the cards sit at both edges, the space left over is the gap between them
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingHorizontal: SIDE_PADDING,
  },
  // Room above each card for the half of the illustration that sticks out
  cardSlot: {
    width: CARD_WIDTH,
    paddingTop: ILLUSTRATION_SIZE / 2,
    marginTop: metrics.hp1,
  },
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    alignItems: "center",
    paddingTop: ILLUSTRATION_SIZE / 2 + metrics.hp1,
    paddingHorizontal: metrics.hp1_5,
  },
  illustration: {
    position: "absolute",
    top: 0,
    alignSelf: "center",
    width: ILLUSTRATION_SIZE,
    height: ILLUSTRATION_SIZE,
  },
  title: {
    color: "#F2EDE7",
    textAlign: "center",
  },
  message: {
    color: "#BDBABC",
    textAlign: "center",
    marginTop: metrics.hp0_5,
    lineHeight: 18,
  },
  check: {
    position: "absolute",
    bottom: metrics.hp1_5,
    left: metrics.hp1_5,
    width: metrics.hp3,
    height: metrics.hp3,
  },
});
