import React, { useCallback, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import FastImage from "react-native-fast-image";
import { useDispatch, useSelector } from "react-redux";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { TouchableOpacityView } from "../../common/TouchableOpacityView";
import { AppText, EIGHTEEN, FIFTEEN, FORTEEN, OUTFIT_MEDIUM, OUTFIT_REGULAR, WHITE } from "../../common/AppText";
import metrics from "../../assets/Metrics";
import { getRecentMatches, MATCHES_PAGE_LIMIT, openMatchChat } from "../../actions/authActions";
import BackHeader from "../../common/BackHeader";
import PortraitAvatar from "../../common/PortraitAvatar";
import { chatSearchIcon } from "../../helper/ImageAssets";
import { profileImageSource } from "../../helper/profileImage";

const CREAM = "#F2EDE7";
const MUTED = "#A9A6A8";
const ACCENT = "#E6B7A8";
const SCREEN_COLOR = "#212123";

const normalize = (v: any) => String(v ?? "").toLowerCase();

const AllMatchesScreen = () => {
  const dispatch = useDispatch();
  const [search, setSearch] = useState("");
  const recentMatches = useSelector((state: any) => state.auth.recentMatches);
  const query = useMemo(() => normalize(search).trim(), [search]);

  // Paging (like Home's feed): reaching the end loads the next page of matches (skip = loaded so far, limit = page size)
  const hasMoreRef = useRef(true);
  const loadingMoreRef = useRef(false);
  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || !hasMoreRef.current || !recentMatches?.length) return;
    loadingMoreRef.current = true;
    try {
      const received = await (dispatch as any)(getRecentMatches({ append: true }));
      if (typeof received === "number" && received < MATCHES_PAGE_LIMIT) hasMoreRef.current = false;
    } finally {
      loadingMoreRef.current = false;
    }
  }, [dispatch, recentMatches?.length]);

  // Same newest-first order as the "New Matches" strip on the Chats screen (copy: never mutate Redux state).
  const orderedMatches = useMemo(() => [...(recentMatches ?? [])].reverse(), [recentMatches]);

  const filtered = useMemo(() => {
    if (!query) return orderedMatches;
    return orderedMatches.filter((m: any) => {
      return normalize(m?.name).includes(query) || normalize(m?.username).includes(query);
    });
  }, [orderedMatches, query]);

  // Nothing matches the search: same as the Chats screen's search result
  const noSearchFound = useCallback(() => (
    <View style={styles.empty}>
      <View style={styles.emptyCircle}>
        <FastImage source={chatSearchIcon} resizeMode="contain" style={styles.emptyIcon} />
      </View>
      <AppText type={FIFTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.emptyTitle}>
        No results found
      </AppText>
      <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.emptySubtitle}>
        {`We couldn’t find anyone named “${search.trim()}”.\nCheck the spelling or try another name.`}
      </AppText>
    </View>
  ), [search]);

  const openChat = useCallback((item: any) => {
    dispatch(openMatchChat(item));
  }, [dispatch]);

  // Same row as a chat on the Chats screen: photo (green dot when online), name, and the first-message prompt
  const renderItem = useCallback(
    ({ item }: any) => (
      <TouchableOpacityView onPress={() => openChat(item)} style={styles.row}>
        <View>
          <PortraitAvatar source={profileImageSource(item)} style={styles.avatar} />
          {item.online ? <View style={styles.onlineDot} /> : null}
        </View>
        <View style={styles.rowText}>
          <AppText type={EIGHTEEN} weight={OUTFIT_MEDIUM} color={WHITE} numberOfLines={1} style={styles.name}>
            {item.username ? item.username : item.name}
          </AppText>
          <AppText type={FORTEEN} weight={OUTFIT_REGULAR} color={WHITE} numberOfLines={1} style={styles.subtitle}>
            Write your first message
          </AppText>
        </View>
      </TouchableOpacityView>
    ),
    [openChat]
  );

  const keyExtractor = useCallback((item: any) => String(item?.userId || item?._id || item?.matchId), []);

  return (
    <AppSafeAreaView color={SCREEN_COLOR}>
      {/* Search lives in the header (like the Chats screen): the icon on the right swaps the title for a search box */}
      <BackHeader title="All Matches" search={{ value: search, onChange: setSearch, placeholder: "Search matches" }} />

      <FlatList
        data={filtered}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={query ? noSearchFound : null}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
      />
    </AppSafeAreaView>
  );
};

export default AllMatchesScreen;

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: metrics.hp2,
    paddingTop: metrics.hp1,
    paddingBottom: metrics.hp6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: metrics.hp1_2,
  },
  avatar: {
    height: metrics.hp8,
    width: metrics.hp8,
    borderRadius: metrics.hp50,
    overflow: "hidden",
  },
  onlineDot: {
    height: metrics.hp2,
    width: metrics.hp2,
    borderRadius: metrics.hp50,
    backgroundColor: "#39E75F",
    borderWidth: metrics.hp0_4,
    borderColor: SCREEN_COLOR,
    position: "absolute",
    top: 0,
    left: metrics.hp0_5,
  },
  rowText: {
    flex: 1,
    marginLeft: metrics.hp1_5,
  },
  name: {
    color: CREAM,
    textTransform: "capitalize",
  },
  subtitle: {
    color: MUTED,
    marginTop: metrics.hp0_3,
  },
  empty: {
    alignItems: "center",
    paddingTop: metrics.hp8,
    paddingHorizontal: metrics.hp4,
  },
  emptyCircle: {
    height: metrics.hp12,
    width: metrics.hp12,
    borderRadius: metrics.hp50,
    backgroundColor: "#35343A",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyIcon: {
    height: metrics.hp6,
    width: metrics.hp6,
  },
  emptyTitle: {
    color: ACCENT,
    textAlign: "center",
    marginTop: metrics.hp3,
  },
  emptySubtitle: {
    color: MUTED,
    textAlign: "center",
    marginTop: metrics.hp0_5,
    lineHeight: 22,
  },
});
