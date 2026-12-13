import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { AppState, AppStateStatus, ImageBackground, InteractionManager, Platform, ScrollView } from 'react-native';
import { Chat, Bubble, Message, Time } from '@kesha-antonov/react-native-chat';
import { addPhotoIcon, gallaryICon, blockModalDark, chatUnreadBg, sheetBg, chatBackground, dummyMaleProfile, emptyTextImage, helloHand, timeShowNewBackground, unmatchModalDark, verifyShieldIcon } from '../../helper/ImageAssets';
import CloseCross from '../../common/CloseCross';
import { dummyProfileFor, profileImageSource, profilePhotoUrl } from '../../helper/profileImage';
import { AppSafeAreaView } from '../../common/AppSafeAreaView';
import ChatHeader from '../../common/ChatHeader';
import { StyleSheet, View, Modal, Animated } from 'react-native';
import { colors, newColor } from '../../theme/colors';
import metrics from '../../assets/Metrics';
import { AppText, BLACK, ELEVEN, FIFTEEN, PLAYFAIR_BOLD, TWENTY_TWO, fontSize, INTER_MEDIUM, INTER_SEMI_BOLD, OPECITY, OUTFIT_REGULAR, OUTFIT_SEMI_BOLD, SCHEHERAZADE_BOLD, TEN, THIRTEEN, TWELVE, TWENTY_FOUR, WHITE } from '../../common/AppText';
import { TouchableOpacityView } from '../../common/TouchableOpacityView';
import FastImage from 'react-native-fast-image';
import PortraitAvatar from '../../common/PortraitAvatar';
import { interMedium } from '../../theme/typography';
import { Screen } from '../../theme/dimens';
import RBSheet from 'react-native-raw-bottom-sheet';
import { ConfirmCard } from '../../common/ThemedConfirmDialog';
import { threeDotData } from '../../common/UiltData';
import NavigationService from '../../navigation/NavigationService';
import { openReport } from '../../navigation/ReportFlow';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { blockByIdAPIUser, CHAT_HISTORY_PAGE_SIZE, chatHistoryAPI, getNewMatches, getOtherProfile, getRecentMatches, removeMessageFromChatHistoryCache, setChatHistoryCache, userUnmatchAPI } from '../../actions/authActions';
import { createSocket } from '../../common/Socket';
import { appOperation } from '../../appOperation';
import { ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clearActiveChat, setActiveChatMatchId } from '../../slices/inAppNotificationSlice';
import { chatHistoryDetails, setLastMessageOverride, setNewMatches, setRecentMatches } from '../../slices/loginServices/authSlice';
import { clearNotificationsByMatchId } from '../../notifications/pushNotifications';
import { toastAlert } from '../../actions/UploadImageActions';
import { logCustomEvent } from '../../services/analyticsService';
import { trackAppsFlyerFirstChat } from '../../services/appsFlyerService';
import SeeOtherUserProfile from './SeeOtherUserProfile';
import FullScreenImage from '../HomeScreens/FullScreenImage'
import KeyboardInsetView from './KeyboardInsetView';
import ChatInputBar from './components/ChatInputBar';
import { BubbleReplyQuote, SwipeToReplyRow } from './components/ReplyParts';
import { ReceivedRequestCard, RespondRequestBar, SentRequestIntro, WaitingRequestBar } from './components/MessageRequestParts';
import { useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import ViewOncePhotoBubble from './viewOnce/ViewOncePhotoBubble';
import ViewOncePhotoViewer from './viewOnce/ViewOncePhotoViewer';
import { dismissedPhotoIds, useViewOncePhotos } from './viewOnce/useViewOncePhotos';
import { forgetSentPhoto, getSentPhotoUri } from './viewOnce/sentPhotoCache';
const USER_ID = 1;
const OTHER_USER_ID = 2;
const TYPING_INDICATOR_ID = 'typing-indicator';
/** Longest the chat waits on its history before showing whatever it has */
const HISTORY_LOADER_MAX_MS = 6000;
/** Wait before reloading the chat lists after a first message, so the server has saved it */
const NEW_MATCH_LIST_REFRESH_DELAY_MS = 3000;
// The contact-details check also looks at this many of my latest texts from this long ago (a number sent in pieces)
const RECENT_TEXTS_COUNT = 3;
const RECENT_TEXTS_WINDOW_MS = 10 * 60 * 1000;

// The library keeps an empty spacer the size of its avatar under every message of a group except the
// last one. It must equal our custom avatar's size (see renderAvatar), or earlier bubbles sit off-line.
const AVATAR_SIZE = metrics.hp4;
const EmptyDataText = [
    { id: 1, text: "Hello!🤗" },
    { id: 2, text: "What's Up!" },
    { id: 3, text: "How are you?" },
];
// Time inside the bubble: dark brown on their peach bubble, grey on my dark one
const TIME_TEXT_STYLE = { left: { color: '#5A5450', fontSize: fontSize(11) }, right: { color: '#B5ADA6', fontSize: fontSize(11) } };
const TIME_CONTAINER_STYLE = { left: { marginTop: 2 }, right: { marginTop: 2 } };
const CHAT_THEME = {
    colors: { background: colors.transparent },
    avatar: { size: AVATAR_SIZE },
};

type ChatMessage = {
    _id: number | string;
    text: string;
    createdAt: Date;
    isMine: Boolean;
    user: {
        _id: number | string;
        name: string;
        avatar: any;
    };
    isRead?: boolean; // Read receipt status
    // Id the server gave a text I sent (from `messageSent`). The local `_id` is kept: the chat list keys rows by `_id`,
    // so swapping it re-mounted the bubble and made it blink right after sending.
    serverId?: string;
    // View-once photos (see viewOnce/)
    messageType?: string;
    viewOnce?: boolean;
    mediaStatus?: 'unopened' | 'opened' | 'expired' | null;
    localUri?: string;
    thumbnailUrl?: string;
    // The message is a crush note (see the iOS crush-note gate below)
    isCrushNote?: boolean;
    // The message this one answers (swipe right on a message to reply). The chat library draws it inside the bubble.
    replyMessage?: ReplyTarget;
}

/** The quoted message of a reply. `user._id` is USER_ID when the quoted message is mine. */
type ReplyTarget = {
    _id: number | string;
    text: string;
    user: { _id: number | string; name: string };
};

/** Quote text for a reply preview: a photo has no text */
/** Our SwipeToReplyRow does the swipe, so the library's own swipeable is turned off on every row */
const LIBRARY_SWIPE_OFF = { isEnabled: false };

const replyLabel = (text?: string) => (text && text.trim() ? text : '📷 Photo');

/**
 * The message a server message replies to (history or socket). The backend's field is read in its likely shapes:
 * a populated object (`replyTo` / `replyToMessage` / `replyMessage`) or just the id (`replyTo` / `replyToMessageId`),
 * which is then looked up among the loaded messages. Returns undefined for a normal message, or when an id-only reply
 * points at a message that isn't loaded (an older page).
 */
const replyFromServer = (
    item: any,
    myUserId: any,
    findById: (id: string) => { text: string; isMine: Boolean } | undefined
): ReplyTarget | undefined => {
    const raw = item?.replyTo ?? item?.replyToMessage ?? item?.replyMessage ?? item?.replyToMessageId;
    if (!raw) return undefined;
    if (typeof raw === 'string' || typeof raw === 'number') {
        const found = findById(String(raw));
        if (!found) return undefined;
        return { _id: raw, text: found.text, user: { _id: found.isMine ? USER_ID : OTHER_USER_ID, name: '' } };
    }
    if (typeof raw !== 'object') return undefined;
    const id = raw._id ?? raw.messageId ?? raw.id;
    const found = id !== undefined && id !== null ? findById(String(id)) : undefined;
    const sender = raw.senderId ?? raw.sender?._id ?? raw.userId;
    const isMine =
        raw.isMine === true || raw.isMine === 'true'
            ? true
            : sender !== undefined && sender !== null && myUserId
                ? String(sender) === String(myUserId)
                : !!found?.isMine;
    return {
        _id: id ?? `reply-${String(item?._id ?? '')}`,
        text: extractMessageText(raw) || found?.text || '',
        user: { _id: isMine ? USER_ID : OTHER_USER_ID, name: '' },
    };
};

/** Newest message first (the order the chat list expects). */
const sortNewestFirst = (a: ChatMessage, b: ChatMessage) => b.createdAt.getTime() - a.createdAt.getTime();

/**
 * The same message with nothing visible changed. When the history is fetched again (opening a chat shows the cached
 * history first, then the server's), such a message keeps its old object, so its row is not drawn again: only new or
 * changed messages update, instead of the whole chat redrawing with a jolt.
 */
const isSameMessage = (a: ChatMessage, b: ChatMessage) =>
    a.text === b.text &&
    a.isRead === b.isRead &&
    a.createdAt.getTime() === b.createdAt.getTime() &&
    a.serverId === b.serverId &&
    a.mediaStatus === b.mediaStatus &&
    a.thumbnailUrl === b.thumbnailUrl &&
    a.user?._id === b.user?._id &&
    a.user?.avatar === b.user?.avatar &&
    a.replyMessage?._id === b.replyMessage?._id;

/** Message payloads arrive in several shapes (REST history vs. socket events); normalise to a string. */
const extractMessageText = (item: any): string => {
    const candidates = [item?.message, item?.text, item?.content];
    for (const value of candidates) {
        if (typeof value === 'string') return value;
    }
    for (const value of candidates) {
        if (value && typeof value === 'object') {
            return value.text || value.content || JSON.stringify(value);
        }
    }
    return '';
};

/**
 * Crush notes (message requests) land in the chat as a message. A pending one has type / messageType "crushNote"; once
 * the two are matched it becomes a "text" message, and the backend keeps `isCrushNote: true` on it for good.
 */
const isCrushNoteItem = (item: any): boolean =>
    item?.isCrushNote === true || item?.messageType === 'crushNote' || item?.type === 'crushNote';

/** Sent for the receiver when they accept a crush note; it opens the chat for both sides */
const CRUSH_NOTE_ACCEPT_MESSAGE = 'Hello';

const parseCreatedAt = (item: any): Date => {
    const raw = item?.createdAt || item?.timestamp;
    return raw ? new Date(raw) : new Date();
};

const buildOutgoingMessage = (text: string): ChatMessage => ({
    _id: Math.random(),
    text,
    createdAt: new Date(),
    isMine: true,
    user: {
        _id: USER_ID,
        name: 'Current User',
        avatar: dummyMaleProfile,
    },
});

/** The id the backend knows a message by (null while a text I sent is not confirmed yet) */
const serverIdOf = (message: ChatMessage): string | null => {
    const id = message.serverId ?? message._id;
    return typeof id === 'string' && !id.startsWith('pending-') ? id : null;
};

// Ticks sit on my dark bubble: same grey as its time
const TICK_SENT_COLOR = '#B5ADA6';
const TICK_READ_COLOR = '#34B7F1';
const TICK_SIZE = 10;
const Check = ({ color, style }: { color: string; style?: any }) => (
    <View style={[styles.tickCheck, { borderColor: color }, style]} />
);
/**
 * Status of a message I sent, WhatsApp style: clock while sending, two grey ticks once the server has it, two blue
 * ticks once the other person has read it.
 */
const MessageTicks = ({ message }: { message: ChatMessage }) => {
    if (!message?.isMine || message._id === TYPING_INDICATOR_ID) return null;
    if (!serverIdOf(message)) {
        return (
            <View style={styles.tickContainer}>
                <AppText style={{ color: TICK_SENT_COLOR, fontSize: 10 }}>🕓</AppText>
            </View>
        );
    }
    const color = message.isRead ? TICK_READ_COLOR : TICK_SENT_COLOR;
    return (
        <View style={[styles.tickContainer, styles.tickRow]}>
            <Check color={color} />
            <Check color={color} style={styles.tickSecond} />
        </View>
    );
};
const renderTicks = (message: ChatMessage) => <MessageTicks message={message} />;

// Bubble styles are created once instead of on every render of every row
// Mine (right): dark grey with cream text. Theirs (left): peach with dark text.
const BUBBLE_WRAPPER_STYLE = {
    right: {
        backgroundColor: "#35343A",
        borderRadius: metrics.hp2,
        // Small corner on the side the message comes from
        borderBottomRightRadius: metrics.hp0_5,
        marginRight: metrics.hp0_3,
    },
    left: {
        backgroundColor: "#D59A87",
        borderRadius: metrics.hp2,
        borderBottomLeftRadius: metrics.hp0_5,
        marginLeft: 0,
    },
};
const BUBBLE_TEXT_STYLE = {
    left: { color: '#1B1B1E', fontSize: fontSize(15), fontFamily: interMedium },
    right: { color: '#F2EDE7', fontSize: fontSize(15), fontFamily: interMedium },
};
const BUBBLE_TIME_TEXT_STYLE = {
    left: { color: '#5A5450', fontSize: fontSize(11) },
    right: { color: '#B5ADA6', fontSize: fontSize(11) },
};

/** Message avatar for the signed-in user: their first photo URL, otherwise the dummy image for their gender */
const myAvatar = (user: any) => profilePhotoUrl(user) || dummyProfileFor(user?.gender);
/** Message avatar for the other person: photo from their full profile or the match entry, otherwise their gender's dummy */
const otherAvatar = (profile: any, matchUser: any) =>
    profilePhotoUrl(profile) || profilePhotoUrl(matchUser) || dummyProfileFor(matchUser?.gender ?? profile?.gender);

// Defined at module level so React keeps one component identity (and one running animation)
// instead of remounting it on every TakingScreen render.
const TypingIndicatorBubble = () => {
    const dots = useRef([new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]).current;

    useEffect(() => {
        const animations = dots.map((dot, index) =>
            Animated.loop(
                Animated.sequence([
                    Animated.delay(index * 200),
                    Animated.timing(dot, { toValue: 1, duration: 400, useNativeDriver: true }),
                    Animated.timing(dot, { toValue: 0, duration: 400, useNativeDriver: true }),
                ])
            )
        );
        animations.forEach((anim) => anim.start());
        return () => animations.forEach((anim) => anim.stop());
    }, [dots]);

    const dotSize = metrics.hp0_8;
    return (
        <View style={styles.typingBubbleWrapper}>
            <View style={styles.typingBubble}>
                <View style={styles.typingDotsContainer}>
                    {dots.map((dot, index) => (
                        <Animated.View
                            key={index}
                            style={[
                                styles.typingDot,
                                {
                                    width: dotSize,
                                    height: dotSize,
                                    opacity: dot.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
                                },
                            ]}
                        />
                    ))}
                </View>
            </View>
        </View>
    );
};

const TakingScreen = ({ route }: any) => {
    const dispatch = useDispatch();
    const insets = useSafeAreaInsets();
    const store = useStore();
    const matchChatUserDetails = useSelector((state: any) => state.auth.matchChatUserDetails);
    const otherUserProfile = useSelector((state: any) => state.auth.otherUserProfile);
    const userData = useSelector((state: any) => state.auth.userData);
    const chatHistory = useSelector((state: any) => state.auth.chatHistory);
    const refFilter: any = useRef(null);
    const hasLoadedInitialMessages = useRef(false);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const seenMessageKeysRef = useRef<Set<string>>(new Set());
    const [messagesOwnerMatchId, setMessagesOwnerMatchId] = useState<string | undefined>(matchChatUserDetails?.matchId);
    const [modalVisible, setModalVisible] = useState(false);
    const [otherUserProfie, setOtherUserProfile] = useState(false);

    const [saveReportTitle, setSaveReportTitle] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [hasMoreMessages, setHasMoreMessages] = useState(true);
    const [isInitialLoading, setIsInitialLoading] = useState(false);
    const [currentProfileData, setCurrentProfileData] = useState({})
    const activeMatchIdRef = useRef<string | undefined>(matchChatUserDetails?.matchId);
    const activeOtherUserIdRef = useRef<string | undefined>(matchChatUserDetails?.userId);
    const matchChatUserDetailsRef = useRef<any>(matchChatUserDetails);
    const otherUserProfileRef = useRef<any>(otherUserProfile);
    const userDataRef = useRef<any>(userData);
    // Long-press delete of my own messages: the message the confirmation dialog is about (null = closed)
    const [deleteTarget, setDeleteTarget] = useState<ChatMessage | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    // Ids of the text messages sent from this screen that the server has not confirmed yet (messageSent gives their real id)
    const pendingTextIdsRef = useRef<(number | string)[]>([]);
    // Takes a deleted message out of the chat, the cached history and the store, so it does not reappear when the chat reopens
    const forgetMessageRef = useRef<(messageId: string) => void>(() => undefined);
    const [fullImage, setFullImage] = useState<any>(false);
    const [gallaryData, setGallaryData] = useState<any>([]);
    const [selectedImageIndex, setSelectedImageIndex] = useState(0);
    // Opening this screen slides it in. Creating the socket, loading profile + history and rebuilding the
    // message list during that slide makes it stutter, so that work waits until the animation is done.
    const [transitionDone, setTransitionDone] = useState(false);
    // The other person is typing: the dots under the last message
    const [isOtherTyping, setIsOtherTyping] = useState(false);
    // ---- First load of the history ----
    // Cached (or a brand-new chat): the messages show at once. Otherwise a loader shows until the history arrives, then
    // the messages fade in, instead of an empty chat that fills in with a jolt.
    const historyCached = route?.params?.historyCached !== false;
    const [historyReady, setHistoryReady] = useState(historyCached);
    const messagesOpacity = useRef(new Animated.Value(historyCached ? 1 : 0)).current;
    const initialHistoryRef = useRef(chatHistory);
    useEffect(() => {
        if (historyReady) return;
        // The store's history changes once the request answers (also when the chat turns out to be empty)
        if (chatHistory !== initialHistoryRef.current) setHistoryReady(true);
    }, [chatHistory, historyReady]);
    useEffect(() => {
        if (historyReady) return;
        // Never stay on the loader (no network, request failed)
        const timer = setTimeout(() => setHistoryReady(true), HISTORY_LOADER_MAX_MS);
        return () => clearTimeout(timer);
    }, [historyReady]);
    useEffect(() => {
        if (!historyReady || historyCached) return;
        Animated.timing(messagesOpacity, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    }, [historyReady, historyCached, messagesOpacity]);
    useEffect(() => {
        const handle = InteractionManager.runAfterInteractions(() => setTransitionDone(true));
        return () => handle.cancel();
    }, []);

    useEffect(() => {
        activeMatchIdRef.current = matchChatUserDetails?.matchId;
        activeOtherUserIdRef.current = matchChatUserDetails?.userId;
        matchChatUserDetailsRef.current = matchChatUserDetails;
    }, [matchChatUserDetails?.matchId, matchChatUserDetails?.userId, matchChatUserDetails]);

    useEffect(() => {
        otherUserProfileRef.current = otherUserProfile;
    }, [otherUserProfile]);

    useEffect(() => {
        userDataRef.current = userData;
    }, [userData]);

    useEffect(() => {
        if (!matchChatUserDetails?.matchId) return;
        setMessages([]);
        setIsOtherTyping(false);
        seenMessageKeysRef.current = new Set();
        setMessagesOwnerMatchId(matchChatUserDetails?.matchId);
        setCurrentPage(1);
        setHasMoreMessages(true);
        setIsLoadingMore(false);
        setIsInitialLoading(false);
        hasLoadedInitialMessages.current = false;
    }, [matchChatUserDetails?.matchId]);

    useFocusEffect(
        useCallback(() => {
            const matchId = matchChatUserDetails?.matchId;
            if (matchId) {
                dispatch(setActiveChatMatchId(matchId));
                clearNotificationsByMatchId(matchId).catch((error) => {
                    console.error('[TakingScreen] Error clearing notifications:', error);
                });
                const state: any = store?.getState?.();
                const newMatches = state?.auth?.newMatches || [];
                const updatedMatches = newMatches.map((chat: any) => {
                    if (chat.matchId === matchId) {
                        return {
                            ...chat,
                            unreadCount: 0, // Reset unread count when chat is opened
                        };
                    }
                    return chat;
                });
                dispatch(setNewMatches(updatedMatches));
            }
            return () => {
                dispatch(clearActiveChat());
                // Leaving the chat: remember exactly what is on screen (including messages sent or received since it was
                // opened) as the cached history. Reopening shows it at once; without this the chat showed the older cached
                // messages first and the newest ones popped in only when the server's history arrived.
                const shown = messagesRef.current.filter(
                    (message) => message._id !== TYPING_INDICATOR_ID && serverIdOf(message) !== null
                );
                const cachedMatchId = matchChatUserDetails?.matchId;
                if (cachedMatchId && shown.length > 0) {
                    // A reply keeps its quote in the cache too (in the server's shape, which replyFromServer reads).
                    // Without it, reopening the chat showed replies without their quote, and the quote popped in when
                    // the server's history arrived.
                    const replyForCache = (message: ChatMessage) => {
                        const quote = message.replyMessage;
                        if (!quote) return undefined;
                        const quoted = messagesRef.current.find(
                            (m) => String(m._id) === String(quote._id) || String(m.serverId ?? '') === String(quote._id)
                        );
                        return {
                            _id: (quoted && serverIdOf(quoted)) ?? quote._id,
                            message: quote.text ?? '',
                            isMine: quote.user?._id === USER_ID,
                        };
                    };
                    setChatHistoryCache(
                        cachedMatchId,
                        shown.slice(0, 50).map((message) => ({
                            replyTo: replyForCache(message),
                            _id: serverIdOf(message),
                            matchId: cachedMatchId,
                            message: message.text,
                            createdAt: message.createdAt.toISOString(),
                            isMine: message.isMine,
                            isRead: message.isRead,
                            messageType: message.messageType,
                            type: message.isCrushNote ? 'crushNote' : undefined,
                            viewOnce: message.viewOnce,
                            mediaStatus: message.mediaStatus,
                        }))
                    );
                }
                // The chats list shows this conversation's newest message straight away (messages sent
                // from this screen are not in the list's data yet), so it never flashes an old preview while it refreshes.
                const newest = messagesRef.current.find(
                    (message) =>
                        message._id !== TYPING_INDICATOR_ID &&
                        !String(message._id).startsWith('pending-') &&
                        !(message.viewOnce && (message.mediaStatus === 'opened' || message.mediaStatus === 'expired' || dismissedPhotoIds.has(String(message._id))))
                );
                const leftMatchId = matchChatUserDetails?.matchId;
                if (!newest || !leftMatchId) return;
                const chats: any[] = (store.getState() as any)?.auth?.newMatches || [];
                const current = chats.find((chat: any) => chat.matchId === leftMatchId);
                const currentTime = new Date(current?.lastMessage?.createdAt).getTime();
                // Only a newer message replaces the preview; never overwrite something fresher the server told us
                if (!current || (Number.isFinite(currentTime) && currentTime >= newest.createdAt.getTime())) return;
                dispatch(setNewMatches(chats.map((chat: any) => chat.matchId !== leftMatchId ? chat : {
                    ...chat,
                    lastMessage: {
                        ...(chat.lastMessage || {}),
                        text: newest.text,
                        message: newest.text,
                        createdAt: newest.createdAt.toISOString(),
                        senderId: newest.isMine ? userDataRef.current?._id : matchChatUserDetailsRef.current?.userId,
                    },
                })));
            };
        }, [dispatch, matchChatUserDetails?.matchId, store])
    );


    const transformChatHistoryToMessages = useCallback((history: any[]): ChatMessage[] => {
        if (!history || !Array.isArray(history) || history.length === 0) {
            return [];
        }

        const userData = userDataRef.current;
        const otherUserProfile = otherUserProfileRef.current;
        const matchChatUserDetails = matchChatUserDetailsRef.current;
        const transformedRaw = history.map((item: any) => {
            const messageText = extractMessageText(item);

            const messageId = item._id || item.messageId || item.id;
            const isMine = item.isMine === true || item.isMine === 'true';
            const avatar = isMine
                ? myAvatar(userData)
                : otherAvatar(otherUserProfile, matchChatUserDetails);

            const createdAt = parseCreatedAt(item);
            const isRead = item.isRead === true || item.isRead === 'true';
            const userId = isMine ? USER_ID : OTHER_USER_ID;
            const createdAtKey =
                item.createdAt || item.timestamp || item.created_at || item.time || createdAt.toISOString();
            const senderIdKey =
                item.senderId || item.sender?._id || item.userId || (isMine ? userData?._id : matchChatUserDetails?.userId) || '';
            const dedupeKey = messageId
                ? `id:${String(messageId)}`
                : `cst:${String(senderIdKey)}:${String(createdAtKey)}:${String(messageText || '')}`;
            return {
                _id: messageId || Date.now() + Math.random(),
                text: String(messageText || ''),
                createdAt: createdAt,
                user: {
                    _id: userId,
                    name: '',
                    avatar: avatar,
                },
                isRead: isRead,
                isMine: isMine,
                messageType: item.messageType,
                isCrushNote: isCrushNoteItem(item),
                viewOnce: item.viewOnce === true || item.messageType === 'image',
                mediaStatus: item.mediaStatus ?? null,
                // View-once photos: my own copy (this device), and a blurred preview if the backend ever sends one
                localUri: isMine ? getSentPhotoUri(messageId) : undefined,
                thumbnailUrl: item.thumbnailUrl || item.blurUrl || undefined,
                _dedupeKey: dedupeKey,
            } as any;
        });

        // Replies: the quoted message is looked up among this history (by its server id)
        const byId = new Map<string, any>();
        transformedRaw.forEach((m: any) => byId.set(String(m._id), m));
        history.forEach((item: any, index: number) => {
            const reply = replyFromServer(item, userData?._id, (id) => byId.get(id));
            if (reply) transformedRaw[index].replyMessage = reply;
        });

        const seenLocal = new Set<string>();
        const transformed = transformedRaw.filter((m: any) => {
            // A view-once photo (sent or received) that was already opened or has expired is not shown again
            if (m.viewOnce && (m.mediaStatus === 'opened' || m.mediaStatus === 'expired' || dismissedPhotoIds.has(String(m._id)))) {
                if (m.isMine) forgetSentPhoto(m._id);
                return false;
            }
            const key = m?._dedupeKey || `id:${String(m?._id)}`;
            if (seenLocal.has(key)) return false;
            seenLocal.add(key);
            return true;
        });

        // Oldest -> newest first so same-timestamp messages keep server order, then flip for the list.
        transformed.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

        return transformed.reverse();
    // Reads user/profile data through refs on purpose: the other user's profile finishes loading right after
    // the screen opens, and depending on it here rebuilt the whole message list (a visible blink).
    }, []);

    const transformedMessages = useMemo(() => {
        const activeMatchId = matchChatUserDetails?.matchId;
        const scopedHistory = Array.isArray(chatHistory)
            ? chatHistory.filter((m: any) => {
                if (!activeMatchId) return true;
                if (m?.matchId) return String(m.matchId) === String(activeMatchId);
                if (m?.conversationId) return String(m.conversationId) === String(activeMatchId);
                return true;
            })
            : chatHistory;
        return transformChatHistoryToMessages(scopedHistory as any);
    }, [chatHistory, transformChatHistoryToMessages, matchChatUserDetails?.matchId]);

    const displayedMessages = useMemo(() => {
        const activeMatchId = matchChatUserDetails?.matchId;
        if (!activeMatchId) return [];
        if (messagesOwnerMatchId !== activeMatchId) return [];
        // First frame: show the (cached) history directly instead of waiting for the effect below
        return messages.length > 0 ? messages : (transformedMessages as ChatMessage[]);
    }, [messages, messagesOwnerMatchId, matchChatUserDetails?.matchId, transformedMessages]);

    const isChatTransitioning = useMemo(() => {
        const activeMatchId = matchChatUserDetails?.matchId;
        if (!activeMatchId) return false;
        return messagesOwnerMatchId !== activeMatchId;
    }, [messagesOwnerMatchId, matchChatUserDetails?.matchId]);

    // userId in the query; the login token goes in the socket's `auth` (createSocket adds it on every connect), which
    // the server checks belongs to this userId
    const socketUrl = useMemo(() => {
        const currentUserId = userData?._id;
        if (!currentUserId) return null;
        const { config } = require('../../config/config');
        return `${config.BASE_URL}?userId=${currentUserId}`;
    }, [userData?._id]);

    const socketRef = useRef<any>(null);
    const [socketReconnectKey, setSocketReconnectKey] = useState(0);

    const socket = useMemo(() => {
        if (!socketUrl || !transitionDone) return null;
        // Disconnect old socket if exists
        if (socketRef.current) {
            try {
                socketRef.current.disconnect?.();
            } catch (e) {
                // ignore
            }
        }
        const newSocket = createSocket(socketUrl);
        socketRef.current = newSocket;
        return newSocket;
    }, [socketUrl, socketReconnectKey, transitionDone]);

    useEffect(() => {
        if (!socket) return;
        const handleConnected = (data: any) => {
            console.log('Socket connected:', data);
        };
        // Only my own unread messages change: every other bubble keeps its object, so it is not re-rendered
        const handleMessagesRead = () => {
            setMessages((prevMessages) =>
                prevMessages.some((msg) => msg.isMine && !msg.isRead)
                    ? prevMessages.map((msg) => (msg.isMine && !msg.isRead ? { ...msg, isRead: true } : msg))
                    : prevMessages
            );
        };
        const handleUserTyping = (response: any) => {
            if (!response) return;
            const myUserId = userDataRef.current?._id;
            const activeOtherUserId = activeOtherUserIdRef.current;

            const typingUserId =
                response?.userId ||
                response?.senderId ||
                response?.sender?._id ||
                response?.fromUserId;
            const typingTargetUserId =
                response?.otherUserId ||
                response?.receiverId ||
                response?.toUserId;

            const activeMatchId = activeMatchIdRef.current;
            const incomingMatchId = response?.matchId || response?.conversationId;
            if (activeMatchId && incomingMatchId && String(incomingMatchId) !== String(activeMatchId)) return;

            if (activeOtherUserId && typingUserId && String(typingUserId) !== String(activeOtherUserId)) return;
            if (myUserId && typingTargetUserId && String(typingTargetUserId) !== String(myUserId)) return;
            if (myUserId && typingUserId && String(typingUserId) === String(myUserId)) return;
            const isTyping =
                response.isTyping === true ||
                response.isTyping === 'true' ||
                response.typing === true ||
                response.typing === 'true' ||
                response.is_typing === true ||
                response.is_typing === 'true';
            // Shown under the messages by the list itself (not as a fake message): adding and removing a message
            // rebuilt the whole message list on every typing event, a visible hitch in long chats
            setIsOtherTyping(isTyping);
        };


        // A reply whose quoted message isn't on screen (e.g. my own message sent this session, still under its temporary
        // id): the history has the quote filled in, so load its first page right away instead of showing the reply
        // without its quote until something else reloads the history. Several such replies at once share one request.
        let replyQuoteTimer: ReturnType<typeof setTimeout> | null = null;
        const loadMissingReplyQuote = () => {
            if (replyQuoteTimer) return;
            replyQuoteTimer = setTimeout(() => {
                replyQuoteTimer = null;
                const details = matchChatUserDetailsRef.current;
                if (details?.userId && details?.matchId) {
                    dispatch(chatHistoryAPI({ otherUserId: details.userId, matchId: details.matchId }, { page: 1, limit: CHAT_HISTORY_PAGE_SIZE }, false));
                }
            }, 100);
        };

        const handleIncomingMessage = (response: any) => {
            if (!response) return;
            try {
                const activeMatchId = activeMatchIdRef.current;
                const activeOtherUserId = activeOtherUserIdRef.current;
                const incomingMatchId = response?.matchId || response?.conversationId;
                if (activeMatchId && incomingMatchId && String(incomingMatchId) !== String(activeMatchId)) {
                    return;
                }

                const messageText = extractMessageText(response);

                const isMine = response.isMine === true || response.isMine === 'true';
                const avatar = isMine
                    ? myAvatar(userDataRef.current)
                    : otherAvatar(otherUserProfileRef.current, matchChatUserDetailsRef.current);
                const createdAt = parseCreatedAt(response);
                const messageId = response._id || response.messageId || response.id || Date.now() + Math.random();
                const createdAtKey =
                    response.createdAt || response.timestamp || response.created_at || createdAt.toISOString();
                const senderIdKey =
                    response.sender?._id || response.senderId || response.userId || response.fromUserId || '';
                const dedupeKey = (response._id || response.messageId || response.id)
                    ? `id:${String(response._id || response.messageId || response.id)}`
                    : `cst:${String(senderIdKey)}:${String(createdAtKey)}:${String(messageText || '')}`;

                if (seenMessageKeysRef.current.has(dedupeKey)) {
                    return;
                }
                seenMessageKeysRef.current.add(dedupeKey);

                if (!isMine) {
                    const incomingSenderId = response.sender?._id || response.senderId;
                    if (activeOtherUserId && incomingSenderId && String(incomingSenderId) !== String(activeOtherUserId)) {
                        return;
                    }
                    const userId = incomingSenderId || matchChatUserDetailsRef.current?.userId || 'other';
                    const newMessage: ChatMessage = {
                        _id: messageId,
                        text: String(messageText || ''),
                        createdAt: createdAt,
                        isMine: false,
                        messageType: response.messageType,
                        isCrushNote: isCrushNoteItem(response),
                        viewOnce: response.viewOnce === true || response.messageType === 'image',
                        mediaStatus: response.mediaStatus ?? null,
                        thumbnailUrl: response.thumbnailUrl || response.blurUrl || undefined,
                        replyMessage: replyFromServer(response, userDataRef.current?._id, (id) =>
                            messagesRef.current.find((message) => String(message._id) === id || message.serverId === id)),
                        user: {
                            _id: userId,
                            name: '',
                            avatar: avatar,
                        },
                    };
                    const replyRef = response?.replyTo ?? response?.replyToMessage ?? response?.replyMessage ?? response?.replyToMessageId;
                    if (replyRef && !newMessage.replyMessage) {
                        if (__DEV__) {
                            console.log('[TakingScreen] Reply quote not on screen, loading it from history:',
                                typeof replyRef === 'object' ? Object.keys(replyRef) : String(replyRef));
                        }
                        loadMissingReplyQuote();
                    }
                    setIsOtherTyping(false);
                    setMessages((prevMessages) => Chat.append(prevMessages, [newMessage]).sort(sortNewestFirst));
                    if (socket && matchChatUserDetailsRef.current?.userId) {
                        const payload = {
                            senderId: matchChatUserDetailsRef.current.userId,
                        };
                        socket.emit('mark_read', payload);
                    }
                }
            } catch (error) {
                console.error('Error parsing incoming message:', error, response);
            }
        };
        // Log socket connection status
        console.log('[TakingScreen] Setting up socket listeners, connected:', socket.connected);

        // Fires on the first connection and again every time the app returns to the foreground (sockets are closed
        // in the background): mark what arrived meanwhile as read, so the other person's ticks turn blue.
        socket.on('connect', () => {
            console.log('[TakingScreen] Socket connected successfully');
            const otherUserId = matchChatUserDetailsRef.current?.userId;
            if (otherUserId) socket.emit('mark_read', { senderId: otherUserId });
        });

        socket.on('disconnect', (reason: string) => {
            console.log('[TakingScreen] Socket disconnected:', reason);
        });

        socket.on('connect_error', (error: any) => {
            console.error('[TakingScreen] Socket connection error:', error);
        });

        // The server confirms a text I sent: swap the temporary local id for the real one (needed to delete it)
        const handleTextMessageSent = (payload: any) => {
            const saved = payload?.message;
            if (!saved?._id || saved?.messageType === 'image') return;
            const localId = pendingTextIdsRef.current.shift();
            seenMessageKeysRef.current.add(`id:${String(saved._id)}`);
            if (localId === undefined) return;
            setMessages((previous) => previous.map((message) => (message._id === localId ? { ...message, serverId: String(saved._id) } : message)));
        };
        // A message was deleted by its sender: take it out of this chat at once. The server's event name is not
        // documented, so any event whose name says "delete" / "remove" is accepted (and logged, to find the real name).
        const handleAnyEvent = (event: string, payload: any) => {
            if (!/delet|remov/i.test(event)) return;
            console.log('[TakingScreen] Delete-like socket event:', event, payload);
            const ids = [payload?.messageId, payload?._id, payload?.id, payload?.message?._id, ...(Array.isArray(payload?.messageIds) ? payload.messageIds : [])]
                .filter((value) => value !== undefined && value !== null)
                .map(String);
            ids.forEach((id) => forgetMessageRef.current(id));
        };
        socket.on('messageSent', handleTextMessageSent);
        socket.onAny?.(handleAnyEvent);

        socket.on('connected', handleConnected);
        socket.on('messagesRead', handleMessagesRead);
        socket.on('newMessage', handleIncomingMessage);
        socket.on('user_typing', handleUserTyping);

        return () => {
            if (replyQuoteTimer) clearTimeout(replyQuoteTimer);
            // CRITICAL: Clean up all listeners to prevent memory leaks and duplicate events
            try {
                socket.off('connect');
                socket.off('disconnect');
                socket.off('connect_error');
                socket.off('messageSent', handleTextMessageSent);
                socket.offAny?.(handleAnyEvent);
                socket.off('connected', handleConnected);
                socket.off('messagesRead', handleMessagesRead);
                socket.off('newMessage', handleIncomingMessage);
                socket.off('user_typing', handleUserTyping);
            } catch (e) {
                console.error('[TakingScreen] Error removing socket listeners:', e);
            }
        };
    }, [socket]);

    useEffect(() => {
        const handleAppStateChange = (nextAppState: AppStateStatus) => {
            if (nextAppState === 'active') {
                if (socketUrl) {
                    setSocketReconnectKey((prev) => prev + 1);
                }
                // The socket was closed while the app was in the background, so messages sent meanwhile only came as
                // push notifications: load the newest page (merged with what is on screen, nothing disappears)
                const details = matchChatUserDetailsRef.current;
                if (details?.userId && details?.matchId) {
                    dispatch(chatHistoryAPI({ otherUserId: details.userId, matchId: details.matchId }, { page: 1, limit: CHAT_HISTORY_PAGE_SIZE }, false));
                }
            }
        };

        // Subscribe to app state changes
        const subscription = AppState.addEventListener('change', handleAppStateChange);

        return () => {
            subscription.remove();
        };
    }, [socketUrl, dispatch]);

    useEffect(() => {
        if (!socket || !matchChatUserDetails?.userId) return;
        const payload = {
            senderId: matchChatUserDetails.userId,
        };
        socket.emit('mark_read', payload);
    }, [socket, matchChatUserDetails?.userId]);

    useEffect(() => {
        return () => {
            if (socket && socket.connected) {
                socket.disconnect();
            }
        };
    }, [socket]);
    /** Background reload of the chat lists after the first message to a new match (see sendMessageViaSocket) */
    const listRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const sendMessageViaSocket = useCallback((message: string, messageType: string = 'text', replyToMessageId?: string | null) => {
        if (!socket || !matchChatUserDetails?.userId) {
            console.warn('Cannot send message: socket or receiverId not available');
            return;
        }

        const payload = {
            receiverId: matchChatUserDetails.userId,
            message: message,
            messageType: messageType,
            // Swipe-to-reply: the server id of the message this one answers
            ...(replyToMessageId ? { replyToMessageId } : {}),
        };

        socket.emit('send_message', payload);
        logCustomEvent('message_sent', { type: messageType });
        trackAppsFlyerFirstChat(userDataRef.current?._id);

        // Move this conversation to the top of the chats list now, while that screen is hidden behind this one. The
        // server lists the newest conversation first, so otherwise the row visibly jumps up when the user goes back and
        // the list refreshes. Incoming messages are reordered the same way by GlobalNotificationManager.
        const matchId = matchChatUserDetails?.matchId;
        const chats: any[] = (store.getState() as any)?.auth?.newMatches || [];
        const index = chats.findIndex((chat: any) => chat.matchId === matchId);
        if (index < 0) {
            // First message to a new match: it is still in the New Matches row, not in the chats list. Move it there
            // now, while this chat is open, so the Chats screen is already right when the user goes back (no refresh
            // or visiting another screen needed).
            const myId = userDataRef.current?._id;
            const entry = {
                ...(matchChatUserDetailsRef.current || {}),
                matchId,
                unreadCount: 0,
                lastMessage: {
                    type: messageType,
                    messageType,
                    isCrushNote: false,
                    text: messageType === 'text' ? message : 'Photo',
                    message: messageType === 'text' ? message : 'Photo',
                    createdAt: new Date().toISOString(),
                    senderId: myId,
                },
            };
            dispatch(setNewMatches([entry, ...chats]));
            const recent: any[] = (store.getState() as any)?.auth?.recentMatches || [];
            dispatch(setRecentMatches(recent.filter((item: any) => String(item?.matchId) !== String(matchId))));

            // Then the real lists from the server, in the background. The wait gives the server time to save the
            // message; if it still doesn't list this chat, the local row is kept instead of disappearing again.
            if (listRefreshTimerRef.current) clearTimeout(listRefreshTimerRef.current);
            listRefreshTimerRef.current = setTimeout(() => {
                listRefreshTimerRef.current = null;
                Promise.resolve(dispatch(getNewMatches())).then(() => {
                    const fresh: any[] = (store.getState() as any)?.auth?.newMatches || [];
                    if (!fresh.some((chat: any) => String(chat?.matchId) === String(matchId))) {
                        dispatch(setNewMatches([entry, ...fresh]));
                    }
                });
                Promise.resolve(dispatch(getRecentMatches())).then(() => {
                    const freshRecent: any[] = (store.getState() as any)?.auth?.recentMatches || [];
                    if (freshRecent.some((item: any) => String(item?.matchId) === String(matchId))) {
                        dispatch(setRecentMatches(freshRecent.filter((item: any) => String(item?.matchId) !== String(matchId))));
                    }
                });
            }, NEW_MATCH_LIST_REFRESH_DELAY_MS);
            return;
        }
        const chat = chats[index];
        // Only a text preview is known here; for photos the preview is filled in when the user leaves this chat
        const promoted = messageType === 'text' ? {
            ...chat,
            lastMessage: {
                ...(chat.lastMessage || {}),
                // A crush note or photo that was the last message must not keep its label/badge
                type: 'text',
                messageType: 'text',
                isCrushNote: false,
                text: message,
                message,
                createdAt: new Date().toISOString(),
                senderId: userDataRef.current?._id,
            },
        } : chat;
        if (index === 0 && promoted === chat) return;
        dispatch(setNewMatches([promoted, ...chats.slice(0, index), ...chats.slice(index + 1)]));
    }, [socket, matchChatUserDetails?.userId, matchChatUserDetails?.matchId, store, dispatch]);

    // A viewed photo is gone from the chat, so the chat list must not keep showing the photo label as the last message:
    // it shows the newest message that is still visible instead (from me or from the other user), or none.
    /** The chat's message list (to scroll down after sending) */
    const messageListRef = useRef<any>(null);
    const scrollAfterSendRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => () => {
        if (scrollAfterSendRef.current) clearTimeout(scrollAfterSendRef.current);
    }, []);
    const messagesRef = useRef<ChatMessage[]>([]);
    messagesRef.current = messages;
    /** A message on screen by its local or server id (the target of a reply) */
    const findLoadedMessage = useCallback((id: string): ChatMessage | undefined =>
        messagesRef.current.find((message) => String(message._id) === id || message.serverId === id), []);
    const rememberLastMessage = useCallback(
        (photoCreatedAt: number, visibleMessage: ChatMessage | undefined) => {
            const matchId = matchChatUserDetailsRef.current?.matchId;
            if (!matchId || !Number.isFinite(photoCreatedAt)) return;
            const lastMessage = visibleMessage
                ? {
                      text: visibleMessage.text,
                      message: visibleMessage.text,
                      createdAt: visibleMessage.createdAt.toISOString(),
                      senderId: visibleMessage.isMine ? userDataRef.current?._id : matchChatUserDetailsRef.current?.userId,
                      type: visibleMessage.messageType || 'text',
                      messageType: visibleMessage.messageType || 'text',
                  }
                : null;
            dispatch(setLastMessageOverride({ matchId, photoCreatedAt, lastMessage }));
        },
        [dispatch]
    );
    const onPhotoGone = useCallback(
        (photoId: string) => {
            const current = messagesRef.current;
            const photo = current.find((message) => String(message._id) === photoId);
            if (!photo) return;
            const newestVisible = current.find(
                (message) =>
                    String(message._id) !== photoId &&
                    message._id !== TYPING_INDICATOR_ID &&
                    !String(message._id).startsWith('pending-') &&
                    !(message.viewOnce && (message.mediaStatus === 'opened' || message.mediaStatus === 'expired' || dismissedPhotoIds.has(String(message._id))))
            );
            rememberLastMessage(photo.createdAt.getTime(), newestVisible);
        },
        [rememberLastMessage]
    );

    const viewOncePhotos = useViewOncePhotos({
        socket,
        socketUrl,
        receiverId: matchChatUserDetails?.userId,
        matchKey: matchChatUserDetails?.matchId,
        myUserKey: USER_ID,
        setMessages: setMessages as any,
        seenMessageKeysRef,
        onPhotoGone,
    });
    // renderBubble below is memoized once, so it reaches the latest open handler through a ref
    // Photos that are still "Sending..." come from outside the screen, so they are there again after leaving and returning
    const chatMessages = useMemo(
        () => (viewOncePhotos.pendingMessages.length > 0 ? [...viewOncePhotos.pendingMessages, ...displayedMessages] : displayedMessages),
        [viewOncePhotos.pendingMessages, displayedMessages]
    );
    /** The list exactly as shown (newest first), so a message's index there is its row in the chat list */
    const chatMessagesRef = useRef<ChatMessage[]>([]);
    chatMessagesRef.current = chatMessages;
    /**
     * A chat that began with a crush note (message request) stays closed until the receiver accepts it.
     * - 'waiting': I sent the crush note and the other person has not written back yet, so I can't send more.
     * - 'respond': they sent me a crush note and I have not answered yet, so I get Accept / Decline.
     * null: a normal chat. When the history doesn't carry the crush note, the chat list's last message tells.
     */
    const crushNoteGate = useMemo<'waiting' | 'respond' | null>(() => {
        const real = displayedMessages.filter((message) => message._id !== TYPING_INDICATOR_ID);
        const crushNote = real.find((message) => message.isCrushNote);
        let crushFromMe: boolean | null = crushNote ? !!crushNote.isMine : null;
        if (crushFromMe === null) {
            const last = matchChatUserDetails?.lastMessage;
            if (!isCrushNoteItem(last)) return null;
            crushFromMe = !!userData?._id && String(last?.senderId) === String(userData._id);
        }
        if (crushFromMe) return real.some((message) => !message.isMine) ? null : 'waiting';
        return real.some((message) => message.isMine) ? null : 'respond';
    }, [displayedMessages, matchChatUserDetails?.lastMessage, userData?._id]);
    const openPhotoRef = useRef(viewOncePhotos.openPhoto);
    openPhotoRef.current = viewOncePhotos.openPhoto;

    // Gallery / Camera sheet. The picker opens only after the sheet has finished closing, so the two
    // never animate over each other (that is what made the flow stutter).
    const photoSheetRef: any = useRef(null);
    const pendingPhotoSourceRef = useRef<'gallery' | 'camera' | null>(null);
    const sendPhotoRef = useRef(viewOncePhotos.sendPhoto);
    sendPhotoRef.current = viewOncePhotos.sendPhoto;
    const onPhotoSheetClosed = useCallback(() => {
        const source = pendingPhotoSourceRef.current;
        pendingPhotoSourceRef.current = null;
        if (!source) return;
        // The sheet is a native modal that is still being dismissed when its close callback fires. Presenting the
        // camera over it too early makes iOS drop the camera again and leaves the app waiting for it, so wait
        // until the sheet is really gone.
        setTimeout(() => sendPhotoRef.current(source), 500);
    }, []);
    const choosePhotoSource = (source: 'gallery' | 'camera') => {
        pendingPhotoSourceRef.current = source;
        photoSheetRef.current?.close();
    };

    const emitTypingStatus = useCallback((isTyping: boolean) => {
        if (!socket || !matchChatUserDetails?.userId) {
            return;
        }
        const payload = {
            otherUserId: matchChatUserDetails.userId,
            isTyping: isTyping,
        };

        socket.emit('typing', payload);
    }, [socket, matchChatUserDetails?.userId]);

    const loadOlderMessages = useCallback(async () => {
        if (isLoadingMore || !hasMoreMessages || !matchChatUserDetails?.userId) {
            return;
        }
        setIsLoadingMore(true);
        try {
            const nextPage = currentPage + 1;
            const params = {
                page: nextPage,
                limit: CHAT_HISTORY_PAGE_SIZE,
            };
            // `skip` = the server messages already on screen. Unlike `page`, it stays right when messages were sent or
            // received while the chat is open (those push every page one further back, so page 2 repeated some of them).
            // A server that only knows `page` ignores it; one that knows both uses `skip`.
            const onScreenIds = new Set<string>();
            messagesRef.current.forEach((message) => {
                const id = message._id !== TYPING_INDICATOR_ID ? serverIdOf(message) : null;
                if (id) onScreenIds.add(id);
            });
            const data = {
                otherUserId: matchChatUserDetails.userId,
                matchId: matchChatUserDetails.matchId,
                skip: onScreenIds.size,
            }

            const response: any = await appOperation.customer.loadChatMessagesAPI(params, data);

            if (response?.statusCode === 200 && response?.data) {
                const olderMessages = response.data;

                if (olderMessages && Array.isArray(olderMessages) && olderMessages.length > 0) {
                    const transformedOlderMessages = transformChatHistoryToMessages(olderMessages);
                    setMessages((prevMessages) => {
                        // A message already on screen is not added again (a hidden, already-viewed photo isn't counted
                        // in `skip`, so a page can start with one or two messages the chat already has)
                        const shown = new Set<string>();
                        prevMessages.forEach((message) => {
                            shown.add(String(message._id));
                            if (message.serverId) shown.add(String(message.serverId));
                        });
                        const fresh = transformedOlderMessages.filter((message: ChatMessage) => !shown.has(String(message._id)));
                        if (fresh.length === 0) return prevMessages;
                        return [...fresh, ...prevMessages].sort(sortNewestFirst);
                    });

                    setCurrentPage(nextPage);
                    // A page shorter than the limit is the oldest one
                    setHasMoreMessages(olderMessages.length >= CHAT_HISTORY_PAGE_SIZE);
                } else {
                    setHasMoreMessages(false);
                }
            } else {
                setHasMoreMessages(false);
            }
        } catch (error) {
            console.error('Error loading older messages:', error);
            setHasMoreMessages(false);
        } finally {
            setIsLoadingMore(false);
        }
    }, [currentPage, isLoadingMore, hasMoreMessages, matchChatUserDetails?.userId, matchChatUserDetails?.matchId, transformChatHistoryToMessages]);

    useEffect(() => {
        if (transformedMessages.length > 0) {
            const seeded = new Set<string>();
            const uniq = (transformedMessages as any[]).filter((m: any) => {
                const key = m?._dedupeKey || `id:${String(m?._id)}`;
                if (key === 'id:typing-indicator') return false;
                if (seeded.has(key)) return false;
                seeded.add(key);
                return true;
            });
            seenMessageKeysRef.current = seeded;
            // Messages that are only on this device (just sent, or older pages loaded by scrolling up) are not in the stored
            // history. Replacing the list with the history would make them vanish until the chat is reopened, so they stay.
            setMessages((previous) => {
                const localOnly = previous.filter(
                    (message) =>
                        message._id !== TYPING_INDICATOR_ID &&
                        !seeded.has(`id:${String(message._id)}`) &&
                        !(message.serverId && seeded.has(`id:${message.serverId}`))
                );
                // Unchanged messages keep their object (see isSameMessage), so their rows don't redraw
                const previousById = new Map(previous.map((message) => [String(message._id), message]));
                const merged = (uniq as ChatMessage[]).map((message) => {
                    const old = previousById.get(String(message._id));
                    return old && isSameMessage(old, message) ? old : message;
                });
                const next = localOnly.length === 0 ? merged : [...merged, ...localOnly].sort(sortNewestFirst);
                // Nothing changed at all: keep the same list, no re-render
                if (next.length === previous.length && next.every((message, index) => message === previous[index])) return previous;
                return next as any;
            });
            setMessagesOwnerMatchId(matchChatUserDetails?.matchId);
            setCurrentPage(1);
            // Count what the server sent: already-viewed photos are left out of the list, so a full page can look short
            setHasMoreMessages((Array.isArray(chatHistory) ? chatHistory.length : transformedMessages.length) >= CHAT_HISTORY_PAGE_SIZE);
        } else if (Array.isArray(chatHistory) && chatHistory.length === 0) {
            setHasMoreMessages(true);
        }
        if (isInitialLoading) setIsInitialLoading(false);
    }, [transformedMessages, chatHistory]);

    // The newest message of the loaded history is a photo that was already viewed: the chat list shows the last visible message
    useEffect(() => {
        if (!Array.isArray(chatHistory) || chatHistory.length === 0) return;
        let newest: any = null;
        let newestTime = -Infinity;
        for (const item of chatHistory as any[]) {
            const time = new Date(item?.createdAt || item?.timestamp).getTime();
            if (time > newestTime) {
                newestTime = time;
                newest = item;
            }
        }
        const isPhoto = newest && (newest.viewOnce === true || newest.messageType === 'image');
        const isGone = isPhoto && (newest.mediaStatus === 'opened' || newest.mediaStatus === 'expired' || dismissedPhotoIds.has(String(newest._id)));
        if (isGone) rememberLastMessage(newestTime, (transformedMessages as ChatMessage[])[0]);
    }, [chatHistory, transformedMessages, rememberLastMessage]);

    const onSend = useCallback((newMessages: ChatMessage[] = []) => {
        setMessagesOwnerMatchId(matchChatUserDetails?.matchId);
        setMessages(prev => {
            return Chat.append(prev, newMessages).sort(sortNewestFirst);
        });
        // After sending (for example a reply to an old message far up), go down to the newest message so the one just
        // sent is in view. The list is inverted, so the bottom is offset 0. One frame later, once the new row is laid out.
        if (scrollAfterSendRef.current) clearTimeout(scrollAfterSendRef.current);
        scrollAfterSendRef.current = setTimeout(() => {
            scrollAfterSendRef.current = null;
            messageListRef.current?.scrollToOffset?.({ offset: 0, animated: true });
        }, 16);
        if (newMessages.length > 0 && newMessages[0].text) {
            pendingTextIdsRef.current.push(newMessages[0]._id);
            const replyTo = newMessages[0].replyMessage;
            const quoted = replyTo ? findLoadedMessage(String(replyTo._id)) : undefined;
            sendMessageViaSocket(newMessages[0].text, 'text', quoted ? serverIdOf(quoted) : null);
        }
    }, [sendMessageViaSocket, matchChatUserDetails?.matchId, findLoadedMessage]);

    forgetMessageRef.current = (messageId: string) => {
        setMessages((previous) =>
            previous.filter((message) => String(message._id) !== messageId && message.serverId !== messageId)
        );
        const matchId = matchChatUserDetailsRef.current?.matchId;
        if (matchId) removeMessageFromChatHistoryCache(matchId, messageId);
        const history: any[] = (store.getState() as any)?.auth?.chatHistory;
        if (Array.isArray(history)) {
            dispatch(chatHistoryDetails(history.filter((message: any) => String(message?._id ?? message?.messageId ?? message?.id) !== messageId)));
        }
    };

    // ---- Delete one of my own messages (long press) ----
    const requestDelete = useCallback((message: ChatMessage | undefined) => {
        if (!message || !message.isMine || message._id === TYPING_INDICATOR_ID) return;
        // Messages (and photos) the server has not confirmed yet have no deletable id
        if (String(message._id).startsWith('pending-')) return;
        if (!serverIdOf(message)) {
            toastAlert.showToastError('This message is still being sent. Try again in a moment.');
            return;
        }
        setDeleteTarget(message);
    }, []);
    const requestDeleteRef = useRef(requestDelete);
    requestDeleteRef.current = requestDelete;

    const confirmDelete = useCallback(async () => {
        const target = deleteTarget;
        if (!target || isDeleting) return;
        setIsDeleting(true);
        try {
            const targetServerId = serverIdOf(target) ?? String(target._id);
            const response: any = await appOperation.customer.deleteChatMessageAPI(targetServerId);
            if (response?.statusCode !== 200 && response?.success !== true) {
                throw new Error(response?.message || 'Delete failed');
            }
            const remaining = messagesRef.current.filter((message) => message._id !== target._id);
            if (target.viewOnce) {
                dismissedPhotoIds.add(String(target._id));
                forgetSentPhoto(target._id);
            }
            forgetMessageRef.current(targetServerId);
            setDeleteTarget(null);
            // The chat list's last message follows: it becomes the newest message that is left
            const matchId = matchChatUserDetailsRef.current?.matchId;
            const newest = remaining.find((message) => message._id !== TYPING_INDICATOR_ID && !String(message._id).startsWith('pending-'));
            const wasNewest = messagesRef.current.find((message) => message._id !== TYPING_INDICATOR_ID && !String(message._id).startsWith('pending-'))?._id === target._id;
            if (matchId && wasNewest) {
                const chats: any[] = (store.getState() as any)?.auth?.newMatches || [];
                dispatch(setNewMatches(chats.map((chat: any) => chat.matchId !== matchId ? chat : {
                    ...chat,
                    lastMessage: newest ? {
                        ...(chat.lastMessage || {}),
                        text: newest.text,
                        message: newest.text,
                        createdAt: newest.createdAt.toISOString(),
                        senderId: newest.isMine ? userDataRef.current?._id : matchChatUserDetailsRef.current?.userId,
                    } : null,
                })));
            }
            toastAlert.showToastError('Message deleted.');
        } catch (error: any) {
            console.warn('[TakingScreen] Delete failed:', error?.message ?? error);
            toastAlert.showToastError("Couldn't delete the message. Please try again.");
        } finally {
            setIsDeleting(false);
        }
    }, [deleteTarget, isDeleting, dispatch, store]);

    const renderDay = useCallback((props: any) => {
        if (props.currentMessage?._id === 'typing-indicator') return null;
        const date = props.currentMessage?.createdAt ? new Date(props.currentMessage.createdAt) : null;
        if (!date) return null;

        const today = new Date();
        const isToday = date.getDate() === today.getDate() &&
            date.getMonth() === today.getMonth() &&
            date.getFullYear() === today.getFullYear();
        const displayText = isToday ? 'Today' : `${date.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][date.getMonth()]} ${date.getFullYear()}`;

        return (
            <ImageBackground source={timeShowNewBackground} resizeMode='stretch' style={{ height: metrics.hp4, width: metrics.hp14, alignSelf: 'center', marginVertical: 10, alignItems: "center", justifyContent: "center" }} >
                <AppText color={WHITE} weight={INTER_SEMI_BOLD} type={TEN}>{displayText}</AppText>
            </ImageBackground>

        );
    }, []);

    const renderTypingIndicator = useCallback(() => (isOtherTyping ? <TypingIndicatorBubble /> : null), [isOtherTyping]);
    const renderBubble = useCallback((props: any) => {
        const isTypingIndicator =
            props.currentMessage?._id === 'typing-indicator';

        if (isTypingIndicator) {
            return <TypingIndicatorBubble />;
        }

        if (props.currentMessage?.viewOnce) {
            return (
                <ViewOncePhotoBubble
                    message={props.currentMessage}
                    // The other person's profile photo (match details; state.auth.otherUserProfile holds MY profile)
                    placeholderUri={profilePhotoUrl(matchChatUserDetailsRef.current)}
                    onOpen={(id) => openPhotoRef.current(id)}
                    // Long press on one of my own photos offers to delete it, like a text message
                    onLongPress={() => requestDeleteRef.current(props.currentMessage)}
                />
            );
        }


        return (
            <Bubble
                {...props}
                // Long press on one of my own messages offers to delete it
                onLongPressMessage={(_context: any, message: any) => requestDeleteRef.current(message)}
                wrapperStyle={BUBBLE_WRAPPER_STYLE}
                textStyle={BUBBLE_TEXT_STYLE}
                timeTextStyle={BUBBLE_TIME_TEXT_STYLE}
                renderTicks={renderTicks}
            />
        );
    }, []);
    const seeOtherProfile = useCallback(() => {
        const chatUserId = matchChatUserDetails?.userId;
        // The profile view reports / blocks by `userId`, which this API's answer doesn't always carry: keep the id of
        // the user whose profile was asked for, or Report says "Unable to report this user"
        const showProfile = (profile: any) => setCurrentProfileData(profile ? { ...profile, userId: chatUserId ?? profile.userId } : profile);
        dispatch(getOtherProfile({ userId: chatUserId }, showProfile, setOtherUserProfile));
    }, [dispatch, matchChatUserDetails?.userId]);
    // One source object for every avatar next to their messages (a new one per row made each image reload and blink)
    const otherAvatarSource = useMemo(() => {
        const source: any = profileImageSource(matchChatUserDetails);
        return typeof source === 'object' && source?.uri
            ? { ...source, priority: FastImage.priority.high, cache: FastImage.cacheControl.immutable }
            : source;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [matchChatUserDetails?.profilePicture, matchChatUserDetails?.gender]);
    const renderAvatar = useCallback((props: any) => {
        if (props.currentMessage.user._id === USER_ID) return null;
        if (props.currentMessage._id === 'typing-indicator' || props.currentMessage.user._id === 'typing-indicator-user') {
            return null;
        }
        return (
            <TouchableOpacityView onPress={() => seeOtherProfile()}>
                <PortraitAvatar
                    source={otherAvatarSource}
                    style={{ width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: AVATAR_SIZE / 2, marginBottom: metrics.hp1_5, backgroundColor: '#2A2A2D' }}
                />
            </TouchableOpacityView>
        );
    }, [otherAvatarSource, seeOtherProfile]);
    const unMatchButton = () => {
        const data = {
            matchId: matchChatUserDetails?.matchId
        }
        dispatch(userUnmatchAPI(data, matchChatUserDetails?.userId))
        setModalVisible(false);
        NavigationService.goBack();
    }
    // Declining a crush note unmatches the two users and returns to the chats list
    const declineCrushNote = () => {
        dispatch(userUnmatchAPI({ matchId: matchChatUserDetails?.matchId }, matchChatUserDetails?.userId))
        setModalVisible(false);
        NavigationService.goBack();
    }
    const unBlockButton = () => {
        const data = {
            blockedId: matchChatUserDetails?.userId,
        };
        dispatch(blockByIdAPIUser(data))
        setModalVisible(false);
        NavigationService.goBack();
    }
    const renderTime = useCallback((props: any) => {
        if (props.currentMessage?._id === 'typing-indicator') return null;
        return (
            <View>
                <Time {...props} timeTextStyle={TIME_TEXT_STYLE} containerStyle={TIME_CONTAINER_STYLE} />
            </View>
        );
    }, []);

    // The message box keeps its own text (see ChatInputBar), so typing never re-renders this screen
    const sendText = useCallback((text: string) => onSend([buildOutgoingMessage(text)]), [onSend]);
    /** Sends a text that answers `reply` (the quote the chat library keeps after a swipe), then clears the quote */
    const sendReplyText = useCallback((text: string, reply: ReplyTarget | null | undefined, clearReply?: () => void) => {
        const message = buildOutgoingMessage(text);
        if (reply) message.replyMessage = { _id: reply._id, text: reply.text, user: { _id: reply.user?._id, name: '' } };
        clearReply?.();
        onSend([message]);
    }, [onSend]);
    /** "You" for my own messages, otherwise the other person's name */
    const replyAuthorName = useCallback((reply: ReplyTarget) =>
        reply.user?._id === USER_ID
            ? 'You'
            : matchChatUserDetailsRef.current?.username || matchChatUserDetailsRef.current?.name || 'Them', []);
    const openPhotoSheet = useCallback(() => photoSheetRef.current?.open(), []);
    const acceptCrushNote = useCallback(() => sendText(CRUSH_NOTE_ACCEPT_MESSAGE), [sendText]);
    const askDeclineCrushNote = useCallback(() => {
        setSaveReportTitle("declineCrush");
        setModalVisible(true);
    }, []);
    // "Block <name>" under a request: the same confirm as Block in the ⋯ menu
    const askBlockFromRequest = useCallback(() => {
        setSaveReportTitle("Block");
        setModalVisible(true);
    }, []);
    // For the contact-details warning in the message box: my last few texts from the past few minutes (newest first),
    // so a number sent in pieces is caught too. Read from the ref only when send is tapped.
    const getRecentSentTexts = useCallback((): string[] => {
        const since = Date.now() - RECENT_TEXTS_WINDOW_MS;
        const texts: string[] = [];
        for (const message of messagesRef.current) {
            if (texts.length >= RECENT_TEXTS_COUNT || message.createdAt.getTime() < since) break;
            if (message.isMine && message.text && !message.viewOnce && (!message.messageType || message.messageType === 'text')) {
                texts.push(message.text);
            }
        }
        return texts;
    }, []);
    const renderCustomInput = useCallback(
        (toolbarProps: any) => {
            const otherName = matchChatUserDetails?.username || matchChatUserDetails?.name || 'them';
            if (crushNoteGate === 'waiting') {
                return <WaitingRequestBar name={otherName} gender={matchChatUserDetails?.gender} bottomInset={insets.bottom} />;
            }
            if (crushNoteGate === 'respond') {
                return (
                    <RespondRequestBar
                        name={otherName}
                        bottomInset={insets.bottom}
                        onAccept={acceptCrushNote}
                        onDecline={askDeclineCrushNote}
                        onBlock={askBlockFromRequest}
                    />
                );
            }
            // Swipe-to-reply: the chat library holds the swiped message and hands it to the toolbar
            const reply: ReplyTarget | null =
                toolbarProps?.replyMessage && toolbarProps.replyMessage._id !== TYPING_INDICATOR_ID ? toolbarProps.replyMessage : null;
            const clearReply: (() => void) | undefined = toolbarProps?.onClearReply;
            return (
                <ChatInputBar
                    key={matchChatUserDetails?.matchId}
                    onSendText={reply ? (text: string) => sendReplyText(text, reply, clearReply) : sendText}
                    onTypingChange={emitTypingStatus}
                    onPhotoPress={openPhotoSheet}
                    getRecentTexts={getRecentSentTexts}
                    replyTo={reply ? { id: reply._id, name: replyAuthorName(reply), text: replyLabel(reply.text), mine: reply.user?._id === USER_ID } : null}
                    onClearReply={clearReply}
                />
            );
        },
        [matchChatUserDetails?.matchId, matchChatUserDetails?.username, matchChatUserDetails?.name, sendText, sendReplyText, replyAuthorName,
            emitTypingStatus, openPhotoSheet, getRecentSentTexts, crushNoteGate, acceptCrushNote, askDeclineCrushNote, askBlockFromRequest, insets.bottom,
            matchChatUserDetails?.gender]
    );
    // The actions sheet is a native modal. iOS cannot present another modal (the unmatch / block dialogs) while it is still
    // being dismissed and silently drops it, so the chosen action runs only once the sheet has really closed.
    const pendingActionRef = useRef<(() => void) | null>(null);
    const onActionsSheetClosed = useCallback(() => {
        const action = pendingActionRef.current;
        pendingActionRef.current = null;
        if (!action) return;
        setTimeout(action, Platform.OS === "ios" ? 400 : 0);
    }, []);
    const onthreedot = (index: any) => {
        if (index == "0") pendingActionRef.current = () => { setSaveReportTitle("unMatch"); setModalVisible(true); };
        else if (index == "1") pendingActionRef.current = () => openReport({ reportedUserId: matchChatUserDetails?.userId });
        else if (index == "2") pendingActionRef.current = () => { setSaveReportTitle("Block"); setModalVisible(true); };
        else return;
        refFilter?.current?.close();
    };
    const openActionsSheet = useCallback(() => refFilter?.current?.open(), []);
    const showFullProfile = useCallback((item: any, index: number = 0) => {
        setGallaryData(item);
        setSelectedImageIndex(index);
        setFullImage(true);
    }, []);
    const sendEmptyMessage = useCallback((text: string) => {
        if (!text?.trim()) return;
        onSend([buildOutgoingMessage(text.trim())]);
    }, [onSend]);
    const forEmptyChat = !!route?.params?.forEmptyChat;
    const chatEmptyRender = useCallback(() => {
        // Still loading the history: the loader shows, not the "Say Hi!" of an empty chat
        if (!historyReady || !forEmptyChat || crushNoteGate) return null
        return (
            // The chat list is upside down, so this is turned back. Android flips the list with a 180deg rotation, but iOS
            // mirrors it vertically (scaleY -1): rotating here as well left the iOS text mirrored left-to-right.
            <View style={{ transform: Platform.OS === "ios" ? [{ scaleY: -1 }] : [{ rotate: "180deg" }], }}>
                <TouchableOpacityView activeOpacity={0.7} onPress={() => sendEmptyMessage("Hi")} style={{ alignItems: "center", justifyContent: "center" }}>
                    <FastImage source={helloHand} resizeMode='contain' style={{ height: metrics.hp18, width: metrics.hp18, }} />
                    <TouchableOpacityView activeOpacity={0.7} onPress={() => sendEmptyMessage("Hi")}>
                        <ImageBackground source={emptyTextImage} resizeMode='stretch' style={{ paddingHorizontal: metrics.hp2, paddingVertical: metrics.hp1, alignItems: "center", justifyContent: "center" }}>
                            <AppText color={WHITE} type={THIRTEEN} weight={INTER_SEMI_BOLD}>
                                Say Hi!
                            </AppText>
                        </ImageBackground>
                    </TouchableOpacityView>
                </TouchableOpacityView>
                <ScrollView showsHorizontalScrollIndicator={false} horizontal={true} contentContainerStyle={{ marginTop: metrics.hp25 }}>
                    {EmptyDataText?.map((item) => {
                        return (
                            <TouchableOpacityView key={item.id} activeOpacity={0.7} onPress={() => sendEmptyMessage(item.text)} style={{ marginLeft: metrics.hp1 }}>
                                <ImageBackground key={item.id} source={emptyTextImage} resizeMode='stretch' style={{ paddingHorizontal: metrics.hp2, paddingVertical: metrics.hp1, alignItems: "center", justifyContent: "center", }}>
                                    <AppText color={WHITE} type={THIRTEEN} weight={INTER_SEMI_BOLD}>
                                        {item.text}
                                    </AppText>
                                </ImageBackground>
                            </TouchableOpacityView>
                        )
                    })}
                </ScrollView>
            </View>
        )
    }, [forEmptyChat, sendEmptyMessage, crushNoteGate, historyReady]);

    // Swipe a message right to reply (WhatsApp style). Off while a crush note waits for an answer (no message box then).
    // Kept stable: the list re-renders every row when this object changes.
    // The swipe is our own SwipeToReplyRow (smoother than the library's swipeable, which opened fully and then snapped
    // back); the library still keeps the reply itself, through the `onSwipe` it hands every row.
    // Jump-to-message highlight: which row flashes, and how strongly (see jumpToMessage)
    const highlightId = useSharedValue('');
    const highlight = useSharedValue(0);
    const renderMessage = useCallback((props: any) => {
        const swipe = props.swipeToReply;
        const message = props.currentMessage;
        const canReply = !!swipe?.isEnabled && !!message && message._id !== TYPING_INDICATOR_ID && !message.system;
        return (
            <SwipeToReplyRow
                enabled={canReply}
                onReply={() => swipe?.onSwipe?.(message)}
                messageId={String(message?._id)}
                highlightId={highlightId}
                highlight={highlight}
            >
                <Message {...props} swipeToReply={LIBRARY_SWIPE_OFF} />
            </SwipeToReplyRow>
        );
    }, [highlightId, highlight]);
    // ---- Message request intro (above the messages) ----
    // Their age / city for the card: the match entry usually lacks them, so the profile is read once (a plain read:
    // profile views are registered separately, never by this call)
    const [requestProfile, setRequestProfile] = useState<any>(null);
    useEffect(() => {
        setRequestProfile(null);
        const userId = matchChatUserDetails?.userId;
        if (crushNoteGate !== 'respond' || !userId) return;
        let cancelled = false;
        Promise.resolve(appOperation.customer.otherDataProfileAPI({ userId }))
            .then((res: any) => {
                if (!cancelled && res?.statusCode == 200) setRequestProfile(res?.data ?? null);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [crushNoteGate, matchChatUserDetails?.userId]);
    const requestIntro = useMemo(() => {
        const name = matchChatUserDetails?.username || matchChatUserDetails?.name || 'them';
        if (crushNoteGate === 'waiting') {
            return <SentRequestIntro name={name} gender={matchChatUserDetails?.gender ?? requestProfile?.gender} />;
        }
        if (crushNoteGate === 'respond') {
            return (
                <ReceivedRequestCard
                    name={name}
                    age={matchChatUserDetails?.age ?? requestProfile?.age}
                    city={matchChatUserDetails?.city ?? requestProfile?.city}
                    avatarSource={profileImageSource(matchChatUserDetails)}
                    onViewProfile={seeOtherProfile}
                />
            );
        }
        return null;
    }, [crushNoteGate, matchChatUserDetails, requestProfile, seeOtherProfile]);

    // ---- Tap a reply's quote: jump to the original message and flash it (WhatsApp style) ----
    const flashMessage = useCallback((id: string, delayMs: number) => {
        highlightId.value = id;
        highlight.value = 0;
        highlight.value = withDelay(delayMs, withSequence(
            withTiming(1, { duration: 200 }),
            withDelay(700, withTiming(0, { duration: 500 }))
        ));
    }, [highlightId, highlight]);
    const scrollRetryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => () => {
        if (scrollRetryRef.current) clearTimeout(scrollRetryRef.current);
    }, []);
    const jumpToMessage = useCallback((replyId: string | number) => {
        const id = String(replyId);
        const list: ChatMessage[] = chatMessagesRef.current;
        const index = list.findIndex((message) => String(message._id) === id || message.serverId === id);
        if (index < 0) {
            // Older than the loaded pages (or deleted)
            toastAlert.showToastError("This message isn't loaded. Scroll up to see older messages.");
            return;
        }
        messageListRef.current?.scrollToIndex?.({ index, animated: true, viewPosition: 0.5 });
        flashMessage(String(list[index]._id), 350);
    }, [flashMessage]);
    // Rows far up are not measured yet, so scrollToIndex can't reach them in one go: go to the estimated spot, then retry
    const listProps = useMemo(() => ({
        // A message request shows its intro above the messages (the list is inverted, so its footer is the top)
        ...(requestIntro ? { ListFooterComponent: requestIntro } : {}),
        // Fast scrolling: the library's defaults (Android removing off-screen rows, 10 rows per batch every 50 ms,
        // about 4 screens kept) left blank space that filled in slowly. Messages are light rows, so more of them are
        // kept ready around the screen and new ones are drawn in bigger, quicker batches.
        removeClippedSubviews: false,
        initialNumToRender: 20,
        maxToRenderPerBatch: 20,
        updateCellsBatchingPeriod: 16,
        windowSize: 21,
        onScrollToIndexFailed: (info: { index: number; averageItemLength: number }) => {
            messageListRef.current?.scrollToOffset?.({ offset: info.averageItemLength * info.index, animated: true });
            if (scrollRetryRef.current) clearTimeout(scrollRetryRef.current);
            scrollRetryRef.current = setTimeout(() => {
                scrollRetryRef.current = null;
                if (info.index < chatMessagesRef.current.length) {
                    messageListRef.current?.scrollToIndex?.({ index: info.index, animated: true, viewPosition: 0.5 });
                }
            }, 300);
        },
    }), [requestIntro]);
    const jumpToMessageRef = useRef(jumpToMessage);
    jumpToMessageRef.current = jumpToMessage;
    const renderMessageReply = useCallback(
        ({ replyMessage }: any) => (
            <BubbleReplyQuote
                quote={{ name: replyAuthorName(replyMessage), text: replyLabel(replyMessage?.text), mine: replyMessage?.user?._id === USER_ID }}
                onPress={() => jumpToMessageRef.current(replyMessage?._id)}
            />
        ), [replyAuthorName]);
    const replyProps = useMemo(
        () => ({
            swipe: { isEnabled: !crushNoteGate, direction: 'right' as const },
            renderMessageReply,
        }),
        [crushNoteGate, renderMessageReply]
    );
    // Props handed to the chat list are kept stable, so an unrelated state change never makes the whole list re-render
    const chatUser = useMemo(
        () => ({ _id: USER_ID, name: 'Gurrent User', avatar: dummyProfileFor(userData?.gender) }),
        [userData?.gender]
    );
    const loadEarlierMessagesProps = useMemo(
        () => ({
            isAvailable: hasMoreMessages,
            onPress: loadOlderMessages,
            isLoading: isLoadingMore,
            isInfiniteScrollEnabled: true,
            activityIndicatorColor: colors.purple,
            activityIndicatorSize: 'small' as const,
        }),
        [hasMoreMessages, loadOlderMessages, isLoadingMore]
    );
    const renderLoadEarlier = useCallback(() => {
        if (!hasMoreMessages || !isLoadingMore) return null;
        return (
            <View style={{ paddingVertical: 10, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={colors.purple} />
            </View>
        );
    }, [hasMoreMessages, isLoadingMore]);

    // Safety tip on an empty chat and on a message request (a stranger's first message); gone once closed
    const [safetyTipClosed, setSafetyTipClosed] = useState(false);
    const hasRealMessages = chatMessages.some((message: any) => message._id !== TYPING_INDICATOR_ID);
    const showSafetyTip = !safetyTipClosed && (!!crushNoteGate || (forEmptyChat && !hasRealMessages));

    return (
        <AppSafeAreaView color={newColor.blackNew}>
            <ChatHeader onPress={openActionsSheet} seeProfileOther={seeOtherProfile} />
            <ImageBackground
                source={chatBackground}
                resizeMode="cover"
                style={styles.containerChat}>
                {showSafetyTip ? (
                    <View style={styles.safetyTip}>
                        <FastImage source={verifyShieldIcon} resizeMode="contain" style={styles.safetyIcon} tintColor="#E6B7A8" />
                        <View style={styles.safetyTexts}>
                            <AppText type={TWELVE} weight={INTER_SEMI_BOLD} color={WHITE}>
                                Never share your OTP, UPI ID or personal details.
                            </AppText>
                            <AppText type={ELEVEN} weight={INTER_MEDIUM} color={OPECITY}>
                                Parpple will never ask for them.
                            </AppText>
                        </View>
                        <TouchableOpacityView onPress={() => setSafetyTipClosed(true)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={styles.safetyClose}>
                            <CloseCross size={10} color="#FFFFFF" thickness={1.8} />
                        </TouchableOpacityView>
                    </View>
                ) : null}
                <KeyboardInsetView>
                <Animated.View style={[styles.messagesFade, { opacity: messagesOpacity }]}>
                <Chat
                    messages={chatMessages}
                    isTyping={isOtherTyping}
                    renderTypingIndicator={renderTypingIndicator}
                    onSend={onSend}
                    user={chatUser}
                    renderAvatar={renderAvatar}
                    renderBubble={renderBubble}
                    renderDay={renderDay}
                    renderTime={renderTime}
                    renderInputToolbar={renderCustomInput}
                    renderChatEmpty={chatEmptyRender}
                    isUserAvatarVisible={false}
                    // Keyboard lift is handled by KeyboardInsetView (real IME inset)
                    keyboardAvoidingViewProps={{ enabled: false }}
                    loadEarlierMessagesProps={loadEarlierMessagesProps}
                    theme={CHAT_THEME}
                    darkTheme={CHAT_THEME}
                    renderLoadEarlier={renderLoadEarlier}
                    reply={replyProps}
                    renderMessage={renderMessage}
                    listProps={listProps}
                    messagesContainerRef={messageListRef}
                />
                </Animated.View>
                </KeyboardInsetView>
                {/* First load without a cached history: a loader instead of an empty chat */}
                {!historyReady && chatMessages.length === 0 ? (
                    <View pointerEvents="none" style={styles.historyLoader}>
                        <ActivityIndicator size="small" color="#E6B7A8" />
                    </View>
                ) : null}
                {isChatTransitioning && (
                    <View style={styles.loaderContainer}>
                        <ActivityIndicator size="large" color={colors.purple} />
                    </View>
                )}
            </ImageBackground>
            
            <Modal animationType="fade" transparent statusBarTranslucent visible={!!deleteTarget} onRequestClose={() => !isDeleting && setDeleteTarget(null)}>
                <View style={styles.centeredView}>
                    <View style={[styles.confirmContainer, { height: undefined, paddingVertical: metrics.hp3 }]}>
                        <AppText style={{ textAlign: "center" }} type={TWENTY_FOUR} weight={SCHEHERAZADE_BOLD} color={WHITE}>
                            Delete message?
                        </AppText>
                        <AppText style={{ textAlign: "center", marginTop: metrics.hp1, marginHorizontal: metrics.hp2 }} type={TWELVE} weight={INTER_MEDIUM} color={OPECITY} numberOfLines={3}>
                            {deleteTarget?.text}
                        </AppText>
                        <AppText style={{ textAlign: "center", marginTop: metrics.hp1 }} type={TEN} weight={INTER_MEDIUM} color={OPECITY}>
                            This can't be undone.
                        </AppText>
                        <TouchableOpacityView onPress={confirmDelete} disabled={isDeleting} style={[styles.ediButton, { backgroundColor: "#E6B7A8", marginTop: metrics.hp3, width: "55%", opacity: isDeleting ? 0.6 : 1 }]}>
                            {isDeleting ? <ActivityIndicator size="small" color={BLACK} /> : (
                                <AppText color={BLACK} weight={INTER_SEMI_BOLD} type={TWELVE}>
                                    Yes, Delete
                                </AppText>
                            )}
                        </TouchableOpacityView>
                        <AppText onPress={() => !isDeleting && setDeleteTarget(null)} weight={INTER_SEMI_BOLD} type={TWELVE} style={{ textAlign: "center", marginTop: metrics.hp2 }} color={WHITE}>
                            No, cancel
                        </AppText>
                    </View>
                </View>
            </Modal>
            <ViewOncePhotoViewer visible={viewOncePhotos.viewerVisible} imageUri={viewOncePhotos.viewerImage} onClose={viewOncePhotos.closeViewer} />
            {/* Gallery / Camera for a view-once photo: dark sheet with the hand-drawn top edge (same as Home's filter) */}
            <RBSheet ref={photoSheetRef} openDuration={150} closeDuration={150} onClose={onPhotoSheetClosed}
                draggable
                height={metrics.hp32 + metrics.hp1 + insets.bottom}
                customModalProps={{ statusBarTranslucent: true, navigationBarTranslucent: true }}
                customStyles={SHEET_STYLES}>
                <ImageBackground source={sheetBg} resizeMode="stretch" style={styles.sheetBackground} />
                <SheetTitle title="Send a Photo" />
                <View style={[styles.containerRb, { paddingBottom: insets.bottom + metrics.hp1 }]}>
                    <SheetRow icon={gallaryICon} title="Gallery" description="Send a photo from your library. It can be opened only once." onPress={() => choosePhotoSource('gallery')} />
                    <SheetRow icon={addPhotoIcon} title="Camera" description="Take a new photo and send it. It can be opened only once." onPress={() => choosePhotoSource('camera')} />
                </View>
            </RBSheet>
            {/* Unmatch / Report / Block from the header's three dots */}
            <RBSheet ref={refFilter} openDuration={100} onClose={onActionsSheetClosed}
                draggable
                height={metrics.hp44 + insets.bottom}
                customModalProps={{ statusBarTranslucent: true, navigationBarTranslucent: true }}
                customStyles={SHEET_STYLES}>
                <ImageBackground source={sheetBg} resizeMode="stretch" style={styles.sheetBackground} />
                <SheetTitle title="Chat Options" />
                <View style={[styles.containerRb, { paddingBottom: insets.bottom + metrics.hp1 }]}>
                    {threeDotData?.map((item, index) => (
                        <SheetRow
                            key={index}
                            icon={item.icon}
                            title={`${item.headLine} ${(matchChatUserDetails?.username ? matchChatUserDetails?.username : matchChatUserDetails?.name) ?? ""}`.trim()}
                            description={item.disLine}
                            onPress={() => onthreedot(index)}
                        />
                    ))}
                </View>
            </RBSheet>
            {/* statusBarTranslucent like the app's other popups: the dimmed backdrop covers the whole screen (also under
                the status bar) and the card sits centred, instead of being pushed down past it */}
            <Modal
                animationType="fade"
                transparent={true}
                statusBarTranslucent
                visible={modalVisible}
                onRequestClose={() => setModalVisible(false)}>
                {saveReportTitle == "unMatch" &&
                    <ConfirmCard
                        image={unmatchModalDark}
                        title="Would you like to unmatch this user?"
                        confirmLabel="Yes, Unmatch"
                        onConfirm={() => unMatchButton()}
                        onCancel={() => setModalVisible(false)}
                    />}
                {saveReportTitle == "declineCrush" &&
                    <ConfirmCard
                        image={unmatchModalDark}
                        title="Are you sure you want to decline this chat?"
                        confirmLabel="Yes, Decline"
                        onConfirm={declineCrushNote}
                        onCancel={() => setModalVisible(false)}
                    />}
                {saveReportTitle == "Block" &&
                    <ConfirmCard
                        image={blockModalDark}
                        title={`Block ${matchChatUserDetails?.name || "this user"}?`}
                        message="You won’t be able to undo this. Are you sure you want to continue?"
                        confirmLabel="Yes, Block"
                        onConfirm={() => unBlockButton()}
                        onCancel={() => setModalVisible(false)}
                    />}
            </Modal>

            <Modal
                animationType="fade"
                visible={otherUserProfie}
                statusBarTranslucent
                onRequestClose={() => setOtherUserProfile(false)}>
                <SeeOtherUserProfile currentProfileData={currentProfileData} setModalVisible={setOtherUserProfile}
                    showFullProfile={showFullProfile} />
                {/* Inside the profile modal: iOS cannot show a second, separate modal over one that is already open */}
                <Modal
                    animationType="fade"
                    transparent
                    statusBarTranslucent
                    visible={fullImage}
                    onRequestClose={() => setFullImage(false)}>
                    <FullScreenImage gallaryData={gallaryData} setFullImage={setFullImage} initialIndex={selectedImageIndex} />
                </Modal>
            </Modal>
        </AppSafeAreaView>
    );
};

export default TakingScreen;

const SHEET_CREAM = "#F2EDE7";
const SHEET_MUTED = "#A9A6A8";

/** Both bottom sheets: transparent container, the colour and top edge come from the sheetBg image */
const SHEET_STYLES = {
    wrapper: { backgroundColor: "rgba(12, 12, 14, 0.6)" },
    // The white drag line at the top (same as Home's filter sheet)
    draggableIcon: { backgroundColor: SHEET_CREAM, width: metrics.hp6 },
    container: { backgroundColor: "transparent" },
};

/** Sheet title under the drag line, with a thin line below it (same as Home's "Search Priority") */
const SheetTitle = ({ title }: { title: string }) => (
    <>
        <AppText type={TWENTY_TWO} weight={PLAYFAIR_BOLD} color={WHITE} style={styles.sheetTitle}>
            {title}
        </AppText>
        <View style={styles.sheetTitleDivider} />
    </>
);

/** One option in a bottom sheet: cream icon, title and a muted line, on the dark rounded box */
const SheetRow = ({ icon, title, description, onPress }: { icon: any; title: string; description: string; onPress: () => void }) => (
    <TouchableOpacityView onPress={onPress}>
        <ImageBackground source={chatUnreadBg} resizeMode="stretch" style={styles.containerViewRb}>
            <FastImage source={icon} resizeMode='contain' tintColor={SHEET_CREAM} style={styles.rbIcon} />
            <View style={styles.textContainerRb}>
                <AppText type={FIFTEEN} weight={OUTFIT_SEMI_BOLD} color={WHITE} numberOfLines={1} style={{ color: SHEET_CREAM }}>
                    {title}
                </AppText>
                <AppText type={TWELVE} weight={OUTFIT_REGULAR} color={WHITE} style={styles.rbDescription}>
                    {description}
                </AppText>
            </View>
        </ImageBackground>
    </TouchableOpacityView>
);

const styles = StyleSheet.create({
    // Safety tip under the header (dark theme)
    safetyTip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: metrics.hp2,
        paddingVertical: metrics.hp1_2,
        backgroundColor: '#2A2A2D',
        borderBottomWidth: 1,
        borderBottomColor: '#E6B7A830',
    },
    safetyIcon: {
        height: 18,
        width: 18,
        marginRight: metrics.hp1_2,
    },
    safetyTexts: {
        flex: 1,
        gap: 2,
    },
    safetyClose: {
        height: 24,
        width: 24,
        borderRadius: 12,
        backgroundColor: '#555359',
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: metrics.hp1,
    },
    tickContainer: {
        marginLeft: 4,
        marginBottom: 1,
        justifyContent: 'center',
    },
    tickRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    tickCheck: {
        width: TICK_SIZE * 0.5,
        height: TICK_SIZE,
        borderRightWidth: 1.6,
        borderBottomWidth: 1.6,
        transform: [{ rotate: '45deg' }],
    },
    tickSecond: {
        marginLeft: -TICK_SIZE * 0.15,
    },containerChat: { flex: 1, backgroundColor: newColor.blackNew, overflow: 'hidden' },
    sheetBackground: { ...StyleSheet.absoluteFillObject, zIndex: -1 },
    sheetTitle: { color: SHEET_CREAM, textAlign: "center", marginTop: metrics.hp1 },
    sheetTitleDivider: { height: StyleSheet.hairlineWidth, backgroundColor: "rgba(255,255,255,0.12)", marginTop: metrics.hp2 },
    containerRb: { paddingHorizontal: metrics.hp2, paddingTop: metrics.hp2 },
    containerViewRb: { paddingHorizontal: metrics.hp1_5, paddingVertical: metrics.hp1_8, flexDirection: "row", alignItems: "center", marginBottom: metrics.hp1 },
    rbIcon: { height: metrics.hp2_5, width: metrics.hp2_5, marginLeft: metrics.hp0_5 },
    textContainerRb: { flex: 1, paddingLeft: metrics.hp2, paddingRight: metrics.hp1 },
    rbDescription: { color: SHEET_MUTED, marginTop: metrics.hp0_3, lineHeight: 17 },
    centeredView: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: colors.transparentBlack,
        paddingHorizontal: metrics.hp2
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
    },    loaderContainer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: newColor.blackNew,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 1000,
    },
    messagesFade: {
        flex: 1,
    },
    historyLoader: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center',
    },
    typingBubbleWrapper: {
        marginBottom: metrics.hp1_2,
        marginLeft: metrics.hp2,
        alignSelf: 'flex-start',
    },
    // Same colour as their messages
    typingBubble: {
        backgroundColor: '#35343A',
        borderRadius: metrics.hp1_5,
        paddingHorizontal: metrics.hp1,
        paddingVertical: metrics.hp0_5,
        flexDirection: 'row',
        alignItems: 'center',
        marginLeft: metrics.hp1_7,
    },
    typingDotsContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: metrics.hp0_5,
    },
    typingDot: {
        backgroundColor: '#6E7380',
        borderRadius: metrics.hp0_5,
    },});
