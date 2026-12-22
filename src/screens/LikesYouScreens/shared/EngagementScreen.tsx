import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, ImageBackground, Modal, StyleSheet, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { useDispatch, useSelector } from "react-redux";
import { removeIncomingProfile } from "../../../slices/loginServices/authSlice";
import metrics from "../../../assets/Metrics";
import { newColor } from "../../../theme/colors";
import { homeCheckerBackground } from "../../../helper/ImageAssets";
import { AppSafeAreaView } from "../../../common/AppSafeAreaView";
import { LikeDislikeOverlays } from "../../../common/LikeDislikeOverlays";
import ScrollToTopButton from "../../../common/ScrollToTopButton";
import { useTabBarInset } from '../../../common/CustomTabBarAndroid';
import ProfileActionsSheet, { MenuAnchor, ProfileActionsSheetHandle } from "../../../components/ProfileCard/ProfileActionsSheet";
import ProfileListCard from "../../../components/ProfileCard/ProfileListCard";
import { useFaceVerification } from "../../../hooks/useFaceVerification";
import { useMatchSocket } from "../../../hooks/useMatchSocket";
import { useProfileModals } from "../../../hooks/useProfileModals";
import { useScrollToTopButton } from "../../../hooks/useScrollToTopButton";
import { useSwipeActions } from "../../../hooks/useSwipeActions";
import { useSwipeCounters } from "../../../hooks/useSwipeCounters";
import { arePhotosBlurred, areProfilesLocked, hasPaidSubscription, isIncomingListLocked, isPublishLockedNew } from "../../../utils/profile";
import NavigationService from "../../../navigation/NavigationService";
import { NAVIGATION_SUBSCRIPTION_SCREEN } from "../../../navigation/routes";
import MatchScreen from "../../HomeScreens/MatchScreen";
import ViewProfileAndroid from "../../HomeScreens/ViewProfileAndroid";
import CrushNotesSender from "../../HomeScreens/CrushNotesSender";
import FullScreenImage from "../../HomeScreens/FullScreenImage";
import { EngagementConfig } from "./engagementConfig";
import EngagementTabs from "./EngagementTabs";
import EngagementPaywall from "./EngagementPaywall";
import EngagementLockedEmpty from "./EngagementLockedEmpty";
import EngagementLockedList from "./EngagementLockedList";
import EngagementPremiumLock from "./EngagementPremiumLock";
import LikeLimitModal from "../../HomeScreens/home/components/LikeLimitModal";

// Cards start right under the header, as on Home
const LIST_TOP_PADDING = metrics.hp0_5;
const NO_PROFILES: any[] = [];

const keyExtractor = (item: any, index: number) => item?._id ?? `profile-${index}`;
const swipedIdOf = (item: any) => item.userId;

/**
 * A two-tab list of profiles ("people who liked you" / "people you liked", or the same for
 * views) with the full discovery toolkit: like, dislike, crush note, preview, live matches.
 * The Likes and Views screens are this component with a different `config`.
 */
const EngagementScreen = ({ config }: { config: EngagementConfig }) => {
  const dispatch = useDispatch();
  const isFocused = useIsFocused();
  // The tab bar over the list's end is taller by the system navigation bar (3-button navigation)
  const tabBarInset = useTabBarInset();
  const userData = useSelector((state: any) => state.auth.userData);
  const turnOnData = useSelector((state: any) => state?.auth?.turnOnData);
  const firstTabData = useSelector(config.selectors[0]) ?? NO_PROFILES;
  const secondTabData = useSelector(config.selectors[1]) ?? NO_PROFILES;

  const [selectedTab, setSelectedTab] = useState(config.tabs[0].key);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [verifyVisible, setVerifyVisible] = useState(false);

  const actionsSheetRef = useRef<ProfileActionsSheetHandle>(null);
  const modals = useProfileModals(userData);
  const faceVerification = useFaceVerification();
  const { reset: resetFaceVerification } = faceVerification;
  const scrollTop = useScrollToTopButton();
  const match = useMatchSocket(userData?._id, isFocused);

  // Refresh both lists whenever the screen gains focus
  useEffect(() => {
    if (!isFocused) return;
    config.refresh().forEach((action) => dispatch(action));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused, dispatch]);

  const { remainingSwipesRef, consumeSwipe } = useSwipeCounters(userData);

  // Switching tabs: the new tab's list starts at the top, so the back-to-top button goes away with the old one
  const { reset: resetScrollTop } = scrollTop;
  const onSelectTab = useCallback(
    (tabKey: string) => {
      if (tabKey === selectedTab) return;
      resetScrollTop();
      setSelectedTab(tabKey);
    },
    [selectedTab, resetScrollTop]
  );

  const removeProfile = useCallback(
    (profileId: string) => {
      setHiddenIds((previous) => new Set(previous).add(profileId));
      // Also drop it from the store so the bottom-tab count updates right away (first tab only: that is the badge list)
      if (selectedTab === config.tabs[0].key) {
        dispatch(removeIncomingProfile({ listKey: config.incomingListKey, profileId }));
      }
    },
    [dispatch, selectedTab, config.tabs, config.incomingListKey]
  );
  const openVerify = useCallback(() => {
    resetFaceVerification();
    setVerifyVisible(true);
  }, [resetFaceVerification]);
  const openProfileActions = useCallback((profile: any, anchor?: MenuAnchor) => actionsSheetRef.current?.open(profile, anchor), []);
  const removeBlockedProfile = useCallback((profile: any) => removeProfile(profile._id), [removeProfile]);
  const closeVerify = useCallback(() => setVerifyVisible(false), []);

  const { like, dislike, crushNoteSent, animation } = useSwipeActions({
    userData,
    remainingSwipesRef,
    consumeSwipe,
    removeProfile,
    onActionStart: modals.closePreview,
    swipedIdOf,
    crushNoteAlsoLikes: true,
    onVerifyForMoreLikes: openVerify,
  });

  const isSecondTab = selectedTab === config.tabs[1].key;
  const profiles = useMemo(() => {
    const source = isSecondTab ? secondTabData : firstTabData;
    return source.filter((profile: any) => !hiddenIds.has(profile._id));
  }, [isSecondTab, firstTabData, secondTabData, hiddenIds]);

  // Same as Home: men without a subscription see blurred photos; locked (lock icon) only while their profile is hidden
  // "Liked You" / "Viewed You" (first tab): a man without a subscription sees these profiles blurred and locked, and
  // every action on them (like, dislike, crush note) leads to the subscription instead. The profile itself can still be
  // opened, and stays blurred and locked inside too.
  const incomingLocked = !isSecondTab && isIncomingListLocked(userData);
  const isLocked = incomingLocked || areProfilesLocked(userData);
  const isBlurred = incomingLocked || arePhotosBlurred(userData);
  const isWoman = userData?.gender === "female";
  // A man with a published profile but no subscription
  const showLockedEmpty = userData?.gender === "male" && userData?.isPublish !== false && !hasPaidSubscription(userData);
  // ...and "Viewed You" with visitors shows them hidden (blurred rows + a button to the subscription)
  const showLockedList = showLockedEmpty && !isSecondTab && !!config.lockedList && profiles.length > 0;
  const cardActions = isSecondTab ? config.secondTabActions : { dislike: true, like: true };
  const goToSubscription = useCallback(() => NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN), []);
  const { closePreview } = modals;
  const leavePreviewForSubscription = useCallback(() => {
    closePreview();
    goToSubscription();
  }, [closePreview, goToSubscription]);
  const onCardLike = incomingLocked ? goToSubscription : like;
  const onCardCrushNote = incomingLocked ? goToSubscription : modals.openCrushNote;


  const renderItem = useCallback(
    ({ item }: any) => (
      <ProfileListCard
        item={item}
        photoField="profilePicture"
        turnOnData={turnOnData}
        showDislike={cardActions.dislike}
        showLike={cardActions.like}
        isLocked={isLocked}
        isBlurred={isBlurred}
        onLike={onCardLike}
        onDislike={dislike}
        onOpenPreview={modals.openPreview}
        onCrushNote={onCardCrushNote}
        onOpenGallery={modals.openGallery}
        onOpenActions={openProfileActions}
      />
    ),
    [isLocked, isBlurred, turnOnData, cardActions.dislike, cardActions.like, onCardLike, dislike, modals.openPreview, onCardCrushNote, modals.openGallery, openProfileActions]
  );

  // Hooks above must always run; only now can we swap the whole screen for the paywall
  // The paywall only for a hidden male profile; men on a free plan see the list with blurred photos
  // A hidden profile without a subscription gets the "Unlock with premium" screen under the tabs (below); a hidden
  // profile with a subscription keeps the old full-screen paywall
  const showPremiumLock = isPublishLockedNew(userData) && !hasPaidSubscription(userData);
  if (isPublishLockedNew(userData) && !showPremiumLock) {
    return <EngagementPaywall paywall={config.paywall} />;
  }

  return (
    <AppSafeAreaView style={styles.safeArea} color={newColor.blackNew}>
      <ImageBackground source={homeCheckerBackground} resizeMode="cover" style={styles.background}>
        <View style={styles.headerLayer}>
          {/* Same wavy header as Home, holding the two tabs */}
          <EngagementTabs tabs={config.tabs} selected={selectedTab} onSelect={onSelectTab} />
        </View>

        {showPremiumLock ? (
          <EngagementPremiumLock content={config.premiumLock} />
        ) : showLockedList && config.lockedList ? (
          <EngagementLockedList profiles={profiles} text={config.lockedList} />
        ) : profiles.length === 0 ? (
          // Every empty tab gets the designed screen (women see men's photos, men women's), with or without a
          // subscription
          <EngagementLockedEmpty content={config.lockedEmpty[isSecondTab ? 1 : 0]} forWoman={isWoman} />
        ) : (
          <FlatList
            // One list per tab: switching tabs starts the other list at its top. With one shared list the new tab's
            // data was drawn at the old (end-of-list) scroll position, rendering many cards at once while scrolling back
            // up: the app lagged, the tab bar didn't update and the back-to-top button stopped working.
            key={selectedTab}
            ref={scrollTop.listRef}
            onScroll={scrollTop.onScroll}
            scrollEventThrottle={16}
            data={profiles}
            renderItem={renderItem}
            keyExtractor={keyExtractor}
            contentContainerStyle={[styles.listContent, { paddingBottom: metrics.hp15 + tabBarInset }]}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={10}
            updateCellsBatchingPeriod={50}
            // Off: on Android, rows clipped and re-attached (after the app sat idle or in the background) could look fine but
            // miss the first taps, so a profile only opened after 2-3 taps. The list still unmounts far rows (windowSize).
            removeClippedSubviews={false}
            showsVerticalScrollIndicator={false}
          />
        )}

        <ScrollToTopButton visible={scrollTop.visible} anim={scrollTop.anim} onPress={scrollTop.scrollToTop} />
      </ImageBackground>

      <LikeDislikeOverlays
        likeOverlayStyle={animation.likeOverlayStyle}
        likeIconAnimatedStyle={animation.likeIconAnimatedStyle}
        dislikeOverlayStyle={animation.dislikeOverlayStyle}
        dislikeIconAnimatedStyle={animation.dislikeIconAnimatedStyle}
        crushlikeOverlayStyle={animation.crushlikeOverlayStyle}
        crushlikeIconAnimatedStyle={animation.crushlikeIconAnimatedStyle}
      />

      {/* navigationBarTranslucent: the profile's buttons leave room for the navigation bar on every Android version */}
      <Modal animationType="fade" visible={modals.previewVisible} statusBarTranslucent navigationBarTranslucent onRequestClose={modals.closePreview}>
        <ViewProfileAndroid
          currentProfileData={modals.selectedProfile}
          setModalVisible={modals.setPreviewVisible}
          handleDislikePress={dislike}
          handleLikePress={like}
          handleCrushNote={modals.openCrushNote}
          showFullProfile={modals.openGallery}
          {...config.previewProps(selectedTab)}
          locked={incomingLocked}
          onLockedAction={leavePreviewForSubscription}
          // Blocked from the profile's three-dot menu: drop it from the list
          onBlocked={removeBlockedProfile}
        />
      </Modal>
      <Modal animationType="fade" visible={modals.crushNoteVisible} statusBarTranslucent onRequestClose={modals.closeCrushNote}>
        <CrushNotesSender
          setCrushNoteVisible={modals.setCrushNoteVisible}
          crushNoteVisible={modals.crushNoteVisible}
          currentProfileData={modals.selectedProfile}
          handleCrushNotes={crushNoteSent}
        />
      </Modal>
      <Modal
        animationType="fade"
        transparent
        statusBarTranslucent
        visible={match.matchVisible}
        onRequestClose={match.closeMatch}
      >
        {match.matchVisible ? <MatchScreen setMatchVisible={match.closeMatch} matchData={match.matchData} /> : null}
      </Modal>
      <Modal
        animationType="fade"
        transparent
        statusBarTranslucent
        visible={modals.galleryViewer.visible}
        onRequestClose={() => modals.setGalleryVisible(false)}
      >
        <FullScreenImage
          gallaryData={modals.galleryViewer.items}
          setFullImage={modals.setGalleryVisible}
          initialIndex={modals.galleryViewer.index}
        />
      </Modal>

      {/* The same face-verification dialog as the Home screen */}
      <LikeLimitModal
        visible={verifyVisible}
        stage={faceVerification.stage}
        error={faceVerification.error}
        onStart={faceVerification.start}
        onClose={closeVerify}
      />
      <ProfileActionsSheet ref={actionsSheetRef} onBlocked={removeBlockedProfile} />
    </AppSafeAreaView>
  );
};

export default EngagementScreen;

const styles = StyleSheet.create({
  safeArea: {
    flexGrow: 1,
  },
  background: {
    flex: 1,
  },
  headerLayer: {
    zIndex: 1,
  },
  listContent: {
    paddingHorizontal: metrics.hp2,
    paddingTop: LIST_TOP_PADDING,
    paddingBottom: metrics.hp15,
    flexGrow: 1,
  },
});
