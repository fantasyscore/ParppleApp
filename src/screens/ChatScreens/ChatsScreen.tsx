import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AppSafeAreaView } from "../../common/AppSafeAreaView";
import { ActivityIndicator, FlatList, Image, ImageBackground, Keyboard, RefreshControl, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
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
import { NAVIGATION_ALL_MATCHES_SCREEN, NAVIGATION_BOT_CHAT_SCREEN, NAVIGATION_SUBSCRIPTION_SCREEN } from "../../navigation/routes";
import FrameButton from '../../components/Onboarding/FrameButton';
import { areChatsLocked, LOCKED_CHAT_NAME } from '../../utils/profile';
import { useDispatch, useSelector, useStore } from "react-redux";
import { getNewMatches, getRecentMatches, MATCHES_PAGE_LIMIT, openMatchChat, PREFETCH_TOP_CHATS, prefetchChatHistories, wasChatScreenJustLeft } from "../../actions/authActions";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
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

// ---- Locked chats (a man without a subscription, see areChatsLocked): like the hidden "Likes You" list, the person
// stays hidden (blurred photo, "Mysterious Girl" for the name, grey bars for the message) and a tap opens the subscription ----
const LOCKED_NAME = LOCKED_CHAT_NAME;
/** Shorter, for the New Matches strip (its names are cut at 10 characters) */
const LOCKED_STRIP_NAME = 'Mysterious';
const goToSubscription = () => NavigationService.navigate(NAVIGATION_SUBSCRIPTION_SCREEN);

/** The person's photo blurred beyond recognition; the placeholder for their gender (blurred too) when they have none */
const LockedAvatar = ({ url, gender, children }: { url?: string; gender?: string; children?: React.ReactNode }) => (
    <View style={styles.newMatchProfile}>
        {/* resizeMethod "resize": decoded at the avatar's size, not the full photo, before blurring (it is blurred beyond
            recognition anyway); a list of locked chats decoded every full photo */}
        <Image source={url ? { uri: url } : dummyProfileFor(gender)} blurRadius={40} resizeMethod="resize" style={styles.lockedAvatarImage} />
        {children}
    </View>
);

/** Grey bars where the last message would be */
const LockedMessageBars = () => (
    <View style={styles.lockedBars}>
        <View style={[styles.lockedBar, { width: metrics.hp7_5 }]} />
        <View style={[styles.lockedBar, { width: metrics.hp10_5 }]} />
    </View>
);

/** A chat row's box: unread chats sit on the lighter rounded background, read ones on nothing */
const RowSurface = ({ unread, children }: { unread: boolean; children: React.ReactNode }) =>
    unread ? (
        <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={styles.rowInner}>
            {children}
        </ImageBackground>
    ) : (
        <View style={styles.rowInner}>{children}</View>
    );

const ChatRow = memo(({ item, isBot, userId, showCrushBadge, onOpen, isPinned, requestKind, locked }: {
    item: any;
    isBot: boolean;
    userId?: string;
    showCrushBadge: boolean;
    onOpen: (item: any) => void;
    /** Chats pinned earlier still show the pin and stay on top (pinning from the row was removed) */
    isPinned: boolean;
    /** Set on the Requests tab: the row shows the request's state instead of unread / "Your Turn" */
    requestKind?: RequestKind;
    /** Who the chat is with stays hidden (see areChatsLocked); never set on the Parpple chat */
    locked?: boolean;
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
                    {locked ? (
                        <LockedAvatar url={profilePhotoUrl(item)} gender={item?.gender} />
                    ) : (
                        <PortraitAvatar
                            source={isBot ? parppleBotAvatar : profileImageSource(item)}
                            style={styles.newMatchProfile}
                        />
                    )}
                    {item.online && !isBot && !locked ? <View style={styles.onlineDot} /> : null}
                </View>
                <View style={styles.messageContainer}>
                    {/* Name and date on one line, message and badges on the next: the date always sits level with the
                        name, and a long name / message ends in "..." before reaching it */}
                    <View style={styles.rowLine}>
                        <AppText style={styles.rowName} numberOfLines={1} ellipsizeMode="tail" type={EIGHTEEN} weight={OUTFIT_MEDIUM} color={WHITE}>
                            {locked ? LOCKED_NAME : item.username ? item.username : item.name}
                        </AppText>
                        <View style={styles.timeRow}>
                            {isPinned ? <PinIcon size={12} color="#E6B7A8" /> : null}
                            <AppText type={TWELVE} weight={OUTFIT_MEDIUM} color={WHITE} style={styles.rowTime}>
                                {isPinned && timeLabel ? " " : ""}{timeLabel}
                            </AppText>
                        </View>
                    </View>
                    <View style={[styles.rowLine, styles.rowSecondLine]}>
                        {locked ? (
                            <View style={styles.lockedMessage}>
                                <LockedMessageBars />
                            </View>
                        ) : requestKind === "sent" ? (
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
const ChatsHeader = memo(({ searchValue, onSearchChange, searchEditable, locked }: { searchValue: string; onSearchChange: (text: string) => void; searchEditable: boolean; locked?: boolean }) => {
    const insets = useSafeAreaInsets();
    const [searchOpen, setSearchOpen] = useState(false);
    const toggleSearch = () => {
        // Locked chats (see areChatsLocked): searching by name would show who they are, so the icon opens the plans
        if (locked && !searchOpen) {
            goToSubscription();
            return;
        }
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
const RecentMatchesStrip = memo(({ data, onOpenProfile, onOpenAll, locked }: { data: any[]; onOpenProfile: (item: any) => void; onOpenAll: () => void; locked?: boolean }) => {
    const renderRecent = useCallback(({ item }: any) => {
        if (item?.__type === "MORE") {
            return (
                <TouchableOpacityView onPress={onOpenAll} style={[styles.newmatchContainer, { marginLeft: metrics.hp2, marginRight: metrics.hp2 }]}>
                    {locked ? (
                        <LockedAvatar url={item?.avatarUrl} gender={item?.gender}>
                            <View style={[styles.moreOverlay, StyleSheet.absoluteFill]}>
                                <AppText type={FORTEEN} color={WHITE} weight={INTER_BOLD}>
                                    +{item.remaining}
                                </AppText>
                            </View>
                        </LockedAvatar>
                    ) : (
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
                    )}
                    <AppText style={[styles.stripName, { marginTop: metrics.hp0_3 }]} numberOfLines={1} ellipsizeMode="tail" type={TWELVE} weight={INTER_SEMI_BOLD}>
                        {locked ? LOCKED_STRIP_NAME : truncateText(item.username ? item.username : item.name, 10)}
                    </AppText>
                </TouchableOpacityView>
            );
        }
        return (
            <TouchableOpacityView onPress={() => onOpenProfile(item)} style={[styles.newmatchContainer, {
                marginLeft: data.length <= 3 ? metrics.hp2 : 0,
                marginRight: data.length > 3 ? metrics.hp2 : 0
            }]}>
                {locked ? <LockedAvatar url={profilePhotoUrl(item)} gender={item?.gender} /> : <PortraitAvatar source={profileImageSource(item)} style={styles.newMatchProfile} />}
                <AppText style={[styles.stripName, { marginTop: metrics.hp1 }]} numberOfLines={1} ellipsizeMode="tail" type={TWELVE} weight={INTER_SEMI_BOLD}>
                    {locked ? LOCKED_STRIP_NAME : truncateText(item.username ? item.username : item.name, 10)}
                </AppText>
            </TouchableOpacityView>
        );
    }, [data.length, onOpenAll, onOpenProfile, locked]);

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
const RequestList = memo(function RequestList({ data, renderItem, empty, refreshControl, topSpace, onScroll, onEndReached, active, scrollState, chatsCount, recheck, isScreenShown }: {
    data: any[];
    renderItem: any;
    empty: React.ReactElement;
    refreshControl: React.ReactElement;
    topSpace: number;
    onScroll: (event: any) => void;
    /** Loads the next page of chats (a stable function: it doesn't change with the chats list) */
    onEndReached: () => Promise<PageResult>;
    /** This list's tab is the one selected */
    active: boolean;
    scrollState: ListScrollState;
    /** How many chats are loaded: a page added (or a refresh changed the count), so the list checks again */
    chatsCount: number;
    /** Bumped when the list should check again without a change in count (the screen shows again, a pull to refresh) */
    recheck: number;
    /** The screen is showing (not a chat or another screen over it) */
    isScreenShown: () => boolean;
}) {
    // Sent and Received come from the same paged chats list: reaching the end loads its next page, but only once the
    // user has scrolled this list themselves. Just opening the tab (a short list "reaches its end" at once) used to load
    // a page of chats, which re-laid out the whole Chats list behind it.
    const [userScrolled, setUserScrolled] = useState(false);
    const onScrollBeginDrag = useCallback(() => {
        setUserScrolled(true);
        scrollState.onScrollBeginDrag();
    }, [scrollState]);
    // Not showing (another tab is selected): the rows stay as they were, see useHeldWhileHidden
    const shownData = useHeldWhileHidden(data, active);
    // A list that fits on the screen can't be scrolled (on Android no drag even starts), so its end could never be
    // reached by the user: while it fits, the next page of chats is loaded on its own, until the list fills the screen
    // or there are no more pages. Only while this tab shows and nothing is open over the screen: the pages used to load
    // under an open chat, one after the other, and a failed page was asked for again at once, without end (no network,
    // or a server error past the last page), which kept the JS thread busy and froze the chat in front.
    const [listHeight, setListHeight] = useState(0);
    const [contentHeight, setContentHeight] = useState(0);
    const fitsOnScreen = listHeight > 0 && contentHeight > 0 && contentHeight <= listHeight;
    // Bumped to check again: after a page that added chats (its own update came while it was still loading, so that
    // check did nothing), and when a failed page is retried
    const [pageCheck, setPageCheck] = useState(0);
    const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const failuresRef = useRef(0);
    useEffect(() => () => {
        if (retryTimerRef.current) {
            clearTimeout(retryTimerRef.current);
        }
    }, []);
    useEffect(() => {
        if (!active || !fitsOnScreen || !isScreenShown()) {
            return;
        }
        onEndReached().then((result) => {
            if (result === 'loaded') {
                failuresRef.current = 0;
                setPageCheck((count) => count + 1);
            } else if (result === 'failed') {
                // Asked again later, waiting longer after each failure: never back to back
                const wait = Math.min(PAGE_RETRY_MAX_MS, PAGE_RETRY_FIRST_MS * 2 ** failuresRef.current);
                failuresRef.current += 1;
                if (retryTimerRef.current) {
                    clearTimeout(retryTimerRef.current);
                }
                retryTimerRef.current = setTimeout(() => {
                    retryTimerRef.current = null;
                    setPageCheck((count) => count + 1);
                }, wait);
            } else if (result === 'none') {
                failuresRef.current = 0;
            }
        }).catch(() => undefined);
    }, [active, fitsOnScreen, onEndReached, pageCheck, chatsCount, recheck, isScreenShown]);
    const onListLayout = useCallback((event: any) => setListHeight(event.nativeEvent.layout.height), []);
    const onContentSizeChange = useCallback((_width: number, height: number) => setContentHeight(height), []);
    const contentContainerStyle = useMemo(
        // Empty: the list fills the screen so the empty message can sit in the middle of it
        () => [shownData.length ? styles.requestsContent : styles.requestsContentEmpty, { paddingTop: topSpace }],
        [shownData.length, topSpace]
    );
    return (
    // React Native's own FlatList, like the Chats list: Reanimated's wraps every row in an animated view of its own,
    // which did extra work for every row on every update (a chat moving up), and no Reanimated feature is used here
    <FlatList
        onScroll={onScroll}
        onScrollBeginDrag={onScrollBeginDrag}
        onScrollEndDrag={scrollState.onScrollEndDrag}
        onMomentumScrollBegin={scrollState.onMomentumScrollBegin}
        onMomentumScrollEnd={scrollState.onMomentumScrollEnd}
        // A hidden tab's list gets no edge callback at all (a callback it isn't allowed to run would still count as
        // "sent" for its length and never come again)
        onEndReached={active && userScrolled ? onEndReached : undefined}
        onEndReachedThreshold={0.5}
        onLayout={onListLayout}
        onContentSizeChange={onContentSizeChange}
        scrollEventThrottle={16}
        data={shownData}
        renderItem={renderItem}
        keyExtractor={chatKeyExtractor}
        showsVerticalScrollIndicator={false}
        // Same as the chats list: a request moving to the top doesn't move the rows on screen
        maintainVisibleContentPosition={CHATS_KEEP_POSITION}
        removeClippedSubviews={false}
        ListEmptyComponent={empty}
        contentContainerStyle={contentContainerStyle}
        refreshControl={refreshControl as any}
    />
    );
});

/** Scroll-state callbacks shared by the lists: while a finger or a fling moves a list, list updates wait (see below) */
type ListScrollState = {
    onScrollBeginDrag: () => void;
    onScrollEndDrag: () => void;
    onMomentumScrollBegin: () => void;
    onMomentumScrollEnd: () => void;
};
/** After a finger lets go, a fling may start: updates wait this long for it before being shown */
const SCROLL_SETTLE_MS = 150;
/** A fling that sent no scroll event for this long has stopped (its end event can go missing, see scrollHandlerFor) */
const FLING_IDLE_MS = 500;
/** The open chat moving to the top waits this long for more messages before the list behind it is updated (once) */
const SHOW_BEHIND_AFTER_MS = 300;
/**
 * What asking for the next page of chats did: "loaded" a page that added chats, "none" (no more pages, or a page with
 * only chats the list already has), "failed" (no network, a server error). Asking while a page is loading gives that
 * page's result.
 */
type PageResult = 'loaded' | 'none' | 'failed';
/** After a failed page the next one is not asked for sooner than this, whoever asks */
const PAGE_FAILURE_COOLDOWN_MS = 2000;
/** A short Sent / Received list asks again for a failed page after this long, twice as long after each failure */
const PAGE_RETRY_FIRST_MS = 2000;
const PAGE_RETRY_MAX_MS = 30000;
/**
 * `value` while `live`, otherwise the value it had when `live` turned false. A tab's list that isn't showing keeps its
 * rows as they were: updates it can't show (a chat moving to the top, a new page of chats) don't re-render it, lay it
 * out again or move its scroll position unseen. It catches up in one update when its tab shows again.
 */
const useHeldWhileHidden = <T,>(value: T, live: boolean): T => {
    const heldRef = useRef(value);
    if (live) {
        heldRef.current = value;
    }
    return heldRef.current;
};
/** Only rows added at the end (the next page): nothing above moves, so it can be shown even during a scroll */
const isAppendOnly = (shown: any[] | undefined, next: any[] | undefined) => {
    if (!shown?.length || !next || next.length <= shown.length) {
        return false;
    }
    for (let i = 0; i < shown.length; i++) {
        if (shown[i]?.matchId !== next[i]?.matchId) {
            return false;
        }
    }
    return true;
};

const recentKeyExtractor = (item: any, idx: number) => item?.__type === "MORE" ? `more-${idx}` : String(item?.userId || item?._id || idx);
const chatKeyExtractor = (item: any) => item.matchId || item.userId || "bot";
const NO_ITEMS: any[] = [];
/**
 * A tab's pane. Hidden: touches go through it to the list showing, and screen readers skip it. Always a native view of
 * its own (collapsable false): otherwise Fabric left out the showing pane's view (it only places its list) but made one
 * for the hidden panes (opacity 0), so every tab switch moved the lists to a new native parent.
 */
const paneProps = (showing: boolean) =>
    showing
        ? { collapsable: false, pointerEvents: 'auto' as const }
        : { collapsable: false, pointerEvents: 'none' as const, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };
/**
 * Keeps the row the user is looking at in place when rows are added or moved above it. Within this many pixels of
 * the top, the list scrolls up to show what was added at the top instead (like WhatsApp).
 */
const CHATS_KEEP_POSITION = { minIndexForVisible: 0, autoscrollToTopThreshold: 60 };
/** A refetch on every visit is only needed when the data is older than this (the socket keeps the lists fresh meanwhile) */
const REFETCH_AFTER_MS = 10 * 1000;
/**
 * Coming back from a chat slides this screen in. Background work (refreshing the lists, prefetching histories) waits
 * until that slide has finished, so new data doesn't re-render the list in the middle of it. (InteractionManager can't
 * be used for this: the native stack never registers its slide there, so it didn't wait at all.) The end of the slide
 * comes as the stack's `transitionEnd` for the tabs screen; this is the latest it is waited for. A plain tab switch has
 * no slide, so it runs at once.
 */
const AFTER_SLIDE_IN_FALLBACK_MS = 700;
/**
 * When the tabs screen last finished sliding in (its `transitionEnd`). With the iOS swipe-back gesture that event can
 * come before the chat screen is even left, so it is noted here and counts if it came this recently.
 */
let tabsSlidInAt = 0;
const SLID_IN_RECENTLY_MS = 600;
/** Runs `job` once this tab's screen has finished sliding in (see above). Returns a function that cancels it. */
const runWhenSlidIn = (navigation: any, job: () => void) => {
    let done = false;
    let unsubscribe: (() => void) | undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const cancel = () => {
        done = true;
        unsubscribe?.();
        if (timer) {
            clearTimeout(timer);
        }
    };
    const run = () => {
        if (done) {
            return;
        }
        cancel();
        job();
    };
    // Decided a tick later, once the chat screen's own leave handling (which notes the time) has surely run
    timer = setTimeout(() => {
        if (done) {
            return;
        }
        // Only coming back from a chat slides this screen in; a plain tab switch has nothing to wait for. Nor does a
        // slide that has already finished (the swipe-back gesture reports its end before the chat is left).
        if (!wasChatScreenJustLeft() || Date.now() - tabsSlidInAt < SLID_IN_RECENTLY_MS) {
            run();
            return;
        }
        unsubscribe = navigation?.getParent?.()?.addListener?.('transitionEnd', (event: any) => {
            if (!event?.data?.closing) {
                run();
            }
        });
        timer = setTimeout(run, AFTER_SLIDE_IN_FALLBACK_MS);
    }, 0);
    return cancel;
};

const ChatsScreen = () => {
    const navigation = useNavigation();
    // Notes every time the tabs screen has finished sliding in (see tabsSlidInAt)
    useEffect(() => navigation.getParent?.()?.addListener?.('transitionEnd' as any, (event: any) => {
        if (!event?.data?.closing) {
            tabsSlidInAt = Date.now();
        }
    }), [navigation]);
    const tabBarSpace = useTabBarSpace();
    const [search, setSearch] = useState("");
    /** Height of the floating Chats | Sent | Received row: the lists leave that much room above their first row */
    const [tabsHeight, setTabsHeight] = useState(0);
    const newMatches = useSelector((state: any) => state.auth.newMatches);
    const recentMatches = useSelector((state: any) => state.auth.recentMatches);
    const userData = useSelector((state: any) => state.auth.userData);
    const dispatch = useDispatch();
    // A man without a subscription: who he chats with stays hidden and every chat leads to the subscription
    const chatsLocked = areChatsLocked(userData);

    // ---- The chats the lists show. Changes to the chats list (new messages move chats up) are shown at once, except:
    // while a chat is open over this screen (they're shown once, after coming back and the slide has finished), and
    // while the user is scrolling a list (shown when it stops). Moving rows during a scroll, or re-rendering the hidden
    // lists for every message while a chat is open, made the list jump and stutter. The next page (rows only added at
    // the end) is shown at once, also while scrolling. ----
    const [shownMatches, setShownMatches] = useState(newMatches);
    const latestMatchesRef = useRef(newMatches);
    latestMatchesRef.current = newMatches;
    const shownMatchesRef = useRef(shownMatches);
    shownMatchesRef.current = shownMatches;
    /** This screen is showing (focused, and done sliding in) */
    const screenShownRef = useRef(false);
    const isScreenShown = useCallback(() => screenShownRef.current, []);
    /** The selected tab, for callbacks that run outside a render */
    const tabRef = useRef<ChatsTab>("chats");
    /** Bumped when a short Sent / Received list should check again for the next page (see RequestList) */
    const [pageRecheck, setPageRecheck] = useState(0);
    const draggingRef = useRef(false);
    const flingingRef = useRef(false);
    const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    /** Fallback for a fling whose end is never reported: no scroll event for FLING_IDLE_MS means it has stopped */
    const flingIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // ---- A message in the chat that is open over this screen (one I sent, text or photo, or one I received in it) moves
    // that chat to the top: the list is updated behind the chat screen and scrolled to the top there, so coming back
    // shows the chat already on top, with nothing moving in front of the user. Other chats' changes still wait until
    // coming back (see above). ----
    const store = useStore();
    /** Not showing (a chat is open over this screen, or another tab shows): since when; 0 while showing */
    const awaySinceRef = useRef(0);
    const behindTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    /** The chats list goes to the top once the list with the open chat on top has been drawn */
    const scrollTopPendingRef = useRef(false);
    const showBehind = useCallback(() => {
        if (behindTimerRef.current) {
            clearTimeout(behindTimerRef.current);
            behindTimerRef.current = null;
        }
        if (latestMatchesRef.current === shownMatchesRef.current) {
            return;
        }
        scrollTopPendingRef.current = true;
        setShownMatches(latestMatchesRef.current);
    }, []);
    const showLatestMatches = useCallback(() => {
        if (!screenShownRef.current || draggingRef.current || flingingRef.current) {
            return;
        }
        setShownMatches(latestMatchesRef.current);
    }, []);
    // Before drawing (no frame with the old list, e.g. the first load's chats coming in after the loader)
    useLayoutEffect(() => {
        if (newMatches === shownMatchesRef.current) {
            return;
        }
        // Nothing shown yet (first load): nothing on screen can jump
        if (!shownMatchesRef.current?.length) {
            setShownMatches(newMatches);
            return;
        }
        if (screenShownRef.current && isAppendOnly(shownMatchesRef.current, newMatches)) {
            setShownMatches(newMatches);
            return;
        }
        // Away, and the chat open over this screen has just moved to the top: shown behind the chat screen, once the
        // messages pause (one update for several messages)
        const openChatId = (store.getState() as any)?.inAppNotification?.activeChatMatchId;
        const topId = newMatches?.[0]?.matchId;
        if (awaySinceRef.current && openChatId && topId && String(topId) === String(openChatId)
            && String(shownMatchesRef.current?.[0]?.matchId) !== String(openChatId)) {
            if (behindTimerRef.current) {
                clearTimeout(behindTimerRef.current);
            }
            behindTimerRef.current = setTimeout(showBehind, SHOW_BEHIND_AFTER_MS);
            return;
        }
        showLatestMatches();
    }, [newMatches, showLatestMatches, showBehind, store]);
    useFocusEffect(
        useCallback(() => {
            awaySinceRef.current = 0;
            // Came back before the update behind the chat was made (left right after sending): made now, before the
            // slide back, so the chat is already on top when this screen shows
            if (behindTimerRef.current) {
                showBehind();
            }
            const cancel = runWhenSlidIn(navigation, () => {
                screenShownRef.current = true;
                showLatestMatches();
                // A short Sent / Received list doesn't load pages while the screen is away: it checks again now
                if (tabRef.current !== "chats") {
                    setPageRecheck((count) => count + 1);
                }
            });
            return () => {
                cancel();
                awaySinceRef.current = Date.now();
                screenShownRef.current = false;
                // A scroll can't go on while the screen is away (and its end event may never come)
                draggingRef.current = false;
                flingingRef.current = false;
                if (settleTimerRef.current) {
                    clearTimeout(settleTimerRef.current);
                    settleTimerRef.current = null;
                }
                if (flingIdleTimerRef.current) {
                    clearTimeout(flingIdleTimerRef.current);
                    flingIdleTimerRef.current = null;
                }
            };
        }, [navigation, showLatestMatches, showBehind])
    );
    useEffect(() => () => {
        if (settleTimerRef.current) {
            clearTimeout(settleTimerRef.current);
        }
        if (behindTimerRef.current) {
            clearTimeout(behindTimerRef.current);
        }
        if (flingIdleTimerRef.current) {
            clearTimeout(flingIdleTimerRef.current);
        }
    }, []);
    const scrollState = useMemo<ListScrollState>(() => {
        const clearSettle = () => {
            if (settleTimerRef.current) {
                clearTimeout(settleTimerRef.current);
                settleTimerRef.current = null;
            }
        };
        return {
            onScrollBeginDrag: () => {
                clearSettle();
                draggingRef.current = true;
                // A new drag means any fling is over (a fling stopped by a touch never reports its end on Android)
                flingingRef.current = false;
            },
            onScrollEndDrag: () => {
                draggingRef.current = false;
                clearSettle();
                // A fling starts right after the finger lets go; without one, the waiting changes are shown now
                settleTimerRef.current = setTimeout(() => {
                    settleTimerRef.current = null;
                    showLatestMatches();
                }, SCROLL_SETTLE_MS);
            },
            onMomentumScrollBegin: () => {
                clearSettle();
                flingingRef.current = true;
            },
            onMomentumScrollEnd: () => {
                flingingRef.current = false;
                clearSettle();
                if (flingIdleTimerRef.current) {
                    clearTimeout(flingIdleTimerRef.current);
                    flingIdleTimerRef.current = null;
                }
                showLatestMatches();
            },
        };
    }, [showLatestMatches]);
    // Only the very first visit has nothing cached to show; later visits refresh silently in the background.
    const [isFirstLoad, setIsFirstLoad] = useState(
        () => !(newMatches?.length || recentMatches?.length)
    );
    const lastFetchAtRef = useRef(0);
    const isFirstLoadRef = useRef(isFirstLoad);
    isFirstLoadRef.current = isFirstLoad;
    /** Paging of the chats list (see loadMoreChats) */
    const hasMoreChatsRef = useRef(true);
    /** The page of chats loading right now: whoever asks meanwhile gets its result (see loadMoreChats) */
    const pageRequestRef = useRef<Promise<PageResult> | null>(null);
    // On every visit (focus), without re-rendering the screen when it gains or loses focus (useIsFocused did, twice for
    // every chat opened and closed, right while the chat screen was sliding in or out): refresh the lists, unless they
    // were fetched a moment ago. Coming back from a chat, this waits until the slide has finished; the first load doesn't.
    useFocusEffect(
        useCallback(() => {
            const refresh = () => {
                if (Date.now() - lastFetchAtRef.current < REFETCH_AFTER_MS && !isFirstLoadRef.current) return;
                lastFetchAtRef.current = Date.now();
                hasMoreChatsRef.current = true;
                Promise.all([dispatch(getNewMatches()), dispatch(getRecentMatches())]).finally(() => setIsFirstLoad(false));
            };
            if (isFirstLoadRef.current) {
                const timer = setTimeout(refresh, 0);
                return () => clearTimeout(timer);
            }
            return runWhenSlidIn(navigation, refresh);
        }, [dispatch, navigation])
    );

    // ---- Paging (like Home's feed): reaching the end of a list loads the next page of chats (skip = chats loaded so far,
    // limit = MATCHES_PAGE_LIMIT). Fewer than a page back means there is nothing more. ----
    /** When the last page failed (0: the last one didn't) */
    const pageFailedAtRef = useRef(0);
    // One function for the screen's whole life (it reads the chats from the store): a new one for every change to the
    // chats list (every message, every in-app notification) re-rendered all three lists and made a short Sent /
    // Received list ask for another page each time, also under an open chat
    const loadMoreChats = useCallback((): Promise<PageResult> => {
        // A page is loading already (whichever list asked for it): its result, not a second request. A short Sent /
        // Received list that asked while the Chats tab's page was loading used to get no answer it could act on (the
        // Chats list ignores the result, and the page's own update comes while it is still loading), so it stopped
        // loading pages, after a page that worked as well as after one that failed.
        if (pageRequestRef.current) {
            return pageRequestRef.current;
        }
        const before: number = (store.getState() as any)?.auth?.newMatches?.length ?? 0;
        if (!hasMoreChatsRef.current || !before) {
            return Promise.resolve<PageResult>('none');
        }
        // Right after a failed page, not again at once
        if (Date.now() - pageFailedAtRef.current < PAGE_FAILURE_COOLDOWN_MS) {
            return Promise.resolve<PageResult>('failed');
        }
        const request = (async (): Promise<PageResult> => {
            try {
                const received = await dispatch(getNewMatches({ append: true }));
                if (typeof received !== "number") {
                    // A failed request (null) says nothing about the end: asked again later (see RequestList), or on
                    // the next scroll to the end
                    pageFailedAtRef.current = Date.now();
                    return 'failed';
                }
                pageFailedAtRef.current = 0;
                if (received < MATCHES_PAGE_LIMIT) {
                    hasMoreChatsRef.current = false;
                }
                // Only a page that added chats counts. A full page with only chats the list already has (the server's
                // order changed since: chats further down got messages) adds nothing, and asking again would bring the
                // same page back for ever; the next refresh (every visit) puts the list back in the server's order.
                const after: number = (store.getState() as any)?.auth?.newMatches?.length ?? 0;
                return after > before ? 'loaded' : 'none';
            } finally {
                pageRequestRef.current = null;
            }
        })();
        // Set before the request can finish: it always waits for the server first
        pageRequestRef.current = request;
        return request;
    }, [dispatch, store]);

    // Pull to refresh: reloads both the chats list and the new matches row
    const [refreshing, setRefreshing] = useState(false);
    const onRefresh = useCallback(() => {
        if (refreshing) return;
        setRefreshing(true);
        lastFetchAtRef.current = Date.now();
        hasMoreChatsRef.current = true;
        Promise.all([dispatch(getNewMatches()), dispatch(getRecentMatches())])
            .catch(() => {})
            .finally(() => {
                setRefreshing(false);
                // Paging starts over: a short Sent / Received list checks again for the next page
                pageFailedAtRef.current = 0;
                setPageRecheck((count) => count + 1);
            });
    }, [dispatch, refreshing]);
    // One element kept between renders: a new one every render re-rendered all three lists
    const refreshControl = useMemo(() => (
        <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#E6B7A8"]} // Android
            tintColor="#E6B7A8" // iOS
            progressBackgroundColor="#212123"
            // Below the floating Chats | Sent | Received row
            progressViewOffset={tabsHeight}
        />
    ), [refreshing, onRefresh, tabsHeight]);

    const normalize = useCallback((v: any) => String(v ?? "").toLowerCase(), []);
    const query = useMemo(() => normalize(search).trim(), [normalize, search]);

    // Pinned chats first (newest pin on top), then the rest in the server's order. Pins are kept on this phone.
    const { pinnedIds } = usePinnedChats(userData?._id);
    const sortedChats = useMemo(() => {
        const list: any[] = shownMatches || [];
        if (!pinnedIds.length) return list;
        const rank = new Map(pinnedIds.map((id, index) => [id, index]));
        const pinned = list.filter((chat) => rank.has(String(chat?.matchId))).sort((a, b) => (rank.get(String(a.matchId)) ?? 0) - (rank.get(String(b.matchId)) ?? 0));
        const rest = list.filter((chat) => !rank.has(String(chat?.matchId)));
        return [...pinned, ...rest];
    }, [shownMatches, pinnedIds]);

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
    tabRef.current = tab;
    const chatsContentStyle = useMemo(
        // Locked: room for the "unlock" button under the last chat
        () => ({ paddingTop: tabsHeight, paddingBottom: tabBarSpace + (chatsLocked ? metrics.hp18 : metrics.hp10) }),
        [tabsHeight, tabBarSpace, chatsLocked]
    );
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
    // The list with my sent chat on top was drawn (behind the chat screen): the chats list goes to the top, where it is
    const chatsListRef = useRef<any>(null);
    useEffect(() => {
        if (!scrollTopPendingRef.current) {
            return;
        }
        scrollTopPendingRef.current = false;
        // Next frame: after the new rows are mounted (and the list's keep-position adjustment is done)
        const frame = requestAnimationFrame(() => {
            chatsListRef.current?.scrollToOffset?.({ offset: 0, animated: false });
            setTabsHidden(false);
        });
        return () => cancelAnimationFrame(frame);
    }, [shownMatches, setTabsHidden]);
    const tabsAnimatedStyle = useAnimatedStyle(() => ({ transform: [{ translateY: tabsOffset.value }] }));
    const scrollHandlerFor = useCallback(
        (key: string) => (event: any) => {
            const offset = event.nativeEvent.contentOffset.y;
            // While a fling runs, every scroll event pushes back the "it has stopped" fallback
            if (flingingRef.current) {
                if (flingIdleTimerRef.current) {
                    clearTimeout(flingIdleTimerRef.current);
                }
                flingIdleTimerRef.current = setTimeout(() => {
                    flingIdleTimerRef.current = null;
                    flingingRef.current = false;
                    showLatestMatches();
                }, FLING_IDLE_MS);
            }
            const delta = offset - (lastOffsetsRef.current[key] ?? 0);
            lastOffsetsRef.current[key] = offset;
            if (offset <= 0 || delta < -TABS_SCROLL_THRESHOLD) setTabsHidden(false);
            else if (delta > TABS_SCROLL_THRESHOLD && offset > tabsHeight) setTabsHidden(true);
        },
        [setTabsHidden, tabsHeight, showLatestMatches]
    );
    const onScrollChats = useMemo(() => scrollHandlerFor("chats"), [scrollHandlerFor]);
    const onScrollSent = useMemo(() => scrollHandlerFor("sent"), [scrollHandlerFor]);
    const onScrollReceived = useMemo(() => scrollHandlerFor("received"), [scrollHandlerFor]);
    // Each tab's list stays mounted once opened (just hidden), so switching tabs is instant instead of rebuilding a list
    const [openedTabs, setOpenedTabs] = useState<Set<ChatsTab>>(() => new Set<ChatsTab>(["chats"]));
    const chatsLockedRef = useRef(chatsLocked);
    chatsLockedRef.current = chatsLocked;
    // Locked while Sent or Received is open (e.g. the plan ended): back to Chats
    useEffect(() => {
        if (chatsLocked && tab !== 'chats') {
            setTab('chats');
        }
    }, [chatsLocked, tab]);
    const changeTab = useCallback((next: ChatsTab) => {
        // Locked chats (see areChatsLocked): Sent and Received open the plans instead of the requests
        if (chatsLockedRef.current && next !== 'chats') {
            goToSubscription();
            return;
        }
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
    // What the Chats tab's list shows: held while Sent or Received is selected (see useHeldWhileHidden). The Sent /
    // Received lists hold their own rows the same way.
    const shownChatList = useHeldWhileHidden(chatList, tab === 'chats');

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
        // Locked: the full matches list would show who they are
        if (chatsLocked) {
            goToSubscription();
            return;
        }
        NavigationService.navigate(NAVIGATION_ALL_MATCHES_SCREEN);
    }, [chatsLocked]);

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
        if (chatsLocked) {
            goToSubscription();
            return;
        }
        dispatch(openMatchChat(item));
    }, [dispatch, chatsLocked]);
    const openChatRow = useCallback(
        (item: any) => (item?.__type === "BOT" ? NavigationService.navigate(NAVIGATION_BOT_CHAT_SCREEN) : onSubmit(item)),
        [onSubmit]
    );
    const showCrushBadge = userData?.subscription?.plan !== "PLATINUM";

    const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

    // Head start for the chats at the top: their history is fetched in the background (after the screen settles),
    // so opening one shows the messages straight away
    // Runs again only when the top chats change (not on every new message, which used to keep postponing it), with
    // the list as it is at that moment
    const chatListRef = useRef(chatList);
    chatListRef.current = chatList;
    const topChatsKey = useMemo(
        // Which chats are in the top, not their order: a message reordering them doesn't restart the prefetch (new
        // messages refresh the cached histories through GlobalNotificationManager anyway)
        () => chatList.slice(0, PREFETCH_TOP_CHATS).map((chat: any) => String(chat?.matchId)).sort().join('|'),
        [chatList]
    );
    useFocusEffect(
        useCallback(() => {
            // Locked chats can't be opened: nothing to load ahead
            if (!topChatsKey || chatsLocked) {
                return;
            }
            // Only the top chats (what the user opens next): each loaded page used to start downloads for chats far
            // down the list, while the user was scrolling
            return runWhenSlidIn(navigation, () => prefetchChatHistories(chatListRef.current.slice(0, PREFETCH_TOP_CHATS)));
        }, [navigation, topChatsKey, chatsLocked])
    );

    const renderItemChats = useCallback(
        ({ item }: any) => (
            <ChatRow
                item={item}
                isBot={item?.__type === "BOT"}
                userId={userData?._id}
                showCrushBadge={showCrushBadge}
                onOpen={openChatRow}
                isPinned={pinnedSet.has(String(item?.matchId))}
                locked={chatsLocked && item?.__type !== 'BOT'}
            />
        ),
        [userData?._id, showCrushBadge, openChatRow, pinnedSet, chatsLocked]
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
                locked={chatsLocked}
            />
        ),
        [userData?._id, showCrushBadge, openChatRow, pinnedSet, chatsLocked]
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
                <RecentMatchesStrip data={recentPreviewData} onOpenProfile={onSubmit} onOpenAll={openAllMatches} locked={chatsLocked} />
            </>
        ),
        [recentPreviewData, onSubmit, openAllMatches, chatsLocked]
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
                    // Nothing to search until there is at least one match. Locked chats can't be searched: a match by
                    // name would show who they are.
                    searchEditable={!!newMatches?.length && !chatsLocked}
                    locked={chatsLocked}
                />
                <View style={styles.listArea}>
                {isFirstLoad && !newMatches?.length ? (
                    <View style={styles.firstLoadContainer}>
                        <ActivityIndicator size="small" color={colors.white} />
                    </View>
                ) : (
                <>
                {/* Chats */}
                <View style={[styles.pane, tab !== 'chats' && styles.paneHidden]} {...paneProps(tab === 'chats')}>
                {shownChatList.length === 0 && !query ? (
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
                    // React Native's own FlatList: Reanimated's wraps every row in an animated view of its own, which did
                    // extra work for every row on every update (each in-app notification moves a chat up), and no
                    // Reanimated feature is used here (onScroll is a plain function, no layout animation)
                    <FlatList
                        key="chats"
                        ref={chatsListRef}
                        data={shownChatList}
                        renderItem={renderItemChats}
                        keyExtractor={chatKeyExtractor}
                        showsVerticalScrollIndicator={false}
                        ListEmptyComponent={noSearchFound}
                        ListHeaderComponent={listHeader}
                        contentContainerStyle={chatsContentStyle}
                        onScroll={onScrollChats}
                        onScrollBeginDrag={scrollState.onScrollBeginDrag}
                        onScrollEndDrag={scrollState.onScrollEndDrag}
                        onMomentumScrollBegin={scrollState.onMomentumScrollBegin}
                        onMomentumScrollEnd={scrollState.onMomentumScrollEnd}
                        scrollEventThrottle={16}
                        initialNumToRender={12}
                        maxToRenderPerBatch={10}
                        windowSize={9}
                        // A chat moving to the top (new message), or a refresh, doesn't move the chats on screen while
                        // the user is scrolled down; near the top, the list goes up to show the chat that moved there
                        maintainVisibleContentPosition={CHATS_KEEP_POSITION}
                        // Needed for the line above on Android: it finds the chat to keep in place among the rows
                        // that are attached, so rows are not detached when off screen
                        removeClippedSubviews={false}
                        refreshControl={refreshControl}
                        // Only while the Chats tab shows: the hidden list is still laid out, and would load pages unseen
                        onEndReached={tab === 'chats' ? loadMoreChats : undefined}
                        onEndReachedThreshold={0.5}
                    />
                )}
                </View>
                {/* Sent / Received requests: mounted the first time they are opened */}
                {openedTabs.has("sent") ? (
                    <View style={[styles.pane, tab !== 'sent' && styles.paneHidden]} {...paneProps(tab === 'sent')}>
                        <RequestList data={sentRequests} renderItem={renderSentRow} empty={noSentRequests} refreshControl={refreshControl} topSpace={tabsHeight} onScroll={onScrollSent} onEndReached={loadMoreChats} active={tab === 'sent'} scrollState={scrollState} chatsCount={newMatches?.length ?? 0} recheck={pageRecheck} isScreenShown={isScreenShown} />
                    </View>
                ) : null}
                {openedTabs.has("received") ? (
                    <View style={[styles.pane, tab !== 'received' && styles.paneHidden]} {...paneProps(tab === 'received')}>
                        <RequestList data={receivedRequests} renderItem={renderReceivedRow} empty={noReceivedRequests} refreshControl={refreshControl} topSpace={tabsHeight} onScroll={onScrollReceived} onEndReached={loadMoreChats} active={tab === 'received'} scrollState={scrollState} chatsCount={newMatches?.length ?? 0} recheck={pageRecheck} isScreenShown={isScreenShown} />
                    </View>
                ) : null}
                </>
                )}
                {/* Locked chats: the way to unlock them, above the bottom tab bar, while the open tab has chats in it (not
                    under the Parpple welcome chat) */}
                {chatsLocked && !(isFirstLoad && !newMatches?.length)
                    && (tab === 'chats' ? chatList.length > 0 : (tab === 'sent' ? sentRequests : receivedRequests).length > 0) ? (
                    <View style={[styles.unlockBar, { bottom: tabBarSpace + metrics.hp1 }]}>
                        <FrameButton label="Get subscription to unlock chats" active onPress={goToSubscription} />
                    </View>
                ) : null}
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
    // The three tabs' lists lie on top of each other, each filling the list area
    pane: {
        ...StyleSheet.absoluteFillObject,
    },
    // A tab's list that is not showing: kept mounted and laid out (scroll position and rows stay ready), only not drawn
    // and not touchable. display: "none" left the rows that came in meanwhile un-laid-out, and all of them were laid out
    // at once on coming back to the tab, right as the user started scrolling.
    paneHidden: {
        opacity: 0,
    },
    requestsContent: {
        paddingBottom: metrics.hp20,
    },
    requestsContentEmpty: {
        flexGrow: 1,
    },
    lockedAvatarImage: {
        width: '100%',
        height: '100%',
    },
    lockedMessage: {
        flex: 1,
        marginRight: metrics.hp1,
    },
    lockedBars: {
        flexDirection: 'row',
        gap: metrics.hp0_8,
    },
    lockedBar: {
        height: metrics.hp1_8,
        borderRadius: metrics.hp50,
        backgroundColor: '#3A3A3D',
    },
    unlockBar: {
        position: 'absolute',
        left: 0,
        right: 0,
        zIndex: 5,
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