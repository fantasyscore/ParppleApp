import React from "react";
import { ImageBackground, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import FastImage from "react-native-fast-image";
import LinearGradient from "react-native-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { AppText, EIGHTEEN, FIFTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, PLAYFAIR_BOLD, THIRTEEN, TWELVE, TWENTY_FOUR, WHITE } from "../../common/AppText";
import metrics from "../../assets/Metrics";
import { bottomLayerShort, chatUnreadBg, crushNoteHero, crushPackDark, crushPackPeach, crushPriceTag, homeChipCream, profileCloseIcon } from "../../helper/ImageAssets";
import NavigationService from "../../navigation/NavigationService";
import PaymentStatusModal from "../../components/Payment/PaymentStatusModal";
import FrameButton from "../../components/Onboarding/FrameButton";
import { Screen } from "../../theme/dimens";
import { useCrushNotePurchase } from "./crushNote/useCrushNotePurchase";

const CREAM = "#F2EDE7";
const MUTED = "#A9A6A8";
const DARK_TEXT = "#1A1A1A";
const ACCENT = "#E6B7A8";
const SCREEN_COLOR = "#212123";
/** The top picture is 1170 x 783 */
const HERO_HEIGHT = Screen.Width * (783 / 1170);
const POPULAR_PACK_INDEX = 1;
const PACK_GAP = metrics.hp1_2;
const PRICE_TAG_HEIGHT = metrics.hp3_5;
/** Three packs fit across the screen (more scroll sideways) */
// Rounded down so three packs and their gaps never add up to more than the screen
const PACK_WIDTH = Math.floor((Screen.Width - metrics.hp2 * 2 - PACK_GAP * 2) / 3);

// "How chats work" lines; the number follows the selected pack
const HOW_IT_WORKS: ((count: number) => string)[] = [
  () => "1 chat lets you send a message to 1 person, even if you haven't matched yet.",
  (count) => `With ${count} chats you can message ${count} different people directly.`,
  () => "Your message lands straight in their chats, so you stand out from regular likes.",
];

/** Store screen for chat packs (crush notes): pick a pack, pay, and see the verification result. */
const CrushNotePurchase = () => {
  const insets = useSafeAreaInsets();
  const { products, select, setSelect, processing, startPurchase, verify } = useCrushNotePurchase();
  const selectedPack = products[select];

  return (
    <AppSafeAreaView color={SCREEN_COLOR}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Top picture, fading into the screen colour at the bottom */}
        <View style={styles.hero}>
          <FastImage source={crushNoteHero} resizeMode="cover" style={StyleSheet.absoluteFill} />
          <LinearGradient colors={["#21212300", SCREEN_COLOR]} style={styles.heroFade} />
        </View>

        <View style={styles.headline}>
          <AppText style={[styles.centered, styles.creamText]} weight={PLAYFAIR_BOLD} type={TWENTY_FOUR} color={WHITE}>
            Let Your First Message Create the Magic.
          </AppText>
          <AppText style={[styles.centered, styles.headlineSub]} type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE}>
            Where Every Conversation Begins with Mystery.
          </AppText>
        </View>

        {/* Packs: the selected one on the peach box (dark text), the others on the dark box; cream price tag on both */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.packList}>
          {products.map((item: any, index: number) => {
            const isSelected = select === index;
            return (
              <TouchableOpacity key={(item.productId || item.id).toString()} activeOpacity={0.9} onPress={() => setSelect(index)} style={styles.packTouch}>
                <ImageBackground source={isSelected ? crushPackPeach : crushPackDark} resizeMode="stretch" style={styles.pack}>
                  <AppText type={TWENTY_FOUR} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={isSelected ? styles.darkText : styles.accentText}>
                    {item.count}
                  </AppText>
                  <AppText type={THIRTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={isSelected ? styles.darkText : styles.creamText}>
                    Chats
                  </AppText>
                  <ImageBackground source={crushPriceTag} resizeMode="stretch" style={styles.priceTag}>
                    <AppText type={TWELVE} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.darkText}>
                      {item.perItemPrice} / Chat
                    </AppText>
                  </ImageBackground>
                </ImageBackground>
                {index === POPULAR_PACK_INDEX ? (
                  <ImageBackground source={homeChipCream} resizeMode="stretch" style={styles.popularTag}>
                    <AppText type={TWELVE} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.darkText}>
                      Popular
                    </AppText>
                  </ImageBackground>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* What a chat is and how it is used */}
        <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={styles.howCard}>
          <AppText type={EIGHTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.creamText}>
            How chats work
          </AppText>
          {HOW_IT_WORKS.map((line, index) => (
            <View key={index} style={styles.howRow}>
              <View style={styles.howDot}>
                <AppText type={TWELVE} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.darkText}>
                  {index + 1}
                </AppText>
              </View>
              <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.howText}>
                {line(selectedPack?.count || 5)}
              </AppText>
            </View>
          ))}
        </ImageBackground>
      </ScrollView>

      {/* Close: stays at the top-right while the page scrolls */}
      <TouchableOpacity
        onPress={() => NavigationService.goBack()}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        style={[styles.closeButton, { top: insets.top + metrics.hp1 }]}
      >
        <FastImage source={profileCloseIcon} resizeMode="contain" style={styles.closeIcon} />
      </TouchableOpacity>

      <ImageBackground source={bottomLayerShort} resizeMode="stretch" style={[styles.bottomLayer, { paddingBottom: insets.bottom + metrics.hp2 }]}>
        <FrameButton
          label={`Get ${selectedPack?.count || ""} chats for ${selectedPack?.displayPrice || ""}`}
          active
          onPress={startPurchase}
          loading={!!processing}
          disabled={!!processing || products.length === 0}
        />
      </ImageBackground>

      <PaymentStatusModal
        visible={verify.visible}
        stage={verify.stage}
        error={verify.error}
        transactionId={verify.transactionId}
        successMessage="Your payment has been completed successfully. Crush Notes have been added to your account."
        errorFallback="We couldn't verify your purchase right now. Please try again."
        onClose={(stage) => {
          verify.close();
          if (stage === "success") NavigationService.goBack();
        }}
      />
    </AppSafeAreaView>
  );
};

export default CrushNotePurchase;

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: metrics.hp16,
  },
  hero: {
    height: HERO_HEIGHT,
    width: "100%",
  },
  heroFade: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: HERO_HEIGHT * 0.35,
  },
  closeButton: {
    position: "absolute",
    right: metrics.hp2,
    zIndex: 10,
  },
  closeIcon: {
    height: metrics.hp4,
    width: metrics.hp4,
  },
  headline: {
    paddingHorizontal: metrics.hp3,
    marginTop: -metrics.hp2,
  },
  centered: {
    textAlign: "center",
  },
  creamText: {
    color: CREAM,
  },
  darkText: {
    color: DARK_TEXT,
  },
  accentText: {
    color: ACCENT,
  },
  headlineSub: {
    color: MUTED,
    marginTop: metrics.hp0_8,
  },
  packList: {
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp3,
    paddingBottom: metrics.hp1,
    gap: PACK_GAP,
  },
  packTouch: {
    paddingTop: metrics.hp1,
    // Room for the price tag hanging below the box (the sideways list clips anything outside it)
    paddingBottom: PRICE_TAG_HEIGHT / 2,
  },
  pack: {
    width: PACK_WIDTH,
    height: metrics.hp18,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: metrics.hp1,
  },
  priceTag: {
    position: "absolute",
    // Sits on the box's bottom edge, half of it hanging below
    bottom: -PRICE_TAG_HEIGHT / 2,
    height: PRICE_TAG_HEIGHT,
    paddingHorizontal: metrics.hp1_5,
    alignItems: "center",
    justifyContent: "center",
  },
  popularTag: {
    position: "absolute",
    top: 0,
    alignSelf: "center",
    height: metrics.hp2_7,
    paddingHorizontal: metrics.hp1_5,
    alignItems: "center",
    justifyContent: "center",
  },
  howCard: {
    marginHorizontal: metrics.hp2,
    marginTop: metrics.hp2,
    paddingHorizontal: metrics.hp2,
    paddingVertical: metrics.hp2,
    gap: metrics.hp1_2,
  },
  howRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  howDot: {
    height: metrics.hp2_5,
    width: metrics.hp2_5,
    borderRadius: metrics.hp50,
    backgroundColor: ACCENT,
    alignItems: "center",
    justifyContent: "center",
    marginRight: metrics.hp1_2,
  },
  howText: {
    flex: 1,
    color: MUTED,
    lineHeight: 19,
  },
  bottomLayer: {
    position: "absolute",
    bottom: 0,
    width: "100%",
    paddingTop: metrics.hp5,
  },
});
