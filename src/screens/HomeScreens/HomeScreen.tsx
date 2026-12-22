import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, FlatList, ImageBackground, Modal, RefreshControl, StyleSheet, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { useSelector } from "react-redux";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import metrics from "../../assets/Metrics";
import { newColor } from "../../theme/colors";
import { homeCheckerBackground } from "../../helper/ImageAssets";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { LikeDislikeOverlays } from "../../common/LikeDislikeOverlays";
import { useProfileModals } from "../../hooks/useProfileModals";
import { useFaceVerification } from "../../hooks/useFaceVerification";
import MatchScreen from "./MatchScreen";
import ViewProfileAndroid from "./ViewProfileAndroid";
import CrushNotesSender from "./CrushNotesSender";
import FullScreenImage from "./FullScreenImage";
import { FREE_MALE_PROFILE_LIMIT, LIST_TOP_PADDING, SHOW_PROFILE_ACTIONS } from "./home/constants";
import { arePhotosBlurred, areProfilesLocked, isHomeFeedLimited, isPublishLocked } from "../../utils/profile";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_SUBSCRIPTION_SCREEN } from "../../navigation/routes";
import { useProfileFeed } from "./home/hooks/useProfileFeed";
import { useSearchFilters } from "./home/hooks/useSearchFilters";
import { useSwipeCounters } from "../../hooks/useSwipeCounters";
import { useSwipeActions } from "../../hooks/useSwipeActions";
import { useMatchSocket } from "../../hooks/useMatchSocket";
import { useScrollToTopButton } from "../../hooks/useScrollToTopButton";
import { usePushPermissionPrompt } from "../../hooks/usePushPermissionPrompt";
import ProfileListCard, { CARD_GAP_BELOW, CARD_PHOTO_HEIGHT } from "../../components/ProfileCard/ProfileListCard";
import ProfileActionsSheet, { MenuAnchor, ProfileActionsSheetHandle } from "../../components/ProfileCard/ProfileActionsSheet";
import FeedEmptyState from "./home/components/FeedEmptyState";
import HomeFilterTabs, { HomeFilter } from "./home/components/HomeFilterTabs";
import { useHomeCity } from "./home/hooks/useHomeCity";
import { useFilterFeeds } from "./home/hooks/useFilterFeeds";
import FilterSheet from "./home/components/FilterSheet";
import DayPassPromo from "./home/components/DayPassPromo";
import UnlockProfilesBanner, { UNLOCK_BANNER_HEIGHT, UNLOCK_BANNER_PANEL_TOP } from './home/components/UnlockProfilesBanner';
import { useTabBarInset, useTabBarSpace } from '../../common/CustomTabBarAndroid';
import LikeLimitModal from "./home/components/LikeLimitModal";
import ScrollToTopButton from "../../common/ScrollToTopButton";
import { useOnAppForeground } from "../../hooks/useOnAppForeground";

const NO_PROFILES: any[] = [];

const keyExtractor = (item: any, index: number) => item?._id ?? `profile-${index}`;

/**
 * The top bar only flips after the list has moved this far in one direction without turning back. A per-event check
 * (a few px) flipped it on every small finger wobble and on the bounce at the end of the list, so it kept jerking.
 */
const TOP_BAR_TOGGLE_DISTANCE = 24;
/**
 * The Unlock Profiles banner counts as on screen once this much of its dark panel is above the tab bar, and as gone
 * once its panel is this far below it (a little apart, so it doesn't flicker at the edge)
 */
const UNLOCK_ON_SCREEN_AT = 16;
/** Solid colour behind the status bar (time / network / battery), so the feed never shows through it */
const STATUS_BAR_COLOR = "#141416";

/**
 * Discovery feed. This component only wires things together: data and
 * behaviour live in ./home/hooks, UI pieces in ./home/components.
 */
const HomeScreen = () => {
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const userData = useSelector((state: any) => state.auth.userData);
  // Men: photos blurred without a subscription; locked (lock icon) only while their own profile is hidden
  const isLocked = areProfilesLocked(userData);
  const isBlurred = arePhotosBlurred(userData);

  // A man without a subscription sees only the first FREE_MALE_PROFILE_LIMIT profiles (no paging past them)
  const profileLimit = isHomeFeedLimited(userData) ? FREE_MALE_PROFILE_LIMIT : undefined;

  // ---- Feed + list chrome ----
  const feed = useProfileFeed(isFocused, profileLimit);
  // Right after sign-up the feed can arrive before the user's own profile does. Whether photos are locked
  // depends on that profile, so hold the list back until it is known instead of showing unlocked cards
  // that turn locked a moment later. Only while it is actually loading: a profile that arrived without a
  // gender, or a failed load (which shows Refresh), must not hide the feed forever.
  const isProfileReady = !!userData?.gender || feed.profileStatus === "loaded";
  const scrollTop = useScrollToTopButton();
  usePushPermissionPrompt();

  // ---- Modals ----
  const modals = useProfileModals(userData);
  const [likeLimitVisible, setLikeLimitVisible] = useState(false);
  const faceVerification = useFaceVerification();
  const { reset: resetFaceVerification } = faceVerification;
  const actionsSheetRef = useRef<ProfileActionsSheetHandle>(null);

  const openLikeLimit = useCallback(() => {
    resetFaceVerification();
    setLikeLimitVisible(true);
  }, [resetFaceVerification]);
  const closeLikeLimit = useCallback(() => setLikeLimitVisible(false), []);

  // ---- Swiping ----
  const { remainingSwipesRef, consumeSwipe } = useSwipeCounters(userData);
  const { like, dislike, crushNoteSent, animation } = useSwipeActions({
    userData,
    remainingSwipesRef,
    consumeSwipe,
    removeProfile: feed.removeProfile,
    onActionStart: modals.closePreview,
    onVerifyForMoreLikes: openLikeLimit,
  });

  // ---- Filters + live matches ----
  const filters = useSearchFilters(userData);
  // Home also shows the match popup while the user is on another screen (settings, a chat...)
  const match = useMatchSocket(userData?._id, isFocused, true);

  // ---- Filter tabs (All / Near By / Verified / Online) ----
  const [selectedFilter, setSelectedFilter] = useState<HomeFilter>("all");
  const [tabRefreshing, setTabRefreshing] = useState(false);
  const city = useHomeCity(match.location, userData);
  // The Near By / Online / Verified lists are loaded only when the user can open those tabs (no requests for lists a
  // man without a plan can't see); getting a plan unlocks them and they load then
  const filterFeeds = useFilterFeeds(city, isProfileReady && !isPublishLocked(userData), isFocused);
  // ---- Top bar: floats over the list; slides away while scrolling down, comes back as soon as the user scrolls up ----
  const [topBarHeight, setTopBarHeight] = useState(0);
  const onTopBarLayout = useCallback((event: any) => setTopBarHeight(event.nativeEvent.layout.height), []);
  const topBarTranslateY = useRef(new Animated.Value(0)).current;
  const topBarHiddenRef = useRef(false);
  const lastOffsetRef = useRef(0);
  // Distance scrolled in the current direction (positive = down, negative = up); reset when the direction changes
  const directionTravelRef = useRef(0);
  const setTopBarHidden = useCallback(
    (hidden: boolean) => {
      if (topBarHiddenRef.current === hidden) return;
      topBarHiddenRef.current = hidden;
      topBarTranslateY.stopAnimation();
      Animated.timing(topBarTranslateY, { toValue: hidden ? -topBarHeight : 0, duration: 200, useNativeDriver: true }).start();
    },
    [topBarTranslateY, topBarHeight]
  );
  // Back from the background the bar must be showing. After a minute away the list is rebuilt (listMountKey) and starts
  // at the top, but the bar kept its "hidden" state and only came back on the next scroll; the native-driven value is
  // also set directly in case it fell out of step with the ref while the app was suspended.
  const showTopBarNow = useCallback(() => {
    topBarHiddenRef.current = false;
    topBarTranslateY.stopAnimation();
    topBarTranslateY.setValue(0);
  }, [topBarTranslateY]);
  useOnAppForeground(showTopBarNow);
  useEffect(() => {
    lastOffsetRef.current = 0;
    directionTravelRef.current = 0;
    showTopBarNow();
  }, [feed.listMountKey, showTopBarNow]);

  // ---- Unlock Profiles banner: a man without a plan at the last profile he can see (see showUnlockBanner). It ends the
  // list and rises in when it comes on screen; meanwhile the floating buttons make room for it. ----
  const tabBarSpace = useTabBarSpace();
  const tabBarInset = useTabBarInset();
  const [unlockOnScreen, setUnlockOnScreen] = useState(false);
  const unlockOnScreenRef = useRef(false);
  /** For the scroll handler: whether the banner ends the list, and the space under it (the tab bar over the list) */
  const unlockBannerRef = useRef({ shown: false, spaceBelow: 0 });
  /** The list's last scroll position and height: to check again when its content changes without a scroll */
  const scrollMetricsRef = useRef({ offset: 0, viewport: 0 });
  const setUnlockShown = useCallback((next: boolean) => {
    if (next !== unlockOnScreenRef.current) {
      unlockOnScreenRef.current = next;
      setUnlockOnScreen(next);
    }
  }, []);
  const checkUnlockOnScreen = useCallback(
    (offset: number, contentHeight: number, viewport: number) => {
      const banner = unlockBannerRef.current;
      if (!banner.shown || viewport <= 0) {
        setUnlockShown(false);
        return;
      }
      // The banner is the last thing in the list, right above the space for the tab bar
      const panelTop = contentHeight - banner.spaceBelow - UNLOCK_BANNER_HEIGHT + UNLOCK_BANNER_PANEL_TOP;
      const visibleBottom = offset + viewport - banner.spaceBelow;
      setUnlockShown(
        unlockOnScreenRef.current
          ? visibleBottom > panelTop - UNLOCK_ON_SCREEN_AT
          : visibleBottom >= panelTop + UNLOCK_ON_SCREEN_AT
      );
    },
    [setUnlockShown]
  );
  // A rebuilt list starts at the top: the banner is off screen
  useEffect(() => {
    scrollMetricsRef.current.offset = 0;
    setUnlockShown(false);
  }, [feed.listMountKey, setUnlockShown]);

  const { onScroll: onScrollTopButton } = scrollTop;
  const onListScroll = useCallback(
    (event: any) => {
      onScrollTopButton(event);
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const offset = contentOffset.y;
      scrollMetricsRef.current = { offset, viewport: layoutMeasurement.height };
      checkUnlockOnScreen(offset, contentSize.height, layoutMeasurement.height);
      // At (or pulled past) the top: always show
      if (offset <= 0) {
        lastOffsetRef.current = 0;
        directionTravelRef.current = 0;
        setTopBarHidden(false);
        return;
      }
      // The bounce past the end of the list moves up and down by itself: not the user changing direction
      const maxOffset = Math.max(0, contentSize.height - layoutMeasurement.height);
      if (offset >= maxOffset) {
        lastOffsetRef.current = Math.min(offset, maxOffset);
        return;
      }
      const delta = offset - lastOffsetRef.current;
      lastOffsetRef.current = offset;
      if (delta === 0) return;
      const travel = directionTravelRef.current;
      // Same direction: add up; turned around: start counting again from this move
      directionTravelRef.current = (travel >= 0) === (delta >= 0) ? travel + delta : delta;
      if (directionTravelRef.current <= -TOP_BAR_TOGGLE_DISTANCE) setTopBarHidden(false);
      else if (directionTravelRef.current >= TOP_BAR_TOGGLE_DISTANCE && offset > topBarHeight) setTopBarHidden(true);
    },
    [onScrollTopButton, setTopBarHidden, topBarHeight, checkUnlockOnScreen]
  );
  const onListContentSizeChange = useCallback(
    (_width: number, height: number) => checkUnlockOnScreen(scrollMetricsRef.current.offset, height, scrollMetricsRef.current.viewport),
    [checkUnlockOnScreen]
  );

  const onSelectFilter = useCallback(
    (filter: HomeFilter) => {
      // Near By / Online / Verified work like the filter button: without a plan they open the Subscription screen
      if (filter !== "all" && isPublishLocked(userData)) {
        NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN);
        return;
      }
      setSelectedFilter(filter);
      // Each tab is a different list: start it from the top
      scrollTop.listRef.current?.scrollToOffset({ offset: 0, animated: false });
      setTopBarHidden(false);
    },
    [scrollTop.listRef, setTopBarHidden, userData]
  );
  // Losing the plan (e.g. the 1 Day Pass ends) while on a locked tab: back to All
  const tabsLocked = isPublishLocked(userData);
  useEffect(() => {
    if (tabsLocked) setSelectedFilter("all");
  }, [tabsLocked]);
  const activeTab = selectedFilter === "all" ? null : selectedFilter;
  const tabProfiles: any[] | undefined = activeTab ? filterFeeds.feeds[activeTab] : undefined;

  const onRefresh = useCallback(async () => {
    if (!activeTab) {
      feed.onRefresh();
      return;
    }
    setTabRefreshing(true);
    await filterFeeds.refresh(activeTab);
    setTabRefreshing(false);
  }, [activeTab, feed, filterFeeds]);
  const onEndReached = useCallback(() => {
    if (activeTab) filterFeeds.loadMore(activeTab);
    else feed.loadMore();
  }, [activeTab, feed, filterFeeds]);

  const fullListData = !isProfileReady ? NO_PROFILES : activeTab ? tabProfiles ?? NO_PROFILES : feed.profiles;
  // Limited feed: the list ends at the limit (the store can hold more, e.g. the first load at sign-in has no limit)
  const listData = useMemo(
    () => (profileLimit !== undefined && fullListData.length > profileLimit ? fullListData.slice(0, profileLimit) : fullListData),
    [fullListData, profileLimit]
  );
  // At the limit the list gets no end callback at all: a callback that loads nothing would still count as done for this
  // length, and after subscribing the next page wouldn't load until the list changed
  const atProfileLimit = profileLimit !== undefined && fullListData.length >= profileLimit;
  // A man without a plan has reached the most profiles he can see (on the All tab, the only one he can open): the Unlock
  // Profiles banner ends the list, laid over the lower part of the last profile (which stays a normal profile, not
  // locked), and opens the plans
  const showUnlockBanner = isProfileReady && !activeTab && atProfileLimit;
  const lastIndex = showUnlockBanner ? listData.length - 1 : -1;
  // How tall the last profile is below its photos (its buttons and turn-ons differ per profile): measured by the card
  const [lastBelowPhotos, setLastBelowPhotos] = useState<number | null>(null);
  // As in the design: the banner's dark panel starts 70% of the way down the last profile's photos, the two figures
  // stand over them. Until the card is measured it simply follows the card.
  const unlockOverlap =
    lastBelowPhotos === null
      ? 0
      : Math.round(lastBelowPhotos + CARD_GAP_BELOW + CARD_PHOTO_HEIGHT * 0.3 + UNLOCK_BANNER_PANEL_TOP);
  const unlockFooterStyle = useMemo(() => [styles.unlockFooter, { marginTop: -unlockOverlap }], [unlockOverlap]);
  unlockBannerRef.current = { shown: showUnlockBanner, spaceBelow: tabBarSpace };
  // Not ending the list any more (a plan was bought, another tab): not on screen either
  useEffect(() => {
    if (!showUnlockBanner) {
      setUnlockShown(false);
    }
  }, [showUnlockBanner, setUnlockShown]);
  const unlockBanner = useMemo(() => <UnlockProfilesBanner shown={unlockOnScreen} />, [unlockOnScreen]);

  // ---- Card handlers (stable so memoized rows don't re-render) ----
  const { removeProfile: removeFeedProfile } = feed;
  const removeBlockedProfile = useCallback((profile: any) => removeFeedProfile(profile._id), [removeFeedProfile]);
  const openProfileActions = useCallback((profile: any, anchor?: MenuAnchor) => actionsSheetRef.current?.open(profile, anchor), []);

  const renderItem = useCallback(
    ({ item, index }: any) => (
      <ProfileListCard
        item={item}
        isLocked={isLocked}
        isBlurred={isBlurred}
        onLike={like}
        onDislike={dislike}
        onOpenPreview={modals.openPreview}
        onCrushNote={modals.openCrushNote}
        onOpenGallery={modals.openGallery}
        onOpenActions={SHOW_PROFILE_ACTIONS ? openProfileActions : undefined}
        onBelowPhotosHeight={index === lastIndex ? setLastBelowPhotos : undefined}
      />
    ),
    [isLocked, isBlurred, like, dislike, modals.openPreview, modals.openCrushNote, modals.openGallery, openProfileActions, lastIndex]
  );

  // The pulse always runs; once the request has ended a short title appears under it (pull down to load again)
  const feedSearching = !activeTab && feed.feedStatus === "loading";
  const feedFailed = !activeTab && feed.feedStatus === "error";
  const emptyState = useMemo(
    () => (
      <FeedEmptyState
        userData={userData}
        searching={feedSearching}
        title={feedFailed ? "Couldn't load profiles" : undefined}
      />
    ),
    // Only the user's photo and gender change what it renders
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userData?.gallery, userData?.gender, feedSearching, feedFailed]
  );
  

  const loadingIndicator = (
    <View style={styles.tabLoading}>
      <ActivityIndicator color="#E6B7A8" />
    </View>
  );
  const listEmpty = !isProfileReady ? (
    feed.profileStatus === "error" ? (
      <FeedEmptyState
        userData={userData}
        searching={false}
        title="Couldn't load your profile"
      />
    ) : (
      loadingIndicator
    )
  ) : activeTab && tabProfiles === undefined ? (
    // A filter tab shows a spinner only until its first load ends
    loadingIndicator
  ) : (
    emptyState
  );


  return (
    <AppSafeAreaView style={styles.safeArea} color={newColor.blackNew}>
      <ImageBackground source={homeCheckerBackground} resizeMode="cover" style={styles.background}>
        <View style={styles.listArea}>
        <FlatList
          key={feed.listMountKey}
          ref={scrollTop.listRef}
          onScroll={onListScroll}
          scrollEventThrottle={16}
          data={listData}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          contentContainerStyle={[
            styles.listContent,
            { paddingTop: topBarHeight + LIST_TOP_PADDING },
            // The banner ends the list right above the tab bar; otherwise the usual room, plus the system navigation
            // bar the tab bar grows by (3-button navigation)
            showUnlockBanner ? { paddingBottom: tabBarSpace } : { paddingBottom: metrics.hp15 + tabBarInset },
          ]}
          ListEmptyComponent={listEmpty}
          ListFooterComponent={showUnlockBanner ? unlockBanner : null}
          ListFooterComponentStyle={showUnlockBanner ? unlockFooterStyle : undefined}
          onContentSizeChange={onListContentSizeChange}
          onEndReached={atProfileLimit ? undefined : onEndReached}
          onEndReachedThreshold={0.5}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={10}
          updateCellsBatchingPeriod={50}
          // Off: on Android, rows clipped and re-attached (after the app sat idle or in the background) could look fine but
          // miss the first taps, so a profile only opened after 2-3 taps. The list still unmounts far rows (windowSize).
          removeClippedSubviews={false}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={activeTab ? tabRefreshing : feed.refreshing}
              onRefresh={onRefresh}
              colors={["#E6B7A8"]} // Android
              tintColor="#E6B7A8" // iOS
              progressBackgroundColor="#212123"
              // Below the floating top bar
              progressViewOffset={topBarHeight}
            />
          }
        />
        {/* Sticky top bar (filter + All / Near By / Online / Verified) floating over the feed */}
        <Animated.View style={[styles.topBar, { transform: [{ translateY: topBarTranslateY }] }]}>
          <HomeFilterTabs selected={selectedFilter} onSelect={onSelectFilter} onFilterPress={filters.open} onLayout={onTopBarLayout} />
        </Animated.View>
        {/* Stays put above the sliding bar: the status bar keeps a solid background while the feed scrolls */}
        <View pointerEvents="none" style={[styles.statusBarBackdrop, { height: insets.top }]} />
        </View>
        {/* Both make room while the Unlock Profiles banner is on screen (they would sit on its button) */}
        <ScrollToTopButton visible={scrollTop.visible && !unlockOnScreen} anim={scrollTop.anim} onPress={scrollTop.scrollToTop} />
        {/* ₹99 1 Day Pass badge (hidden when the admin hides the pass or the user already has a plan / pass) */}
        <DayPassPromo hidden={unlockOnScreen} />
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

      <FilterSheet filters={filters} />
      <LikeLimitModal
        visible={likeLimitVisible}
        stage={faceVerification.stage}
        error={faceVerification.error}
        onStart={faceVerification.start}
        onClose={closeLikeLimit}
      />
      <ProfileActionsSheet ref={actionsSheetRef} onBlocked={removeBlockedProfile} />
    </AppSafeAreaView>
  );
};

export default HomeScreen;

const styles = StyleSheet.create({
  safeArea: {
    flexGrow: 1,
  },
  background: {
    flex: 1,
  },
  listArea: {
    flex: 1,
    overflow: "hidden",
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    elevation: 10,
  },
  statusBarBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: STATUS_BAR_COLOR,
    zIndex: 11,
    elevation: 11,
  },
  tabLoading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: metrics.hp15,
  },
  // The Unlock Profiles banner: pulled up over the last profile (marginTop, see unlockOverlap), across the whole width
  // (out of the list's side padding) and drawn above it. Until it shows, touches pass through to the profile.
  unlockFooter: {
    marginHorizontal: -metrics.hp2,
    zIndex: 1,
    pointerEvents: 'box-none',
  },
  listContent: {
    paddingHorizontal: metrics.hp2,
    paddingTop: LIST_TOP_PADDING,
    paddingBottom: metrics.hp15,
    flexGrow: 1,
  },
});
