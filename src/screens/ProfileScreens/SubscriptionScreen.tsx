import React, { useState } from "react";
import { ImageBackground, Platform, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openWebPage, PARPPLE_LINKS } from "./WebPageScreen";
import FastImage from "react-native-fast-image";
import LinearGradient from "react-native-linear-gradient";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { AppText, FIFTEEN, FORTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, PLAYFAIR_BOLD, SIXTEEN, THIRTEEN, TWELVE, TWENTY, TWENTY_FOUR, WHITE } from "../../common/AppText";
import metrics from "../../assets/Metrics";
import FrameButton from "../../components/Onboarding/FrameButton";
import { Screen } from "../../theme/dimens";
import { benifitsIconNew, bottomLayerShort, chatUnreadBg, editProfileButtonBg, homeChipCream, profileCloseIcon, subscriptionHero } from "../../helper/ImageAssets";
import NavigationService from "../../navigation/NavigationService";
import PaymentStatusModal from "../../components/Payment/PaymentStatusModal";
import { useSubscriptionPurchase } from "./subscription/useSubscriptionPurchase";
import { logCustomEvent } from "../../services/analyticsService";
import { useSelector } from "react-redux";
import { ONE_DAY_PASS_SKU } from "./subscription/pricing";
import { canBuyDayPass, dayPassTimeLeft } from "../../utils/profile";
import { useOneDayPassEnabled } from "../../appConfig/appConfig";

const BENEFITS = [
  { title: "Unlimites Likes", description: "Unlimited freedom to like and connect" },
  { title: "Priority Likes", description: "Your likes are shown first to increase match chances." },
  { title: "Verified Profiles", description: "Get instantly match with the verified profiles with real connections." },
  { title: "See Who Likes You", description: "Instantly view and match with interested\nprofiles." },
  { title: "Who Viewed You", description: "See who’s interested in you." },
];

// "Most Popular" sits on the second subscription (the 1 Day Pass above them isn't counted)
const POPULAR_SUBSCRIPTION_INDEX = 1;

const CREAM = "#F2EDE7";
const MUTED = "#A9A6A8";
const DARK_TEXT = "#1A1A1A";
const ACCENT = "#E6B7A8";
const SCREEN_COLOR = "#212123";
/** The top picture is 1170 x 780 */
const HERO_HEIGHT = Screen.Width * (780 / 1170);

// App Store guideline 3.1.2(c): auto-renewing subscriptions must show working Privacy Policy and Terms of Use links in the app
const SUBSCRIPTION_TITLE = "Parpple Publish";

const SubscriptionScreen = ({ route }: any) => {
  const insets = useSafeAreaInsets();
  const selectedTier = route?.params?.comming?.title ?? "Silver";
  // Picked by id: the pass card comes and goes above the subscriptions, so an index would point at the wrong plan
  // Opened from Home's 1 Day Pass ticket: starts on the pass (falls back to the first subscription if it isn't offered)
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(route?.params?.selectPlanId ?? null);
  const userData = useSelector((state: any) => state?.auth?.userData);
  // The admin can hide the pass offer (CMS → App settings → Plans)
  const dayPassEnabled = useOneDayPassEnabled();

  const { plans, dayPassPrice, dayPassAvailable, loading, processing, startPurchase, verify } = useSubscriptionPurchase();

  const subscriptionPlans = plans.filter((plan) => plan.tier === selectedTier).sort((a, b) => a.periodOrder - b.periodOrder);
  // 1 Day Pass: ₹99 once, 24 hours, no renewal. Offered only when no paid plan or pass is active (same perks; a second
  // pass doesn't add the time left). While a pass runs, the time left is shown instead.
  const passTimeLeft = dayPassTimeLeft(userData);
  // Only when the admin shows it and once the store has returned the product, so the card always works when tapped
  const showDayPass = dayPassEnabled && dayPassAvailable && canBuyDayPass(userData);
  const dayPassPlan = {
    id: ONE_DAY_PASS_SKU,
    planOf: "1 Day Pass",
    displayPrice: dayPassPrice,
    amount: "24 hours · No auto-renewal",
    ofPu: "",
    isOneDayPass: true,
  };
  const tierPlans: any[] = showDayPass ? [dayPassPlan, ...subscriptionPlans] : subscriptionPlans;
  // Starts on the first subscription, not on the pass
  const selectedPlan: any = tierPlans.find((plan) => plan.id === selectedPlanId) ?? subscriptionPlans[0] ?? tierPlans[0];
  const passSelected = !!selectedPlan?.isOneDayPass;

  const onBuyPress = () => {
    // The 1 Day Pass is counted on its own, not as a subscription
    logCustomEvent('purchase_click', { type: passSelected ? 'day_pass' : 'subscription', tier: String(selectedTier), product_id: String(selectedPlan?.id ?? '') });
    startPurchase(selectedPlan);
  };

  // Close button: stays at the top-right while the page scrolls
  const closeButton = (
    <TouchableOpacity
      onPress={() => NavigationService.goBack()}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      style={[styles.closeButton, { top: insets.top + metrics.hp1 }]}
    >
      <FastImage source={profileCloseIcon} resizeMode="contain" style={styles.closeIcon} />
    </TouchableOpacity>
  );

  // Top picture, fading into the screen colour at the bottom
  const hero = (
    <View style={styles.hero}>
      <FastImage source={subscriptionHero} resizeMode="cover" style={StyleSheet.absoluteFill} />
      <LinearGradient colors={["#21212300", SCREEN_COLOR]} style={styles.heroFade} />
    </View>
  );

  if (loading) {
    return <AppSafeAreaView color={SCREEN_COLOR}>{hero}{closeButton}</AppSafeAreaView>;
  }

  return (
    <AppSafeAreaView color={SCREEN_COLOR}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {hero}
        <View style={styles.headline}>
          <AppText style={[styles.centered, styles.creamText]} weight={PLAYFAIR_BOLD} type={TWENTY_FOUR} color={WHITE}>
            Unlock the World Behind the Mask.
          </AppText>
          <AppText style={[styles.centered, styles.headlineSub]} type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE}>
            Your VIP Pass to Anonymous Attraction.
          </AppText>
        </View>

        <View style={styles.body}>
          {passTimeLeft ? (
            <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={styles.passActive}>
              <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.accentText}>
                1 Day Pass active
              </AppText>
              <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.mutedText}>
                Pass ends in {passTimeLeft}
              </AppText>
            </ImageBackground>
          ) : null}
          {/* Plans: the selected one is peach (dark text), the others on the dark box */}
          {tierPlans.map((plan) => {
            const selected = selectedPlan === plan;
            const textStyle = selected ? styles.darkText : styles.creamText;
            return (
              <TouchableOpacity key={plan.id} activeOpacity={0.9} onPress={() => setSelectedPlanId(plan.id)} style={styles.planTouch}>
                <ImageBackground source={selected ? editProfileButtonBg : chatUnreadBg} resizeMode="stretch" style={styles.planCard}>
                  <View style={styles.planLeft}>
                    <AppText type={FORTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={selected ? styles.darkMuted : styles.mutedText}>
                      {plan.planOf}
                    </AppText>
                    <AppText type={TWENTY} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={textStyle}>
                      {plan.displayPrice}
                    </AppText>
                  </View>
                  <AppText type={THIRTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={textStyle}>
                    {plan.amount} {plan.ofPu}
                  </AppText>
                </ImageBackground>
                {plan === subscriptionPlans[POPULAR_SUBSCRIPTION_INDEX] ? (
                  <ImageBackground source={homeChipCream} resizeMode="stretch" style={styles.popularTag}>
                    <AppText type={TWELVE} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.darkText}>
                      Most Popular
                    </AppText>
                  </ImageBackground>
                ) : null}
              </TouchableOpacity>
            );
          })}

          {/* Benefits, with a line on each side */}
          <View style={styles.benefitsHeader}>
            <View style={styles.benefitsLine} />
            <AppText type={SIXTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.benefitsTitle}>
              Benefits
            </AppText>
            <View style={styles.benefitsLine} />
          </View>
          {BENEFITS.map((benefit) => (
            <View key={benefit.title} style={styles.benefitRow}>
              <FastImage source={benifitsIconNew} resizeMode="contain" style={styles.benefitIcon} />
              <View style={styles.benefitText}>
                <AppText type={SIXTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} style={styles.creamText}>
                  {benefit.title}
                </AppText>
                <AppText type={THIRTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.benefitDescription}>
                  {benefit.description}
                </AppText>
              </View>
            </View>
          ))}

          <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={styles.legal}>
            <AppText style={[styles.centered, styles.legalText]} color={WHITE} type={TWELVE} weight={OUTFIT_REGULAR}>
              {passSelected
                ? "The 1 Day Pass is a one-time purchase for 24 hours of access from the moment you buy it. It doesn’t renew and you won’t be charged again."
                : "Your membership renews automatically for uninterrupted access. Cancel at least 24 hours before renewal. Manage your membership anytime in Account Settings."}
            </AppText>
            {Platform.OS === "ios" && (
              <>
                <AppText style={[styles.centered, styles.legalDetails]} color={WHITE} type={TWELVE} weight={OUTFIT_MEDIUM}>
                  {passSelected ? "Parpple 1 Day Pass" : SUBSCRIPTION_TITLE}
                  {selectedPlan ? ` · ${selectedPlan.planOf} · ${selectedPlan.displayPrice}` : ""}
                </AppText>
                <AppText style={[styles.centered, styles.legalLinks]} color={WHITE} type={TWELVE} weight={OUTFIT_MEDIUM}>
                  <AppText style={styles.legalLink} color={WHITE} type={TWELVE} weight={OUTFIT_MEDIUM} onPress={() => openWebPage(PARPPLE_LINKS.privacy)}>
                    Privacy Policy
                  </AppText>
                  <AppText style={styles.mutedText} color={WHITE} type={TWELVE} weight={OUTFIT_MEDIUM}>{"   |   "}</AppText>
                  <AppText style={styles.legalLink} color={WHITE} type={TWELVE} weight={OUTFIT_MEDIUM} onPress={() => openWebPage(PARPPLE_LINKS.terms)}>
                    Terms of Use (EULA)
                  </AppText>
                </AppText>
              </>
            )}
          </ImageBackground>
        </View>
      </ScrollView>

      {closeButton}
      <ImageBackground source={bottomLayerShort} resizeMode="stretch" style={[styles.bottomLayer, { paddingBottom: insets.bottom + metrics.hp2 }]}>
        <FrameButton
          label={`Get ${selectedPlan?.planOf || "Plan"} for ${selectedPlan?.displayPrice || ""}`}
          active
          onPress={onBuyPress}
          loading={!!processing}
          disabled={!!processing}
        />
      </ImageBackground>

      <PaymentStatusModal
        visible={verify.visible}
        stage={verify.stage}
        error={verify.error}
        transactionId={verify.transactionId}
        successMessage="Your payment has been completed successfully. Enjoy all the premium features without any interruption."
        errorFallback="We couldn’t verify your subscription right now. Please try again."
        onClose={(stage) => {
          verify.close();
          if (stage === "success") NavigationService.goBack();
        }}
      />
    </AppSafeAreaView>
  );
};

export default SubscriptionScreen;

const styles = StyleSheet.create({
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
  mutedText: {
    color: MUTED,
  },
  darkMuted: {
    color: "#4A3F3B",
  },
  headlineSub: {
    color: MUTED,
    marginTop: metrics.hp0_8,
  },
  body: {
    paddingHorizontal: metrics.hp2,
    marginTop: metrics.hp3,
  },
  scrollContent: {
    paddingBottom: metrics.hp16,
  },
  // "1 Day Pass active · Pass ends in 5h 12m", above the plans while a pass runs
  passActive: {
    alignItems: "center",
    paddingVertical: metrics.hp1_5,
    paddingHorizontal: metrics.hp2,
    marginBottom: metrics.hp2,
  },
  accentText: {
    color: ACCENT,
  },
  planTouch: {
    marginBottom: metrics.hp2,
  },
  planCard: {
    minHeight: metrics.hp9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: metrics.hp2_5,
    paddingVertical: metrics.hp1_5,
  },
  planLeft: {
    flex: 1,
    marginRight: metrics.hp1,
  },
  popularTag: {
    position: "absolute",
    right: metrics.hp2,
    top: -metrics.hp1_5,
    height: metrics.hp3,
    paddingHorizontal: metrics.hp1_5,
    alignItems: "center",
    justifyContent: "center",
  },
  benefitsHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: metrics.hp2,
  },
  benefitsLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#FFFFFF26",
  },
  benefitsTitle: {
    color: ACCENT,
    marginHorizontal: metrics.hp1_5,
  },
  benefitRow: {
    marginTop: metrics.hp2,
    flexDirection: "row",
    alignItems: "flex-start",
  },
  benefitIcon: {
    height: metrics.hp3,
    width: metrics.hp3,
    marginTop: 2,
  },
  benefitText: {
    flex: 1,
    marginLeft: metrics.hp1_5,
  },
  benefitDescription: {
    color: MUTED,
    marginTop: metrics.hp0_3,
    lineHeight: 19,
  },
  legal: {
    marginTop: metrics.hp3,
    paddingVertical: metrics.hp2,
    paddingHorizontal: metrics.hp2,
    alignItems: "center",
  },
  legalText: {
    color: MUTED,
    lineHeight: 18,
  },
  legalDetails: {
    color: CREAM,
    marginTop: metrics.hp1,
  },
  legalLinks: {
    marginTop: metrics.hp0_5,
  },
  legalLink: {
    color: ACCENT,
    textDecorationLine: "underline",
  },
  bottomLayer: {
    position: "absolute",
    bottom: 0,
    width: "100%",
    paddingTop: metrics.hp5,
  },
});
