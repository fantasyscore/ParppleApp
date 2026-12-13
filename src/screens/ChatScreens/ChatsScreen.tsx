import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { ActivityIndicator, FlatList, ImageBackground, InteractionManager, Keyboard, RefreshControl, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import metrics from "../../assets/Metrics";
import { colors, newColor } from "../../theme/colors";
import { chatClockIcon, chatSearchIcon, chatUnreadBg, homeChipDark, homeChipPeach, homeHeaderBg } from "../../helper/ImageAssets";
import { TOP_BAR_CONTENT_SHIFT, TOP_BAR_HEIGHT, TOP_BAR_PADDING_BOTTOM } from "../HomeScreens/home/components/HomeFilterTabs";
import StatusBarBackdrop from "../../common/StatusBarBackdrop";
import { useTabBarSpace } from "../../common/CustomTabBarAndroid";
import { OutfitRegular } from "../../theme/typography";
import { dummyProfileFor, profileImageSource, profilePhotoUrl } from "../../helper/profileImage";
import { AppText, BLACK, EIGHTEEN, FIFTEEN, fontSize, FORTEEN, INTER_BOLD, INTER_SEMI_BOLD, THIRTY, OUTFIT_MEDIUM, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, PLAYFAIR_BOLD, TWELVE, TWENTY_FOUR, WHITE, TWENTY, TWENTY_TWO } from "../../common/AppText";
import { TouchableOpacityView } from "../../common/TouchableOpacityView";
import NavigationService from "../../navigation/NavigationService";
import { NAVIGATION_ALL_MATCHES_SCREEN, NAVIGATION_BOT_CHAT_SCREEN } from "../../navigation/routes";
import { useDispatch, useSelector } from "react-redux";
import { getNewMatches, getRecentMatches, MATCHES_PAGE_LIMIT, openMatchChat, prefetchChatHistories } from "../../actions/authActions";
import { useIsFocused } from "@react-navigation/native";
import { chatEmptyChats, chatEmptyReceived, chatEmptySent, chatInfoIcon, parppleBotAvatar } from "../../helper/ImageAssets";
import PortraitAvatar from "../../common/PortraitAvatar";
import FastImage from "react-native-fast-image";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import CloseCross from "../../common/CloseCross";
import { Screen } from "../../theme/dimens";
import { usePinnedChats } from "./usePinnedChats";
import { isReceivedRequest, isRequestChat, isSentRequest } from "../../utils/chatRequests";
export const formatChatTime = (utcDate: any) => {
    const date = new Date(utcDate);
    const now = new Date();

    const isToday =
        date.toDateString() === now.toDateString();

    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);

    const isYesterday =
        date.toDateString() === yesterday.toDateString();

    // Today: just the time ("10:30 AM"); older ones show Yesterday or the date
    if (isToday) {
        return `${date.toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
        })}`;
    }

    if (isYesterday) {
        return 'Yesterday';
    }

    return date.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
};
export const truncateText = (text: any, limit = 15) => {
    if (text?.length > limit) {
        return text.substring(0, limit) + '...';
    }
    return text;
};

// ---- Message requests (crush notes) ----
type RequestKind = "received" | "sent";
/** Chats | Sent | Received: "sent" / "received" are the message requests (chats that are still only a crush note) */
type ChatsTab = "chats" | RequestKind;
const CHATS_TABS: { key: ChatsTab; label: string }[] = [
    { key: "chats", label: "Chats" },
    { key: "sent", label: "Sent" },
    { key: "received", label: "Received" },
];
const CREAM = "#F2EDE7";
const ACCENT = "#E6B7A8";
const MUTED = "#A9A6A8";

/** Scrolled this far in one direction before the Chats | Sent | Received row hides / comes back */
const TABS_SCROLL_THRESHOLD = 4;
// No layout animation on the rows (itemLayoutAnimation): in a long list every row scrolled back into view animated
// its layout too, which made scrolling back up after paging to the end stutter and stick.

const PinIcon = ({ size = 18, color = "#FFFFFF" }: { size?: number; color?: string }) => (
    <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="M15 3l6 6-3 1-4 4 1 5-2 2-4-4-5 5H3v-1l5-5-4-4 2-2 5 1 4-4 1-3z" fill={color} />
    </Svg>
);

// A chat row only re-renders when its own chat changes: typing in the search box or a new message in another chat leaves
// every other row untouched (the list used to re-render all rows each time).

/** A chat row's box: unread chats sit on the lighter rounded background, read ones on nothing */
const RowSurface = ({ unread, children }: { unread: boolean; children: React.ReactNode }) =>
    unread ? (
        <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={styles.rowInner}>
            {children}
        </ImageBackground>
    ) : (
        <View style={styles.rowInner}>{children}</View>
    );

const ChatRow = memo(({ item, isBot, userId, showCrushBadge, onOpen, isPinned, requestKind }: {
    item: any;
    isBot: boolean;
    userId?: string;
    showCrushBadge: boolean;
    onOpen: (item: any) => void;
    /** Chats pinned earlier still show the pin and stay on top (pinning from the row was removed) */
    isPinned: boolean;
    /** Set on the Requests tab: the row shows the request's state instead of unread / "Your Turn" */
    requestKind?: RequestKind;
}) => {
    const rawTime = formatChatTime(item?.lastMessage?.createdAt);
    const timeLabel = rawTime === "Invalid Date" ? "" : rawTime;
    const handlePress = useCallback(() => onOpen(item), [onOpen, item]);

    // Received requests are waiting for my answer: shown like an unread chat (box + count)
    const unread = requestKind === "received" || (!requestKind && (isBot || item.unreadCount > 0));
    const content = (
        <>
            <View style={styles.rowMain}>
                <View>
                    <PortraitAvatar
                        source={isBot ? parppleBotAvatar : profileImageSource(item)}
                        style={styles.newMatchProfile}
                    />
                    {item.online && !isBot ? <View style={styles.onlineDot} /> : null}
                </View>
                <View style={styles.messageContainer}>
                    {/* Name and date on one line, message and badges on the next: the date always sits level with the
                        name, and a long name / message ends in "..." before reaching it */}
                    <View style={styles.rowLine}>
                        <AppText style={styles.rowName} numberOfLines={1} ellipsizeMode="tail" type={EIGHTEEN} weight={OUTFIT_MEDIUM} color={WHITE}>
                            {item.username ? item.username : item.name}
                        </AppText>
                        <View style={styles.timeRow}>
                            {isPinned ? <PinIcon size={12} color="#E6B7A8" /> : null}
                            <AppText type={TWELVE} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.rowTime}>
                                {isPinned && timeLabel ? " " : ""}{timeLabel}
                            </AppText>
                        </View>
                    </View>
                    <View style={[styles.rowLine, styles.rowSecondLine]}>
                        {requestKind === "sent" ? (
                            // A request I sent: no preview, only its state
                            <View style={styles.waitingRow}>
                                <FastImage source={chatClockIcon} resizeMode="contain" style={styles.clockIcon} />
                                <AppText type={FORTEEN} numberOfLines={1} weight={OUTFIT_REGULAR} color={WHITE} style={styles.waitingText}>
                                    Waiting to accept
                                </AppText>
                            </View>
                        ) : (
                            <AppText type={FORTEEN} numberOfLines={1} ellipsizeMode="tail" weight={OUTFIT_REGULAR} color={WHITE} style={styles.rowMessage}>
                                {item?.lastMessage?.text ? item.lastMessage.text : "Send your first message"}
                            </AppText>
                        )}
                        <View style={styles.badges}>
                        {requestKind === "received" ?
                            <View style={styles.countBadge}>
                                <AppText type={TWELVE} color={BLACK} weight={OUTFIT_SEMI_BOLD}>
                                    {Number(item.unreadCount) > 0 ? item.unreadCount : 1}
                                </AppText>
                            </View> : null}
                        {!requestKind && item?.lastMessage?.type == "crushNote" && showCrushBadge ?
                            <View style={styles.countBadge}>
                                <AppText type={TWELVE} color={BLACK} weight={OUTFIT_SEMI_BOLD}>
                                    {1}
                                </AppText>
                            </View> : <></>}
                        {!requestKind && !isBot && item.unreadCount > 0 &&
                            <View style={styles.countBadge}>
                                <AppText type={TWELVE} color={BLACK} weight={OUTFIT_SEMI_BOLD}>
                                    {item.unreadCount}
                                </AppText>
                            </View>
                        }
                        {isBot &&
                            <View style={styles.countBadge}>
                                <AppText type={TWELVE} color={BLACK} weight={OUTFIT_SEMI_BOLD}>
                                    {1}
                                </AppText>
                            </View>
                        }
                        {!requestKind && !isBot && item.unreadCount == 0 && item?.lastMessage?.senderId !== userId &&
                            <View style={{ paddingHorizontal: metrics.hp1, paddingVertical: metrics.hp0_2, backgroundColor: "#E6B7A8", borderRadius: metrics.hp4, marginLeft: metrics.hp1 }}>
                                <AppText color={BLACK} weight={INTER_SEMI_BOLD}>
                                    Your Turn
                                </AppText>
                            </View>
                        }
                        </View>
                    </View>
                </View>
            </View>
        </>
    );

    // A plain row: tap opens the chat (the swipe-left Pin / Unmatch actions were removed)
    return (
        <TouchableOpacityView onPress={handlePress} style={styles.chatListContainer}>
            <RowSurface unread={unread}>{content}</RowSurface>
        </TouchableOpacityView>
    );
});

/** Chats | Sent | Received pills under the header; Received shows how many requests are waiting for me */
const ChatsTabs = memo(({ tab, onChange, receivedCount }: { tab: ChatsTab; onChange: (tab: ChatsTab) => void; receivedCount: number }) => (
    <View style={styles.tabsRow}>
        {CHATS_TABS.map(({ key, label }) => {
            const active = tab === key;
            return (
                <TouchableOpacity key={key} activeOpacity={0.8} onPress={() => onChange(key)}>
                    {/* Same pill artwork as the Home filters / turn-ons; peach copy when selected (no tintColor) */}
                    <ImageBackground source={active ? homeChipPeach : homeChipDark} resizeMode="stretch" style={styles.tabPill}>
                        <AppText type={FIFTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={{ color: active ? "#1A1A1A" : CREAM }}>
                            {label}
                        </AppText>
                    </ImageBackground>
                    {key === "received" && receivedCount > 0 ? (
                        <View style={styles.tabCount}>
                            <AppText type={TWELVE} color={BLACK} weight={OUTFIT_SEMI_BOLD}>
                                {receivedCount > 99 ? "99+" : receivedCount}
                            </AppText>
                        </View>
                    ) : null}
                </TouchableOpacity>
            );
        })}
    </View>
));

/**
 * Header: "Messages" and a search button, on the same wavy bar (and height) as Home. Search swaps the title for a
 * search box and the icon for a cross, which closes and clears it.
 */
const ChatsHeader = memo(({ searchValue, onSearchChange, searchEditable }: { searchValue: string; onSearchChange: (text: string) => void; searchEditable: boolean }) => {
    const insets = useSafeAreaInsets();
    const [searchOpen, setSearchOpen] = useState(false);
    const toggleSearch = () => {
        if (searchOpen) {
            Keyboard.dismiss();
            onSearchChange("");
        }
        setSearchOpen(!searchOpen);
    };
    return (
        <ImageBackground
            source={homeHeaderBg}
            resizeMode="stretch"
            style={[styles.header, { height: insets.top + TOP_BAR_HEIGHT, paddingTop: insets.top + metrics.hp1 + TOP_BAR_CONTENT_SHIFT }]}
        >
            <StatusBarBackdrop />
            {/* Fixed box for the title / search field, so swapping them never moves anything */}
            <View style={styles.headerLeft}>
            {searchOpen ? (
                <View style={styles.searchBox}>
                    <FastImage source={chatSearchIcon} resizeMode="contain" style={styles.searchBoxIcon} />
                    <TextInput
                        allowFontScaling={false}
                        autoFocus
                        placeholder="Search matches"
                        placeholderTextColor={MUTED}
                        value={searchValue}
                        onChangeText={onSearchChange}
                        editable={searchEditable}
                        returnKeyType="search"
                        style={styles.searchInput}
                    />
                </View>
            ) : (
                <AppText type={TWENTY_FOUR} weight={PLAYFAIR_BOLD} color={WHITE} numberOfLines={1} style={styles.headerTitle}>
                    Messages
                </AppText>
            )}
            </View>
            <TouchableOpacity activeOpacity={0.7} onPress={toggleSearch} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={styles.searchToggle}>
                {searchOpen ? (
                    <CloseCross size={metrics.hp2_5} color={CREAM} thickness={2.2} />
                ) : (
                    <FastImage source={chatSearchIcon} resizeMode="contain" style={styles.searchIcon} />
                )}
            </TouchableOpacity>
        </ImageBackground>
    );
});

// The "New Matches" strip. Memoized so it keeps its horizontal scroll position and does not redraw while the user types
// in the search box.
const RecentMatchesStrip = memo(({ data, onOpenProfile, onOpenAll }: { data: any[]; onOpenProfile: (item: any) => void; onOpenAll: () => void }) => {
    const renderRecent = useCallback(({ item }: any) => {
        if (item?.__type === "MORE") {
            return (
                <TouchableOpacityView onPress={onOpenAll} style={[styles.newmatchContainer, { marginLeft: metrics.hp2, marginRight: metrics.hp2 }]}>
                    <PortraitAvatar
                        source={item?.avatarUrl ? { uri: item?.avatarUrl } : dummyProfileFor(item?.gender)}
                        style={styles.newMatchProfile}
                    >
                        {item.online ?
                            <View style={{ height: metrics.hp1, width: metrics.hp1, backgroundColor: "#26F600", borderRadius: metrics.hp50, position: "absolute", top: metrics.hp1, left: metrics.hp1 }} /> : <></>}
                        <View style={styles.moreOverlay}>
                            <AppText type={FORTEEN} color={WHITE} weight={INTER_BOLD}>
                                +{item.remaining}
                            </AppText>
                        </View>
                    </PortraitAvatar>
                    <AppText style={[styles.stripName, { marginTop: metrics.hp0_3 }]} numberOfLines={1} ellipsizeMode="tail" type={TWELVE} weight={INTER_SEMI_BOLD}>
                        {truncateText(item.username ? item.username : item.name, 10)}
                    </AppText>
                </TouchableOpacityView>
            );
        }
        return (
            <TouchableOpacityView onPress={() => onOpenProfile(item)} style={[styles.newmatchContainer, {
                marginLeft: data.length <= 3 ? metrics.hp2 : 0,
                marginRight: data.length > 3 ? metrics.hp2 : 0
            }]}>
                <PortraitAvatar source={profileImageSource(item)} style={styles.newMatchProfile} />
                <AppText style={[styles.stripName, { marginTop: metrics.hp1 }]} numberOfLines={1} ellipsizeMode="tail" type={TWELVE} weight={INTER_SEMI_BOLD}>
                    {truncateText(item.username ? item.username : item.name, 10)}
                </AppText>
            </TouchableOpacityView>
        );
    }, [data.length, onOpenAll, onOpenProfile]);

    if (data.length === 0) return null;
    return (
        // Space under the strip so the first chat row doesn't touch the names
        <View style={styles.recentStrip}>
            <View style={{ paddingHorizontal: metrics.hp2 }}>
                <View style={styles.newMatchTextContainer}>
                    <AppText type={TWELVE} weight={INTER_SEMI_BOLD} color={WHITE}>
                        {"  "}New Matches{"  "}
                    </AppText>
                </View>
            </View>
            <FlatList
                data={data}
                horizontal
                keyExtractor={recentKeyExtractor}
                showsHorizontalScrollIndicator={false}
                renderItem={renderRecent}
            />
        </View>
    );
});

/** Space kept free at the bottom for the bottom tab bar, which is drawn over the screen */

/** Icon in a #35343A circle, a peach line and an optional grey line: an empty tab */
const EmptyTab = ({ icon, title, subtitle }: { icon: any; title: string; subtitle?: string }) => (
    <View style={styles.emptyCenter}>
        <View style={styles.emptyCircle}>
            <FastImage source={icon} resizeMode="contain" style={styles.emptyIcon} />
        </View>
        <AppText type={FIFTEEN} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.emptyTitle}>
            {title}
        </AppText>
        {subtitle ? (
            <AppText type={FIFTEEN} weight={OUTFIT_REGULAR} color={WHITE} style={styles.emptySubtitle}>
                {subtitle}
            </AppText>
        ) : null}
    </View>
);

/** Nothing matches the search (any tab): the search icon in the circle and what was searched for */
const SearchEmpty = ({ query }: { query: string }) => (
    <EmptyTab
        icon={chatSearchIcon}
        title="No results found"
        subtitle={`We couldn’t find anyone named “${query}”.\nCheck the spelling or try another name.`}
    />
);

/** Empty Sent / Received: the icon in the middle, and what requests are in a note at the bottom */
const EmptyRequests = ({ kind, query }: { kind: RequestKind; query: string }) => {
    const tabBarSpace = useTabBarSpace();
    return query ? (
        <View style={styles.emptySearch}>
            <SearchEmpty query={query} />
        </View>
    ) : (
    <View style={[styles.emptyRequests, { paddingBottom: tabBarSpace + metrics.hp1_5 }]}>
        <EmptyTab icon={kind === "sent" ? chatEmptySent : chatEmptyReceived} title="You have no message request." />
        <View style={styles.infoBox}>
            <FastImage source={chatInfoIcon} resizeMode="contain" style={styles.infoIcon} />
            <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.infoText}>
                Requests are the messages from people you haven’t liked. They can’t see whether you’ve read them.
            </AppText>
        </View>
    </View>
    );
};

/** One request list (Sent or Received) */
const RequestList = ({ data, renderItem, empty, refreshControl, topSpace, onScroll, onEndReached }: { data: any[]; renderItem: any; empty: React.ReactElement; refreshControl: React.ReactElement; topSpace: number; onScroll: (event: any) => void; onEndReached: () => void }) => (
    <Animated.FlatList
        onScroll={onScroll}
        // Sent and Received come from the same paged chats list: reaching the end loads its next page
        onEndReached={onEndReached}
        onEndReachedThreshold={0.5}
        scrollEventThrottle={16}
        data={data}
        renderItem={renderItem}
        keyExtractor={chatKeyExtractor}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={empty}
        // Empty: the list fills the screen so the empty message can sit in the middle of it
        contentContainerStyle={[data.length ? styles.requestsContent : styles.requestsContentEmpty, { paddingTop: topSpace }]}
        refreshControl={refreshControl as any}
    />
);

const recentKeyExtractor = (item: any, idx: number) => item?.__type === "MORE" ? `more-${idx}` : String(item?.userId || item?._id || idx);
const chatKeyExtractor = (item: any) => item.matchId || item.userId || "bot";
const NO_ITEMS: any[] = [];
/** A refetch on every visit is only needed when the data is older than this (the socket keeps the lists fresh meanwhile) */
const REFETCH_AFTER_MS = 10 * 1000;
/** How many chats at the top get their history fetched ahead of time */
const PREFETCH_TOP_CHATS = 6;

const ChatsScreen = () => {
    const isFoucse = useIsFocused()
    const tabBarSpace = useTabBarSpace();
    const [search, setSearch] = useState("");
    /** Height of the floating Chats | Sent | Received row: the lists leave that much room above their first row */
    const [tabsHeight, setTabsHeight] = useState(0);
    const newMatches = useSelector((state: any) => state.auth.newMatches);
    const recentMatches = useSelector((state: any) => state.auth.recentMatches);
    const userData = useSelector((state: any) => state.auth.userData);
    const dispatch = useDispatch();
    // Only the very first visit has nothing cached to show; later visits refresh silently in the background.
    const [isFirstLoad, setIsFirstLoad] = useState(
        () => !(newMatches?.length || recentMatches?.length)
    );
    const lastFetchAtRef = useRef(0);
    /** Paging of the chats list (see loadMoreChats) */
    const hasMoreChatsRef = useRef(true);
    const loadingMoreChatsRef = useRef(false);
    useEffect(() => {
        if (!isFoucse) return;
        // Wait for the screen transition to finish (coming back from a chat slides this screen in) and skip the request
        // when the lists were fetched a moment ago: the new data re-renders the list in the middle of the animation.
        const handle = InteractionManager.runAfterInteractions(() => {
            if (Date.now() - lastFetchAtRef.current < REFETCH_AFTER_MS && !isFirstLoad) return;
            lastFetchAtRef.current = Date.now();
            hasMoreChatsRef.current = true;
            Promise.all([dispatch(getNewMatches()), dispatch(getRecentMatches())]).finally(() => setIsFirstLoad(false));
        });
        return () => handle.cancel();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isFoucse, dispatch]);

    // ---- Paging (like Home's feed): reaching the end of a list loads the next page of chats (skip = chats loaded so far,
    // limit = MATCHES_PAGE_LIMIT). Fewer than a page back means there is nothing more. ----
    const loadMoreChats = useCallback(async () => {
        if (loadingMoreChatsRef.current || !hasMoreChatsRef.current || !newMatches?.length) return;
        loadingMoreChatsRef.current = true;
        try {
            const received = await dispatch(getNewMatches({ append: true }));
            // A failed request (null) says nothing about the end: the next scroll tries again
            if (typeof received === "number" && received < MATCHES_PAGE_LIMIT) hasMoreChatsRef.current = false;
        } finally {
            loadingMoreChatsRef.current = false;
        }
    }, [dispatch, newMatches?.length]);

    // Pull to refresh: reloads both the chats list and the new matches row
    const [refreshing, setRefreshing] = useState(false);
    const onRefresh = useCallback(() => {
        if (refreshing) return;
        setRefreshing(true);
        lastFetchAtRef.current = Date.now();
        hasMoreChatsRef.current = true;
        Promise.all([dispatch(getNewMatches()), dispatch(getRecentMatches())])
            .catch(() => {})
            .finally(() => setRefreshing(false));
    }, [dispatch, refreshing]);
    const refreshControl = (
        <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#E6B7A8"]} // Android
            tintColor="#E6B7A8" // iOS
            progressBackgroundColor="#212123"
            // Below the floating Chats | Sent | Received row
            progressViewOffset={tabsHeight}
        />
    );

    const normalize = useCallback((v: any) => String(v ?? "").toLowerCase(), []);
    const query = useMemo(() => normalize(search).trim(), [normalize, search]);

    // Pinned chats first (newest pin on top), then the rest in the server's order. Pins are kept on this phone.
    const { pinnedIds } = usePinnedChats(userData?._id);
    const sortedChats = useMemo(() => {
        const list: any[] = newMatches || [];
        if (!pinnedIds.length) return list;
        const rank = new Map(pinnedIds.map((id, index) => [id, index]));
        const pinned = list.filter((chat) => rank.has(String(chat?.matchId))).sort((a, b) => (rank.get(String(a.matchId)) ?? 0) - (rank.get(String(b.matchId)) ?? 0));
        const rest = list.filter((chat) => !rank.has(String(chat?.matchId)));
        return [...pinned, ...rest];
    }, [newMatches, pinnedIds]);

    const filteredChats = useMemo(() => {
        const list = sortedChats;
        if (!query) return list;
        return list.filter((c: any) => {
            return (
                normalize(c?.name).includes(query) ||
                normalize(c?.username).includes(query)
            );
        });
    }, [sortedChats, normalize, query]);

    // Chats tab: real conversations. Requests tab: chats that are still only a crush note, split into the ones sent
    // to me and the ones I sent.
    const [tab, setTab] = useState<ChatsTab>("chats");
    // ---- Chats | Sent | Received row: floats over the lists, slides away while scrolling down, back on scrolling up
    // (like Home's top bar). The "Messages" header above it stays. ----
    const tabsOffset = useSharedValue(0);
    const tabsHiddenRef = useRef(false);
    const lastOffsetsRef = useRef<Record<string, number>>({});
    const setTabsHidden = useCallback(
        (hidden: boolean) => {
            if (tabsHiddenRef.current === hidden) return;
            tabsHiddenRef.current = hidden;
            tabsOffset.value = withTiming(hidden ? -tabsHeight : 0, { duration: 200 });
        },
        [tabsOffset, tabsHeight]
    );
    const tabsAnimatedStyle = useAnimatedStyle(() => ({ transform: [{ translateY: tabsOffset.value }] }));
    const scrollHandlerFor = useCallback(
        (key: string) => (event: any) => {
            const offset = event.nativeEvent.contentOffset.y;
            const delta = offset - (lastOffsetsRef.current[key] ?? 0);
            lastOffsetsRef.current[key] = offset;
            if (offset <= 0 || delta < -TABS_SCROLL_THRESHOLD) setTabsHidden(false);
            else if (delta > TABS_SCROLL_THRESHOLD && offset > tabsHeight) setTabsHidden(true);
        },
        [setTabsHidden, tabsHeight]
    );
    const onScrollChats = useMemo(() => scrollHandlerFor("chats"), [scrollHandlerFor]);
    const onScrollSent = useMemo(() => scrollHandlerFor("sent"), [scrollHandlerFor]);
    const onScrollReceived = useMemo(() => scrollHandlerFor("received"), [scrollHandlerFor]);
    // Each tab's list stays mounted once opened (just hidden), so switching tabs is instant instead of rebuilding a list
    const [openedTabs, setOpenedTabs] = useState<Set<ChatsTab>>(() => new Set<ChatsTab>(["chats"]));
    const changeTab = useCallback((next: ChatsTab) => {
        setOpenedTabs((previous) => (previous.has(next) ? previous : new Set(previous).add(next)));
        setTab(next);
        setTabsHidden(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const { chatList, receivedRequests, sentRequests, receivedCount } = useMemo(() => {
        const myId = userData?._id;
        const chats: any[] = [];
        const received: any[] = [];
        const sent: any[] = [];
        filteredChats.forEach((chat: any) => {
            if (!isRequestChat(chat)) chats.push(chat);
            else if (isSentRequest(chat, myId)) sent.push(chat);
            else received.push(chat);
        });
        // The badge on the tab counts all requests waiting for me, not only the ones matching the search
        const allReceived = (sortedChats as any[]).filter((chat) => isReceivedRequest(chat, myId)).length;
        return { chatList: chats, receivedRequests: received, sentRequests: sent, receivedCount: allReceived };
    }, [filteredChats, sortedChats, userData?._id]);

    const recentPreviewData = useMemo(() => {
        // Copy before reversing: Array.reverse() mutates in place, which would silently flip the Redux state.
        const list = [...(recentMatches ?? [])].reverse();
        if (list.length <= 3) return list;

        const remaining = list.length - 3;
        const fourth = list[3];
        return [
            {
                __type: "MORE",
                remaining,
                avatarUrl: profilePhotoUrl(fourth),
                gender: fourth?.gender,
                name: fourth?.name,
            },
            list[0],
            list[1],
            list[2],
        ].filter(Boolean);
    }, [recentMatches]);

    const openAllMatches = useCallback(() => {
        NavigationService.navigate(NAVIGATION_ALL_MATCHES_SCREEN);
    }, []);

    const noSearchFound = useCallback(() => (
        <View style={styles.emptySearch}>
            <SearchEmpty query={search.trim()} />
        </View>
    ), [search]);

    const botChatItem = useMemo(() => {
        return {
            __type: "BOT",
            userId: "parpple-bot",
            name: "Parpple",
            username: "Parpple",
            profilePicture: null,
            unreadCount: 1,
            lastMessage: {
                text: "Welcome to Parpple! This is where meaningful conversations begin—be genuine, stay respectful, and enjoy getting to know someone new.",
                createdAt: new Date().toISOString(),
            },
        };
    }, []);
    const onSubmit = useCallback((item: any) => {
        dispatch(openMatchChat(item));
    }, [dispatch]);
    const openChatRow = useCallback(
        (item: any) => (item?.__type === "BOT" ? NavigationService.navigate(NAVIGATION_BOT_CHAT_SCREEN) : onSubmit(item)),
        [onSubmit]
    );
    const showCrushBadge = userData?.subscription?.plan !== "PLATINUM";

    const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

    // Head start for the chats at the top: their history is fetched in the background (after the screen settles),
    // so opening one shows the messages straight away
    useEffect(() => {
        if (!isFoucse || !chatList.length) return;
        const handle = InteractionManager.runAfterInteractions(() => {
            // Only the top chats (what the user opens next): each loaded page used to start downloads for chats far
            // down the list, while the user was scrolling
            prefetchChatHistories(chatList.slice(0, PREFETCH_TOP_CHATS));
        });
        return () => handle.cancel();
    }, [isFoucse, chatList]);

    const renderItemChats = useCallback(
        ({ item }: any) => (
            <ChatRow
                item={item}
                isBot={item?.__type === "BOT"}
                userId={userData?._id}
                showCrushBadge={showCrushBadge}
                onOpen={openChatRow}
                isPinned={pinnedSet.has(String(item?.matchId))}
            />
        ),
        [userData?._id, showCrushBadge, openChatRow, pinnedSet]
    );

    const renderRequestRow = useCallback(
        (kind: RequestKind) => ({ item }: any) => (
            <ChatRow
                item={item}
                isBot={false}
                userId={userData?._id}
                showCrushBadge={showCrushBadge}
                onOpen={openChatRow}
                isPinned={pinnedSet.has(String(item?.matchId))}
                requestKind={kind}
            />
        ),
        [userData?._id, showCrushBadge, openChatRow, pinnedSet]
    );
    const renderSentRow = useMemo(() => renderRequestRow("sent"), [renderRequestRow]);
    const renderReceivedRow = useMemo(() => renderRequestRow("received"), [renderRequestRow]);
    const noRequests = useCallback((kind: RequestKind) => <EmptyRequests kind={kind} query={search.trim()} />, [search]);
    const chatsEmpty = useMemo(
        () => <EmptyTab icon={chatEmptyChats} title="You have no messages yet." subtitle="When you got match your chats will appear here." />,
        []
    );
    const noSentRequests = useMemo(() => noRequests("sent"), [noRequests]);
    const noReceivedRequests = useMemo(() => noRequests("received"), [noRequests]);

    // Kept as one memoized element so the strip is not rebuilt on every key typed in the search box
    const listHeader = useMemo(
        () => (
            <>
                <RecentMatchesStrip data={recentPreviewData} onOpenProfile={onSubmit} onOpenAll={openAllMatches} />
            </>
        ),
        [recentPreviewData, onSubmit, openAllMatches]
    );

    const botData = useMemo(
        () => (query ? (normalize(botChatItem.name).includes(query) ? [botChatItem] : NO_ITEMS) : [botChatItem]),
        [query, normalize, botChatItem]
    );

    return (
        <AppSafeAreaView color={newColor.blackNew}>
            <View style={styles.screen}>
                {/* Search lives in the header: the search icon swaps the "Messages" title for a search box */}
                <ChatsHeader
                    searchValue={search}
                    onSearchChange={setSearch}
                    // Nothing to search until there is at least one match
                    searchEditable={!!newMatches?.length}
                />
                <View style={styles.listArea}>
                {isFirstLoad && !newMatches?.length ? (
                    <View style={styles.firstLoadContainer}>
                        <ActivityIndicator size="small" color={colors.white} />
                    </View>
                ) : (
                <>
                {/* Chats */}
                <View style={[styles.pane, tab !== "chats" && styles.paneHidden]}>
                {chatList.length === 0 && !query ? (
                    // No conversations yet (none at all, or only requests): the Parpple welcome chat
                    <FlatList
                        key="chats-bot"
                        data={botData}
                        renderItem={renderItemChats}
                        keyExtractor={chatKeyExtractor}
                        ListEmptyComponent={query ? noSearchFound : null}
                        ListHeaderComponent={listHeader}
                        // No conversations yet: under the Parpple chat, the empty message in the middle of the space left
                        ListFooterComponent={chatsEmpty}
                        ListFooterComponentStyle={styles.chatsEmptyFooter}
                        contentContainerStyle={[styles.chatsEmptyContent, { paddingTop: tabsHeight, paddingBottom: tabBarSpace + metrics.hp1_5 }]}
                        showsVerticalScrollIndicator={false}
                        refreshControl={refreshControl}
                        onScroll={onScrollChats}
                        scrollEventThrottle={16}
                    />
                ) : (
                    <Animated.FlatList
                        key="chats"
                        data={chatList}
                        renderItem={renderItemChats}
                        keyExtractor={chatKeyExtractor}
                        showsVerticalScrollIndicator={false}
                        ListEmptyComponent={noSearchFound}
                        ListHeaderComponent={listHeader}
                        contentContainerStyle={{ paddingTop: tabsHeight, paddingBottom: tabBarSpace + metrics.hp10 }}
                        onScroll={onScrollChats}
                        scrollEventThrottle={16}
                        initialNumToRender={12}
                        maxToRenderPerBatch={10}
                        windowSize={9}
                        refreshControl={refreshControl}
                        onEndReached={loadMoreChats}
                        onEndReachedThreshold={0.5}
                    />
                )}
                </View>
                {/* Sent / Received requests: mounted the first time they are opened */}
                {openedTabs.has("sent") ? (
                    <View style={[styles.pane, tab !== "sent" && styles.paneHidden]}>
                        <RequestList data={sentRequests} renderItem={renderSentRow} empty={noSentRequests} refreshControl={refreshControl} topSpace={tabsHeight} onScroll={onScrollSent} onEndReached={loadMoreChats} />
                    </View>
                ) : null}
                {openedTabs.has("received") ? (
                    <View style={[styles.pane, tab !== "received" && styles.paneHidden]}>
                        <RequestList data={receivedRequests} renderItem={renderReceivedRow} empty={noReceivedRequests} refreshControl={refreshControl} topSpace={tabsHeight} onScroll={onScrollReceived} onEndReached={loadMoreChats} />
                    </View>
                ) : null}
                </>
                )}
                {/* Chats | Sent | Received, floating over the lists (slides up under the header while scrolling down) */}
                <Animated.View
                    style={[styles.tabsOverlay, tabsAnimatedStyle]}
                    onLayout={(event) => setTabsHeight(event.nativeEvent.layout.height)}
                >
                    <ChatsTabs tab={tab} onChange={changeTab} receivedCount={receivedCount} />
                </Animated.View>
                </View>
            </View>

        </AppSafeAreaView>
    )
};
export default ChatsScreen;
const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: "#212123",
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: metrics.hp2,
        paddingBottom: TOP_BAR_PADDING_BOTTOM - TOP_BAR_CONTENT_SHIFT,
    },
    headerLeft: {
        flex: 1,
        height: metrics.hp4,
        justifyContent: "center",
    },
    headerTitle: {
        color: CREAM,
        marginTop:-metrics.hp1,
    },
    searchToggle: {
        height: metrics.hp4_5,
        width: metrics.hp4_5,
        alignItems: "center",
        justifyContent: "center",
        marginLeft: metrics.hp2,
    },
    searchIcon: {
        height: metrics.hp3_5,
        width: metrics.hp3_5,
    },
    // Takes the title's place
    searchBox: {
        flexDirection: "row",
        alignItems: "center",
        height: "100%",
    },
    searchBoxIcon: {
        height: metrics.hp2_7,
        width: metrics.hp2_7,
        marginRight: metrics.hp1,
    },
    searchInput: {
        flex: 1,
        paddingVertical: 0,
        fontSize: fontSize(15),
        fontFamily: OutfitRegular,
        color: CREAM,
    },
    // The lists and the floating tab row; clips the row as it slides up under the header
    listArea: {
        flex: 1,
        overflow: "hidden",
    },
    tabsOverlay: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        backgroundColor: "#212123",
        zIndex: 10,
    },
    // Chats | Sent | Received
    tabsRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: metrics.hp1,
        paddingHorizontal: metrics.hp2,
        paddingTop: metrics.hp1_5,
        paddingBottom: metrics.hp1,
    },
    tabPill: {
        height: metrics.hp4_5,
        minWidth: metrics.hp9,
        paddingHorizontal: metrics.hp2,
        alignItems: "center",
        justifyContent: "center",
    },
    // Count of requests waiting for me, on the top-right corner of "Received"
    tabCount: {
        position: "absolute",
        top: -metrics.hp1,
        right: -metrics.hp0_8,
        minWidth: metrics.hp2_7,
        height: metrics.hp2_7,
        borderRadius: metrics.hp50,
        paddingHorizontal: metrics.hp0_5,
        backgroundColor: CREAM,
        alignItems: "center",
        justifyContent: "center",
    },
    // Centred in the space under Received / Sent (a little above the middle, clear of the bottom tab bar)
    emptyRequests: {
        flex: 1,
    },
    // "No results found": in the upper part of the list, clear of the keyboard
    emptySearch: {
        paddingTop: metrics.hp8,
    },
    emptyCenter: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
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
    // The note about requests, at the bottom of an empty Sent / Received
    infoBox: {
        flexDirection: "row",
        marginHorizontal: metrics.hp2,
        paddingHorizontal: metrics.hp1_5,
        paddingVertical: metrics.hp1_5,
        borderRadius: metrics.hp2,
        backgroundColor: "#372B27",
    },
    infoIcon: {
        height: metrics.hp2,
        width: metrics.hp2,
        marginTop: 1,
        marginRight: metrics.hp1,
    },
    infoText: {
        flex: 1,
        color: "#B5ADA6",
        lineHeight: 18,
    },
    chatsEmptyContent: {
        flexGrow: 1,
    },
    chatsEmptyFooter: {
        flex: 1,
    },
    pane: {
        flex: 1,
    },
    // A tab's list that is not showing: kept mounted (scroll position and rows stay ready) but takes no space
    paneHidden: {
        display: "none",
    },
    requestsContent: {
        paddingBottom: metrics.hp20,
    },
    requestsContentEmpty: {
        flexGrow: 1,
    },
    timeRow: {
        flexDirection: "row",
        alignItems: "center",
        flexShrink: 0,
    },
    // Unmatch popup: same as the one in a chat
    centeredView: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: colors.transparentBlack,
        paddingHorizontal: metrics.hp2,
    },
    confirmContainer: {
        height: metrics.hp40,
        backgroundColor: "#212123",
        width: Screen.Width / 1.20,
        borderRadius: metrics.hp2,
    },
    bdyBack: {
        height: metrics.hp17,
        borderTopRightRadius: metrics.hp2,
        borderTopLeftRadius: metrics.hp2,
    },
    ediButton: {
        height: metrics.hp5,
        borderWidth: 1,
        borderColor: "#E6B7A810",
        borderRadius: metrics.hp4,
        alignItems: "center",
        justifyContent: "center",
        width: "40%",
        alignSelf: "center",
    },
    firstLoadContainer: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
    }, numberCount: {
        height: metrics.hp2,
        borderRadius: metrics.hp3,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.singleButtonGreen,
        paddingHorizontal: metrics.hp0_7
    },
    recentStrip: {
        marginBottom: metrics.hp2,
    },
    newMatchTextContainer: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: metrics.hp1
    },
    newMatchProfile: {
        height: metrics.hp9,
        width: metrics.hp9,
        borderRadius: metrics.hp50,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden"
    },
    newmatchContainer: {
        marginTop: metrics.hp2,
        alignItems: "center",
        justifyContent: "center"
    },
    // Outer box of a row (what is pressed); the inner box holds the content, on the unread background or not
    chatListContainer: {
        marginHorizontal: metrics.hp1_5,
        marginBottom: metrics.hp1,
    },
    // Same inner padding for read and unread rows, so the photos line up whether or not the row has the box
    rowInner: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: metrics.hp1,
        paddingVertical: metrics.hp1_5,
    },
    rowMain: {
        flexDirection: "row",
        alignItems: "center",
        flex: 1,
    },
    rowLine: {
        flexDirection: "row",
        alignItems: "center",
    },
    rowSecondLine: {
        marginTop: metrics.hp0_3,
    },
    // Name and message take the room left; the date / badges next to them never shrink
    rowName: {
        flex: 1,
        color: CREAM,
        textTransform: "capitalize",
        marginRight: metrics.hp1,
    },
    waitingRow: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        marginRight: metrics.hp1,
    },
    clockIcon: {
        height: metrics.hp1_8,
        width: metrics.hp1_8,
    },
    waitingText: {
        color: MUTED,
        marginLeft: metrics.hp0_5,
    },
    rowMessage: {
        flex: 1,
        color: MUTED,
        marginRight: metrics.hp1,
    },
    badges: {
        flexDirection: "row",
        alignItems: "center",
        flexShrink: 0,
    },
    rowTime: {
        color: MUTED,
    },
    countBadge: {
        minWidth: metrics.hp2_7,
        height: metrics.hp2_7,
        borderRadius: metrics.hp50,
        paddingHorizontal: metrics.hp0_5,
        backgroundColor: ACCENT,
        alignItems: "center",
        justifyContent: "center",
        marginLeft: metrics.hp0_5,
    },
    onlineDot: {
        height: metrics.hp2,
        width: metrics.hp2,
        borderRadius: metrics.hp50,
        backgroundColor: "#39E75F",
        borderWidth: metrics.hp0_4,
        borderColor: "#2A2A2C",
        position: "absolute",
        top: 0,
        left: metrics.hp0_5,
    },
    messageContainer: {
        marginLeft: metrics.hp1_2,
        // Takes only the space left next to the avatar and the time column, so long text is cut with "..."
        flex: 1,
    },
    // Name under a "New Matches" photo: never wider than the photo, so neighbours don't overlap
    stripName: {
        color: colors.white,
        maxWidth: metrics.hp9,
        textAlign: "center",
    }, moreOverlay: {
        height: metrics.hp9,
        width: metrics.hp9,
        borderRadius: metrics.hp50,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#00000070",
        overflow: "hidden"
    },
})