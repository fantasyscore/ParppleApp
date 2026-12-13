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
import { LIST_TOP_PADDING, SHOW_PROFILE_ACTIONS } from "./home/constants";
import { arePhotosBlurred, areProfilesLocked, isPublishLocked } from "../../utils/profile";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_SUBSCRIPTION_SCREEN } from "../../navigation/routes";
import { useProfileFeed } from "./home/hooks/useProfileFeed";
import { useSearchFilters } from "./home/hooks/useSearchFilters";
import { useSwipeCounters } from "../../hooks/useSwipeCounters";
import { useSwipeActions } from "../../hooks/useSwipeActions";
import { useMatchSocket } from "../../hooks/useMatchSocket";
import { useScrollToTopButton } from "../../hooks/useScrollToTopButton";
import { usePushPermissionPrompt } from "../../hooks/usePushPermissionPrompt";
import ProfileListCard from "../../components/ProfileCard/ProfileListCard";
import ProfileActionsSheet, { MenuAnchor, ProfileActionsSheetHandle } from "../../components/ProfileCard/ProfileActionsSheet";
import FeedEmptyState from "./home/components/FeedEmptyState";
import HomeFilterTabs, { HomeFilter } from "./home/components/HomeFilterTabs";
import { useHomeCity } from "./home/hooks/useHomeCity";
import { useFilterFeeds } from "./home/hooks/useFilterFeeds";
import FilterSheet from "./home/components/FilterSheet";
import DayPassPromo from "./home/components/DayPassPromo";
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

  // ---- Feed + list chrome ----
  const feed = useProfileFeed(isFocused);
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
  const filterFeeds = useFilterFeeds(city, isProfileReady, isFocused);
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

  const { onScroll: onScrollTopButton } = scrollTop;
  const onListScroll = useCallback(
    (event: any) => {
      onScrollTopButton(event);
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const offset = contentOffset.y;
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
    [onScrollTopButton, setTopBarHidden, topBarHeight]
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

  // ---- Card handlers (stable so memoized rows don't re-render) ----
  const { removeProfile: removeFeedProfile } = feed;
  const removeBlockedProfile = useCallback((profile: any) => removeFeedProfile(profile._id), [removeFeedProfile]);
  const openProfileActions = useCallback((profile: any, anchor?: MenuAnchor) => actionsSheetRef.current?.open(profile, anchor), []);

  const renderItem = useCallback(
    ({ item }: any) => (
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
      />
    ),
    [isLocked, isBlurred, like, dislike, modals.openPreview, modals.openCrushNote, modals.openGallery, openProfileActions]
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
  const listData = !isProfileReady ? NO_PROFILES : activeTab ? tabProfiles ?? NO_PROFILES : feed.profiles;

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
          contentContainerStyle={[styles.listContent, { paddingTop: topBarHeight + LIST_TOP_PADDING }]}
          ListEmptyComponent={listEmpty}
          onEndReached={onEndReached}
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
        <ScrollToTopButton visible={scrollTop.visible} anim={scrollTop.anim} onPress={scrollTop.scrollToTop} />
        {/* ₹99 1 Day Pass badge (hidden when the admin hides the pass or the user already has a plan / pass) */}
        <DayPassPromo />
      </ImageBackground>

      <LikeDislikeOverlays
        likeOverlayStyle={animation.likeOverlayStyle}
        likeIconAnimatedStyle={animation.likeIconAnimatedStyle}
        dislikeOverlayStyle={animation.dislikeOverlayStyle}
        dislikeIconAnimatedStyle={animation.dislikeIconAnimatedStyle}
        crushlikeOverlayStyle={animation.crushlikeOverlayStyle}
        crushlikeIconAnimatedStyle={animation.crushlikeIconAnimatedStyle}
      />

      <Modal animationType="fade" visible={modals.previewVisible} statusBarTranslucent onRequestClose={modals.closePreview}>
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
  listContent: {
    paddingHorizontal: metrics.hp2,
    paddingTop: LIST_TOP_PADDING,
    paddingBottom: metrics.hp15,
    flexGrow: 1,
  },
});
