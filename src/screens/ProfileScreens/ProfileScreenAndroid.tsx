import React, { useCallback, useRef, useState } from "react";
import { ImageBackground, Modal, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import FastImage from "react-native-fast-image";
import { useIsFocused } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { AppText, FIFTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, PACIFICO_REGULAR, PLAYFAIR_BOLD, THIRTEEN, TWENTY, TWENTY_FOUR, WHITE } from "../../common/AppText";
import metrics from "../../assets/Metrics";
import {
  bioQuote,
  chatBackIcon,
  dobIcon,
  dummyfemaleProfile,
  dummyMaleProfile,
  editProfileButtonBg,
  heightIconWhiteNew,
  homeChipDark,
  homeHeaderBg,
  locationIconWhiteNew,
  profileSectionBg,
  profileSettingsIcon,
  pronounIcon,
  sexualityIcon,
  tabUnderline,
  verifiedBadgeIcon,
  verifyPillBg,
} from "../../helper/ImageAssets";
import { editProfile } from "../../actions/authActions";
import PhotoEditorModal from "../../components/PhotoEditor/PhotoEditorModal";
import FrameButton from "../../components/Onboarding/FrameButton";
import PortraitAvatar from "../../common/PortraitAvatar";
import { useFaceVerification } from "../../hooks/useFaceVerification";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_EDIT_PROFILE_SCREEN, NAVIGATION_SETTING_SCREEN } from "../../navigation/routes";
import { capitalizeFirstLetter } from "../../utils/profile";
import ProfilePhotosTab from "./profile/components/ProfilePhotosTab";
import FullScreenImage from "../HomeScreens/FullScreenImage";
import TurnOnTab from "./profile/components/TurnOnTab";
import EditBioModal from "./profile/components/EditBioModal";
import ProfileVerifyModal from "./profile/components/ProfileVerifyModal";
import { hasPaidSubscription } from "../../utils/profile";
import { usePublishToggle } from "./profile/hooks/usePublishToggle";
import { useProfilePhotos } from "./profile/hooks/useProfilePhotos";
import { useTurnOnSelection } from "./profile/hooks/useTurnOnSelection";
import { TOP_BAR_CONTENT_SHIFT, TOP_BAR_HEIGHT, TOP_BAR_PADDING_BOTTOM } from "../HomeScreens/home/components/HomeFilterTabs";
import { useTabBarSpace } from "../../common/CustomTabBarAndroid";
import StatusBarBackdrop from "../../common/StatusBarBackdrop";

const CREAM = "#F2EDE7";
const MUTED = "#8A8789";
const GOLD = "#E2B865";
const SCREEN_COLOR = "#212123";
const BIO_PLACEHOLDER = "Write something about yourself...";

type ProfileTab = "Bio" | "Photos" | "Turn-Ons";
const TABS: ProfileTab[] = ["Bio", "Photos", "Turn-Ons"];

// Height of the bottom tab bar that is drawn over the screen (see CustomTabBarAndroid)

/** Pill with an icon and a value (gender, city, height, orientation), on the same pill artwork as the Home turn-ons */
const InfoPill = ({ icon, text }: { icon: any; text: string }) => (
  <ImageBackground source={homeChipDark} resizeMode="stretch" style={styles.pill}>
    <FastImage source={icon} resizeMode="contain" tintColor={CREAM} style={styles.pillIcon} />
    <AppText type={THIRTEEN} weight={OUTFIT_MEDIUM} color={WHITE} numberOfLines={1} style={[styles.creamText, styles.shrink]}>
      {text}
    </AppText>
  </ImageBackground>
);

/** Bio | Photos | Turn-Ons, in Pacifico; the selected one is cream with the hand-drawn line under it */
const ProfileTabs = ({ selected, onSelect }: { selected: ProfileTab; onSelect: (tab: ProfileTab) => void }) => (
  <View style={styles.tabsRow}>
    {TABS.map((tab) => {
      const active = selected === tab;
      return (
        <TouchableOpacity key={tab} activeOpacity={0.8} onPress={() => onSelect(tab)} style={styles.tab}>
          <AppText type={TWENTY} weight={PACIFICO_REGULAR} color={WHITE} style={{ color: active ? CREAM : MUTED }}>
            {tab}
          </AppText>
          {active ? (
            <FastImage source={tabUnderline} resizeMode="stretch" style={styles.tabUnderline} />
          ) : (
            <View style={styles.tabUnderline} />
          )}
        </TouchableOpacity>
      );
    })}
  </View>
);

/**
 * My profile. `inTab`: shown as the Profile bottom tab (no back button, the publish button sits above the tab bar).
 * The tabs stick under the header while the page scrolls.
 */
const ProfileScreenAndroid = ({ inTab = false }: { inTab?: boolean }) => {
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  // The bottom tab bar's height (with the phone's gesture bar), so the Publish button sits just above it
  const tabBarSpace = useTabBarSpace();
  const isFocused = useIsFocused();
  const userData = useSelector((state: any) => state.auth.userData);
  const turnOnData = useSelector((state: any) => state?.auth?.turnOnData);

  const [selectedTab, setSelectedTab] = useState<ProfileTab>("Bio");
  // Tabs pinned under the header once the page has scrolled past them. The pinned copy lives outside the
  // ScrollView: a ScrollView sticky header doesn't receive taps on Android once it is stuck.
  const tabsOffsetRef = useRef(0);
  const tabsPinnedRef = useRef(false);
  const [tabsPinned, setTabsPinned] = useState(false);
  const onPageScroll = useCallback((event: any) => {
    const pinned = event.nativeEvent.contentOffset.y >= tabsOffsetRef.current;
    if (pinned !== tabsPinnedRef.current) {
      tabsPinnedRef.current = pinned;
      setTabsPinned(pinned);
    }
  }, []);
  const [bioModalVisible, setBioModalVisible] = useState(false);
  const [verifyVisible, setVerifyVisible] = useState(false);
  // A photo opened full screen from the Photos tab (index into the photos), null when closed
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  const publish = usePublishToggle(userData);
  // Men without a publish plan get "Get Subscription" (opens the plans); it uses the same look as "Publish Profile"
  const publishHighlighted = publish.isHidden || publish.needsSubscription;
  const publishLabel = publish.isHidden ? "Publish Profile" : publish.needsSubscription ? "Get Subscription" : "Hide Profile";
  const photos = useProfilePhotos(userData?.gallery, userData?.gender);
  const turnOns = useTurnOnSelection(userData?.turnOns, isFocused);
  const faceVerification = useFaceVerification();
  const { reset: resetFaceVerification } = faceVerification;

  const openVerify = useCallback(() => {
    resetFaceVerification();
    setVerifyVisible(true);
  }, [resetFaceVerification]);

  const saveBio = (bio: string) => {
    dispatch(editProfile({ bio }, false));
    setBioModalVisible(false);
  };

  const avatarUrl: string | undefined = userData?.gallery?.[0]?.url;
  // Offered while not verified and the profile is published. A man also needs a paid subscription; without one the
  // button stays hidden even when his profile is published.
  const isMale = userData?.gender === "male";
  const showVerify = !userData?.faceVerified && !publish.isHidden && (!isMale || hasPaidSubscription(userData));

  return (
    <AppSafeAreaView color={SCREEN_COLOR}>
      {/* Header: "My Profile", Verify and settings, on the same wavy bar (and height) as Home */}
      <ImageBackground
        source={homeHeaderBg}
        resizeMode="stretch"
        style={[styles.header, { height: insets.top + TOP_BAR_HEIGHT, paddingTop: insets.top + metrics.hp1 + TOP_BAR_CONTENT_SHIFT }]}
      >
        <StatusBarBackdrop />
        {inTab ? null : (
          <TouchableOpacity onPress={() => NavigationService.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={styles.backButton}>
            <FastImage source={chatBackIcon} resizeMode="contain" style={styles.backIcon} />
          </TouchableOpacity>
        )}
        <AppText type={TWENTY_FOUR} weight={PLAYFAIR_BOLD} color={WHITE} numberOfLines={1} style={styles.headerTitle}>
          My Profile
        </AppText>
        {showVerify ? (
          <TouchableOpacity activeOpacity={0.8} onPress={openVerify} style={styles.verifyTouch}>
            <ImageBackground source={verifyPillBg} resizeMode="stretch" style={styles.verifyButton}>
              <FastImage source={verifiedBadgeIcon} resizeMode="contain" style={styles.verifyIcon} />
              <AppText type={THIRTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.goldText}>
                Verify
              </AppText>
            </ImageBackground>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity onPress={() => NavigationService.navigate(NAVIGATION_SETTING_SCREEN)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <FastImage source={profileSettingsIcon} resizeMode="contain" style={styles.settingIcon} />
        </TouchableOpacity>
      </ImageBackground>

      <ScrollView
        showsVerticalScrollIndicator={false}
        onScroll={onPageScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: tabBarSpace + metrics.hp12 }]}
      >
        {/* Photo, name, age, pills and Edit profile */}
        <ImageBackground source={profileSectionBg} resizeMode="cover" style={styles.profileSection}>
          <View style={styles.identityRow}>
            <PortraitAvatar
              source={avatarUrl ? { uri: avatarUrl } : userData?.gender === "male" ? dummyMaleProfile : dummyfemaleProfile}
              style={styles.avatar}
            />
            <View style={styles.identityText}>
              <View style={styles.row}>
                <AppText type={TWENTY} weight={PLAYFAIR_BOLD} color={WHITE} numberOfLines={1} style={[styles.creamText, styles.shrink]}>
                  {userData?.username || userData?.name}
                </AppText>
                {userData?.faceVerified ? (
                  <FastImage source={verifiedBadgeIcon} resizeMode="contain" style={styles.nameBadge} />
                ) : null}
              </View>
              {userData?.age ? (
                <View style={[styles.row, styles.ageRow]}>
                  <FastImage source={dobIcon} resizeMode="contain" tintColor={CREAM} style={styles.ageIcon} />
                  <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.creamText}>
                    {userData.age} years
                  </AppText>
                </View>
              ) : null}
            </View>
          </View>

          <View style={styles.pills}>
            {userData?.gender ? <InfoPill icon={pronounIcon} text={capitalizeFirstLetter(userData.gender)} /> : null}
            {userData?.city ? <InfoPill icon={locationIconWhiteNew} text={capitalizeFirstLetter(userData.city)} /> : null}
            {userData?.height ? <InfoPill icon={heightIconWhiteNew} text={`${userData.height} ft`} /> : null}
            {userData?.sexualOrientation ? (
              <InfoPill icon={sexualityIcon} text={capitalizeFirstLetter(userData.sexualOrientation)} />
            ) : null}
          </View>

          <TouchableOpacity activeOpacity={0.8} onPress={() => NavigationService.navigate(NAVIGATION_EDIT_PROFILE_SCREEN)} style={styles.editTouch}>
            <ImageBackground source={editProfileButtonBg} resizeMode="stretch" style={styles.editButton}>
              <AppText type={FIFTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.editText}>
                Edit profile
              </AppText>
            </ImageBackground>
          </TouchableOpacity>
        </ImageBackground>

        <View onLayout={(event) => { tabsOffsetRef.current = event.nativeEvent.layout.y; }}>
          <ProfileTabs selected={selectedTab} onSelect={setSelectedTab} />
        </View>

        <View style={styles.tabContent}>
          {selectedTab === "Bio" ? (
            <TouchableOpacity activeOpacity={0.8} onPress={() => setBioModalVisible(true)} style={styles.bio}>
              <FastImage source={bioQuote} resizeMode="contain" style={styles.quote} />
              <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={userData?.bio ? styles.bioText : styles.bioPlaceholder}>
                {userData?.bio ? userData.bio : BIO_PLACEHOLDER}
              </AppText>
            </TouchableOpacity>
          ) : null}
          {selectedTab === "Photos" ? (
            <ProfilePhotosTab
              photos={photos.photos}
              canAddMore={photos.canAddMore}
              onUpload={() => photos.pickAndEdit()}
              onDelete={photos.deletePhoto}
              onOpen={setViewerIndex}
            />
          ) : null}
          {selectedTab === "Turn-Ons" ? (
            <TurnOnTab turnOns={turnOnData} selectedIds={turnOns.selectedIds} onToggle={turnOns.toggle} />
          ) : null}
        </View>
      </ScrollView>

      {/* The tabs pinned under the header while the page is scrolled past them */}
      {tabsPinned ? (
        <View style={[styles.pinnedTabs, { top: insets.top + TOP_BAR_HEIGHT }]}>
          <ProfileTabs selected={selectedTab} onSelect={setSelectedTab} />
        </View>
      ) : null}

      {/* Publish / hide: kept from the previous design (the new one doesn't show it), above the bottom tab bar */}
      <View style={[styles.publishBar, inTab && { bottom: tabBarSpace + metrics.hp1 }]}>
        <FrameButton label={publishLabel} active={publishHighlighted} onPress={publish.onPress} />
      </View>

      <ProfileVerifyModal
        visible={verifyVisible}
        stage={faceVerification.stage}
        error={faceVerification.error}
        onStart={faceVerification.start}
        onClose={() => setVerifyVisible(false)}
      />
      <EditBioModal
        visible={bioModalVisible}
        initialBio={userData?.bio || ""}
        onClose={() => setBioModalVisible(false)}
        onSave={saveBio}
      />
      {photos.editorVisible && <PhotoEditorModal {...photos.editorProps} />}
      {/* Full-screen photo viewer (swipe between my photos) */}
      <Modal
        animationType="fade"
        transparent
        statusBarTranslucent
        visible={viewerIndex !== null}
        onRequestClose={() => setViewerIndex(null)}
      >
        {viewerIndex !== null ? (
          <FullScreenImage
            // Same order as the grid, so the tapped photo opens first
            gallaryData={photos.photos.map((photo) => ({ url: photo.image }))}
            setFullImage={(open: boolean) => { if (!open) setViewerIndex(null); }}
            initialIndex={viewerIndex}
          />
        ) : null}
      </Modal>
    </AppSafeAreaView>
  );
};

export default ProfileScreenAndroid;

/** The Profile bottom tab */
export const ProfileTabScreen = () => <ProfileScreenAndroid inTab />;

const styles = StyleSheet.create({
  creamText: {
    color: CREAM,
  },
  goldText: {
    color: GOLD,
  },
  shrink: {
    flexShrink: 1,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: metrics.hp2,
    // The content sits a little lower, closer to the wavy edge (same as Home and Chats). One hp less again than the
    // other headers: the content row is then hp5 instead of hp4, enough for a whole line of the 24pt Playfair title
    // (in hp4 the "y" of "My Profile" was cut off at the bottom). The bar itself keeps the same height.
    paddingBottom: TOP_BAR_PADDING_BOTTOM - TOP_BAR_CONTENT_SHIFT - metrics.hp1,
    zIndex: 5,
  },
  backButton: {
    marginRight: metrics.hp1_5,
  },
  backIcon: {
    height: metrics.hp3,
    width: metrics.hp3,
  },
  headerTitle: {
    flex: 1,
    color: CREAM,
  },
  verifyTouch: {
    marginRight: metrics.hp1_5,
  },
  verifyButton: {
    flexDirection: "row",
    alignItems: "center",
    height: metrics.hp4,
    paddingHorizontal: metrics.hp1_5,
  },
  verifyIcon: {
    height: metrics.hp2_3,
    width: metrics.hp2_3,
    marginRight: metrics.hp0_7,
  },
  settingIcon: {
    height: metrics.hp3_5,
    width: metrics.hp3_5,
  },
  scrollContent: {
    paddingBottom: metrics.hp22,
  },
  profileSection: {
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp2_5,
    paddingBottom: metrics.hp2_5,
  },
  identityRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    height: metrics.hp11,
    width: metrics.hp11,
    borderRadius: metrics.hp50,
    borderWidth: 1.5,
    borderColor: "#8A6F66",
  },
  identityText: {
    flex: 1,
    marginLeft: metrics.hp2,
  },
  nameBadge: {
    height: metrics.hp3,
    width: metrics.hp3,
    marginLeft: metrics.hp1,
  },
  ageRow: {
    marginTop: metrics.hp0_8,
  },
  ageIcon: {
    height: metrics.hp2,
    width: metrics.hp2,
    marginRight: metrics.hp0_8,
  },
  pills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: metrics.hp1,
    marginTop: metrics.hp2_5,
  },
  pill: {
    maxWidth: "100%",
    height: metrics.hp5,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: metrics.hp2,
  },
  pillIcon: {
    height: metrics.hp1_8,
    width: metrics.hp1_8,
    marginRight: metrics.hp0_8,
  },
  editTouch: {
    alignSelf: "center",
    marginTop: metrics.hp2_5,
  },
  editButton: {
    height: metrics.hp5_5,
    paddingHorizontal: metrics.hp4,
    alignItems: "center",
    justifyContent: "center",
  },
  editText: {
    color: "#1A1A1A",
  },
  pinnedTabs: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 4,
  },
  tabsRow: {
    flexDirection: "row",
    backgroundColor: SCREEN_COLOR,
    paddingTop: metrics.hp1_5,
  },
  tab: {
    flex: 1,
    alignItems: "center",
  },
  tabUnderline: {
    width: "85%",
    height: metrics.hp0_5,
    marginTop: metrics.hp0_5,
  },
  tabContent: {
    paddingTop: metrics.hp1,
  },
  bio: {
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp2,
  },
  quote: {
    height: metrics.hp3,
    width: metrics.hp3,
  },
  bioText: {
    color: CREAM,
    marginTop: metrics.hp1_5,
    lineHeight: 24,
  },
  bioPlaceholder: {
    color: MUTED,
    marginTop: metrics.hp1_5,
    lineHeight: 24,
  },
  publishBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: metrics.hp2,
  },
});
