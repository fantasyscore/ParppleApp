import React, { memo, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { createSocket } from './Socket';
import GlobalNotificationBanner from './GlobalNotificationBanner';
import { useDispatch, useStore } from 'react-redux';
import { setNewMatches } from '../slices/loginServices/authSlice';
import { getNewMatches, markChatHistoryStale, noteChatListLocalUpdate, scheduleChatHistoryRefresh } from '../actions/authActions';
import { markProcessedMany } from '../slices/inAppNotificationSlice';

const KEEP_ALIVE_MS = 3000;
/**
 * The keys of handled notifications (only bookkeeping, the Set below already blocks repeats at once) are collected
 * for this long and stored in one update, instead of one store update per message when several people write at once.
 * The chats list itself is NOT delayed: it is updated the moment a message arrives, so it always follows the order in
 * which things happen (a reply sent right after, another chat written to, a refresh from the server).
 */
const PROCESSED_FLUSH_MS = 300;

// Module-level singleton: dedupe survives tab switching/reconnects and blocks repeated popups.
const seenNotificationKeys = new Set<string>();

interface NotificationData {
    matchId: string;
    senderId: string;
    senderName: string;
    messagePreview: string;
    profilePicture?: string;
    timestamp: string;
    gender?: string;
    /** false: there is no chat to open (a crush note from someone with no match yet) */
    openable?: boolean;
}

const GlobalNotificationManager: React.FC = () => {
    const dispatch = useDispatch();
    const store = useStore();

    const [notification, setNotification] = useState<NotificationData | null>(null);

    // Refs that stay up to date WITHOUT subscribing the component to redux re-renders
    const userIdRef = useRef<string | null>(null);
    const newMatchesRef = useRef<any[]>([]);
    const activeChatMatchIdRef = useRef<string | null>(null);
    const processedRef = useRef<Record<string, true>>({});
    /** The last account signed in on this phone (kept while signed out), to notice when a different one signs in */
    const lastAccountIdRef = useRef<string | null>(null);
    const notificationRef = useRef<NotificationData | null>(null);
    const socketRef = useRef<any>(null);

    useEffect(() => {
        notificationRef.current = notification;
    }, [notification]);

    const getNotificationKey = (response: any) => {
        const type = response?.type || 'unknown';

        // Prefer MESSAGE identity for new_message (notificationId can change on re-emit)
        if (type === 'new_message') {
            const messageId =
                response?.messageId ||
                response?.message_id ||
                response?.message?._id ||
                response?.message?.id ||
                response?._id ||
                response?.id;
            if (messageId) return `new_message:${String(messageId)}`;

            // Use createdAt/timestamp if available (user requirement) to keep key stable across re-emits
            const matchId = response?.matchId || '';
            const senderId = response?.senderId || '';
            const createdAt = response?.createdAt || response?.timestamp || response?.created_at || '';
            if (createdAt) return `new_message:${matchId}:${senderId}:${String(createdAt)}`;

            // Last resort: keep stable-ish (no timestamp)
            const messageType = response?.messageType || '';
            const preview = String(response?.messagePreview || '').trim();
            return `new_message:${matchId}:${senderId}:${messageType}:${preview}`;
        }

        if (type === 'crushNote') {
            const messageId =
                response?.messageId ||
                response?.message_id ||
                response?._id ||
                response?.id;
            if (messageId) return `crushNote:${String(messageId)}`;
            const fromUserId = response?.fromUserId || '';
            const preview = String(response?.messagePreview || '').trim();
            return `crushNote:${fromUserId}:${preview}`;
        }

        // Generic: use explicit ids if present, otherwise stable composite
        const genericId =
            response?.notificationId ||
            response?.notification_id ||
            response?._id ||
            response?.id;
        if (genericId) return `${type}:${String(genericId)}`;

        const matchId = response?.matchId || response?.fromUserId || '';
        const sender = response?.senderId || response?.fromUserId || response?.userId || '';
        const preview = String(response?.messagePreview || '').trim();
        return `${type}:${matchId}:${sender}:${preview}`;
    };

    useEffect(() => {
        // One-time subscription to store changes (does NOT cause component re-render)
        const syncFromStore = () => {
            const state: any = store.getState();
            const nextUserId: string | null = state?.auth?.userData?._id || null;
            if (nextUserId && lastAccountIdRef.current && nextUserId !== lastAccountIdRef.current) {
                // A different account signed in on this phone: the previous account's handled notifications are forgotten
                seenNotificationKeys.clear();
            }
            if (nextUserId) {
                lastAccountIdRef.current = nextUserId;
            }
            userIdRef.current = nextUserId;
            newMatchesRef.current = state?.auth?.newMatches || [];
            activeChatMatchIdRef.current = state?.inAppNotification?.activeChatMatchId || null;
            const processedMap = state?.inAppNotification?.processed || {};
            // Seed singleton dedupe from redux state. This runs on every store change in the app, so the (up to 1000)
            // keys are copied only when the processed map itself changed
            if (processedMap !== processedRef.current) {
                processedRef.current = processedMap;
                Object.keys(processedMap).forEach((k) => seenNotificationKeys.add(k));
            }

            // CRITICAL: If user opened the chat related to the currently visible notification, dismiss instantly.
            // This must be instant and use smooth animation (handled by GlobalNotificationBanner)
            const currentNotif = notificationRef.current;
            if (currentNotif?.matchId && activeChatMatchIdRef.current === currentNotif.matchId) {
                console.log('[GlobalNotificationManager] Removing in-app notification - user opened matching chat:', currentNotif.matchId);
                setNotification(null);
            }
        };

        // Initial sync + subscribe
        syncFromStore();
        const unsubscribe = store.subscribe(syncFromStore);

        return () => {
            unsubscribe();
        };
    }, [store]);

    // ---- Handled-notification keys, stored in one update every PROCESSED_FLUSH_MS ----
    const pendingProcessedKeysRef = useRef<string[]>([]);
    /** The account the waiting keys belong to */
    const pendingKeysUserIdRef = useRef<string | null>(null);
    const processedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const flushProcessedKeys = () => {
        processedTimerRef.current = null;
        const keys = pendingProcessedKeysRef.current;
        if (keys.length === 0) return;
        pendingProcessedKeysRef.current = [];
        // Logging out resets the whole store: keys collected for the account that was signed in then are dropped
        // instead of being written into the next session's (fresh) store
        const signedInUserId = (store.getState() as any)?.auth?.userData?._id || null;
        if (!signedInUserId || signedInUserId !== pendingKeysUserIdRef.current) {
            return;
        }
        dispatch(markProcessedMany(keys));
    };
    const flushProcessedRef = useRef(flushProcessedKeys);
    flushProcessedRef.current = flushProcessedKeys;
    // When this unmounts, keys still waiting are stored right away (for the account still signed in, see above)
    useEffect(() => () => {
        if (processedTimerRef.current) {
            clearTimeout(processedTimerRef.current);
            flushProcessedRef.current();
        }
    }, []);
    const rememberProcessed = (key: string) => {
        const userId = userIdRef.current;
        // Keys still waiting from another account (signed out meanwhile) are not mixed in with this one's
        if (pendingKeysUserIdRef.current !== userId) {
            pendingProcessedKeysRef.current = [];
        }
        pendingKeysUserIdRef.current = userId;
        pendingProcessedKeysRef.current.push(key);
        if (!processedTimerRef.current) {
            processedTimerRef.current = setTimeout(() => flushProcessedRef.current(), PROCESSED_FLUSH_MS);
        }
    };

    /**
     * A message arrived in a chat: the chats list shows it as that chat's last message, counts it as unread when
     * asked, and moves the chat to the top. Written at once, on the list as it is right now, so every change keeps
     * the order in which things happened. A chat that isn't in the loaded list is left alone (as before).
     */
    const applyChatListMessage = (matchId: string, lastMessage: any, countsAsUnread: boolean) => {
        const state: any = store.getState();
        // A chat that isn't open: its cached history lacks this message, so it is refreshed in the background and
        // opening the chat shows the message at once (instead of it popping in a moment later)
        if (String(state?.inAppNotification?.activeChatMatchId ?? '') !== String(matchId)) {
            markChatHistoryStale(matchId);
            scheduleChatHistoryRefresh();
        }
        const chats: any[] = state?.auth?.newMatches || [];
        const index = chats.findIndex((chat: any) => String(chat?.matchId) === String(matchId));
        if (index < 0) return;
        const chat = chats[index];
        const updatedChat = {
            ...chat,
            lastMessage,
            ...(countsAsUnread ? { unreadCount: (chat.unreadCount || 0) + 1 } : {}),
        };
        dispatch(setNewMatches([updatedChat, ...chats.slice(0, index), ...chats.slice(index + 1)]));
        // A list refresh already on its way must not undo this (see getNewMatches); the chat moved to the top
        noteChatListLocalUpdate(matchId, true);
    };

    // Shared notification handler to avoid code duplication
    const createNotificationHandler = () => {
        return (response: any) => {
            console.log('[GlobalNotificationManager] Received notification:', response?.type, {
                matchId: response?.matchId,
                senderId: response?.senderId,
            });

            const key = getNotificationKey(response);
            if (seenNotificationKeys.has(key) || processedRef.current?.[key]) {
                console.log('[GlobalNotificationManager] Notification already processed, skipping:', key);
                return;
            }
            seenNotificationKeys.add(key);
            // Stored with the next batch; the Set above already blocks a repeat in the meantime
            rememberProcessed(key);

            // Get current state from store at the time of notification (not from refs which might be stale)
            const state: any = store.getState();
            const activeChatMatchId = state?.inAppNotification?.activeChatMatchId || null;
            const currentUserIdInner = userIdRef.current;
            const currentMatches = newMatchesRef.current;

            if (response?.type === 'new_message') {
                const { matchId, senderId, messagePreview, timestamp } = response;

                // Update chat list (always update, even if user is in same TakingScreen): last message and moved to the
                // top. It counts as unread only when someone else sent it AND that chat is not the one open.
                if (matchId) {
                    const fromSomeoneElse = String(senderId) !== String(currentUserIdInner);
                    const chatIsOpen = !!activeChatMatchId && String(activeChatMatchId) === String(matchId);
                    applyChatListMessage(
                        matchId,
                        { text: messagePreview, content: messagePreview, createdAt: timestamp, senderId: senderId },
                        fromSomeoneElse && !chatIsOpen
                    );
                }

                // Only show notification if message is from other user AND not the currently open chat
                if (senderId !== currentUserIdInner) {
                    if (activeChatMatchId && activeChatMatchId === matchId) {
                        console.log('[GlobalNotificationManager] Skipping notification banner - user is in same TakingScreen:', matchId);
                        return;
                    }
                    const chat = currentMatches.find((c: any) => c.matchId === matchId);
                    console.log('[GlobalNotificationManager] Showing notification banner for matchId:', matchId);
                    setNotification({
                        matchId,
                        senderId,
                        // The matches list may not contain this chat yet; fall back to what the server sent
                        senderName: chat?.username || chat?.name || response?.senderName,
                        messagePreview,
                        profilePicture: chat?.profilePicture?.url,
                        timestamp,
                        gender: chat?.gender
                    });
                }
            } else if (response?.type === 'crushNote') {
                const { fromUserId, fromUserName, messagePreview, createdAt } = response;

                // A crush note lands in the chat with that person, so it counts as an unread chat message
                const chat = currentMatches.find((c: any) => String(c.userId) === String(fromUserId));
                const isChatOpen = Boolean(chat && activeChatMatchId && activeChatMatchId === chat.matchId);
                if (chat && fromUserId !== currentUserIdInner) {
                    // Last message, unread count and newest conversation first, like for regular messages
                    applyChatListMessage(
                        chat.matchId,
                        { text: messagePreview, content: messagePreview, createdAt, senderId: fromUserId, type: 'crushNote' },
                        !isChatOpen
                    );
                }

                // No banner while that chat is on screen
                if (isChatOpen) {
                    console.log('[GlobalNotificationManager] Skipping crushNote notification - user is in same TakingScreen:', fromUserId);
                    return;
                }

                if (fromUserId !== currentUserIdInner) {
                    console.log('[GlobalNotificationManager] Showing crushNote notification banner for fromUserId:', fromUserId);
                    setNotification({
                        matchId: chat?.matchId ?? fromUserId,
                        senderId: fromUserId,
                        senderName: fromUserName || chat?.username || chat?.name,
                        messagePreview,
                        profilePicture: chat?.profilePicture?.url,
                        timestamp: createdAt,
                        gender: chat?.gender,
                        // Without its chat, matchId above is only the sender's id: nothing to open
                        openable: !!chat?.matchId,
                    });
                }
            }
        };
    };

    // Always points at the latest handler so the socket listener never goes stale
    const handlerRef = useRef<(response: any) => void>(() => { });
    handlerRef.current = createNotificationHandler();

    useEffect(() => {
        // One stable function attached to the socket; it forwards to the latest handler
        const onInAppNotification = (response: any) => handlerRef.current(response);
        const onConnectError = (error: any) => {
            console.warn('[GlobalNotificationManager] Socket connection error:', error?.message ?? error);
        };
        let attachedTo: any = null;

        const detach = () => {
            // Remove only OUR listener: the socket is shared with other screens
            try {
                attachedTo?.off?.('in_app_notification', onInAppNotification);
                attachedTo?.off?.('connect_error', onConnectError);
                attachedTo?.disconnect?.();
            } catch (e) {
                // ignore
            }
            attachedTo = null;
            socketRef.current = null;
        };

        const ensureSocket = () => {
            const currentUserId = userIdRef.current;
            if (!currentUserId) return;
            // The keep-alive timer keeps running in the background (Android): never open a socket there, or the
            // backend sees the user online and sends an in-app notification instead of a push notification
            if (AppState.currentState === 'background' || AppState.currentState === 'inactive') return;
            // Healthy already
            if (attachedTo && !attachedTo.isClosed) return;

            attachedTo = null;
            const { config } = require('../config/config');
            const url = `${config.BASE_URL}?userId=${currentUserId}`;
            const socket = createSocket(url);
            socketRef.current = socket;
            attachedTo = socket;
            socket.on('in_app_notification', onInAppNotification);
            // Named, so detach() removes exactly this one (the socket is shared and lives on while a chat is open)
            socket.on('connect_error', onConnectError);
        };

        // Keep-alive: another screen, logout or going to the background may have closed our socket,
        // and the user may only become known after start-up. Re-check regularly.
        ensureSocket();
        const keepAlive = setInterval(ensureSocket, KEEP_ALIVE_MS);

        const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
            if (nextAppState === 'background' || nextAppState === 'inactive') {
                // Don't hold a connection while backgrounded; the keep-alive reconnects on return
                detach();
            } else if (nextAppState === 'active') {
                ensureSocket();
                // Messages sent while the app was in the background came only as pushes: bring the chats list
                // (last message, unread count, order) up to date at once instead of on the next visit
                if (userIdRef.current) dispatch(getNewMatches() as any);
            }
        });

        return () => {
            clearInterval(keepAlive);
            subscription.remove();
            detach();
        };
    }, []);

    const handleDismiss = () => {
        setNotification(null);
    };

    return (
        <GlobalNotificationBanner
            notification={notification}
            onDismiss={handleDismiss}
        />
    );
};

export default memo(GlobalNotificationManager);
