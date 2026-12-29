import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { toastAlert } from '../../../actions/UploadImageActions';
import RNFS from 'react-native-fs';
import {
    deleteVoiceFile,
    downloadVoiceFile,
    isVoiceActive,
    isVoiceBusy,
    isVoiceRecording,
    pauseVoicePlayback,
    playVoiceFile,
    setVoiceLoading,
    stopVoicePlayback,
    toFilePath,
    toggleVoicePause,
} from './voiceAudio';
import { forgetSentVoice, getSentVoiceUri } from './sentVoiceCache';
import { dismissedPhotoIds, DISSOLVE_DURATION_MS } from '../viewOnce/useViewOncePhotos';

/** How long a tap waits for the server's link before giving up */
const OPEN_TIMEOUT_MS = 20000;

interface Options {
    socket: any;
    setMessages: React.Dispatch<React.SetStateAction<any[]>>;
    /** Called when a voice message is about to leave the chat (the chat list's last message follows) */
    onVoiceGone?: (messageId: string) => void;
}

/**
 * Voice messages of the open chat, on the receiving side: tap -> `open_media` -> `media_url` (a link for 60 s) ->
 * download -> play once (a tap while it plays pauses / goes on). Once it has been listened to it leaves the chat with
 * the same animation as a viewed photo. On the sender's side it goes when the other person has listened
 * (`media_opened`, handled with the photos by useViewOncePhotos, which treats voice messages as view-once media).
 */
export function useVoiceMessages({ socket, setMessages, onVoiceGone }: Options) {
    const onVoiceGoneRef = useRef(onVoiceGone);
    onVoiceGoneRef.current = onVoiceGone;
    // The voice message whose link was asked for and hasn't arrived yet
    const openingIdRef = useRef<string | null>(null);
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearOpenTimeout = () => {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
    };

    /** Only voice messages are changed (a photo with the same event is useViewOncePhotos' job) */
    const setVoiceStatus = useCallback(
        (messageId: string, mediaStatus: 'opened' | 'expired') => {
            setMessages((previous) => {
                let changed = false;
                const next = previous.map((message) => {
                    if (String(message._id) !== messageId || message.messageType !== 'audio' || message.mediaStatus === mediaStatus) {
                        return message;
                    }
                    changed = true;
                    return { ...message, mediaStatus };
                });
                return changed ? next : previous;
            });
        },
        [setMessages]
    );

    /** Listened to (or no longer there): it dissolves and leaves the chat for good, like a viewed photo */
    const removeVoice = useCallback(
        (messageId: string) => {
            dismissedPhotoIds.add(messageId);
            forgetSentVoice(messageId);
            onVoiceGoneRef.current?.(messageId);
            setMessages((previous) =>
                previous.map((message) => (String(message._id) === messageId ? { ...message, dissolving: true } : message))
            );
            setTimeout(
                () => setMessages((previous) => previous.filter((message) => String(message._id) !== messageId)),
                DISSOLVE_DURATION_MS + 50
            );
        },
        [setMessages]
    );

    const playVoice = useCallback(
        (messageId: string) => {
            // The one that is playing / paused: pause or go on
            if (isVoiceActive(messageId)) {
                toggleVoicePause(messageId);
                return;
            }
            if (!socket || !messageId || openingIdRef.current) {
                return;
            }
            // It can be played only once: not while the microphone is recording (it would be heard in the recording)
            if (isVoiceRecording()) {
                toastAlert.showToastError('Finish your recording first.');
                return;
            }
            // One at a time: another voice message that is playing stops
            if (isVoiceBusy()) {
                stopVoicePlayback();
            }
            openingIdRef.current = messageId;
            setVoiceLoading(messageId);
            socket.emit('open_media', { messageId });
            clearOpenTimeout();
            timeoutRef.current = setTimeout(() => {
                timeoutRef.current = null;
                if (openingIdRef.current !== messageId) {
                    return;
                }
                openingIdRef.current = null;
                stopVoicePlayback();
                toastAlert.showToastError("Couldn't play the voice message. Please try again.");
            }, OPEN_TIMEOUT_MS);
        },
        [socket]
    );

    /**
     * One of my own voice messages, from the recording kept on this phone (sentVoiceCache): as often as I like.
     * A tap while it plays pauses it, another goes on.
     */
    const playOwnVoice = useCallback(async (messageId: string, uri: string) => {
        if (isVoiceActive(messageId)) {
            toggleVoicePause(messageId);
            return;
        }
        if (isVoiceRecording()) {
            toastAlert.showToastError('Finish your recording first.');
            return;
        }
        // A received voice message is being fetched: it is played first
        if (openingIdRef.current) {
            return;
        }
        try {
            // Where the recording is right now: just after sending it is moved from the cache to a kept copy, so the
            // place the bubble saw when it was drawn can already be gone (it said "no longer on this phone" for a moment)
            let path: string | null = null;
            for (const candidate of [getSentVoiceUri(messageId), uri]) {
                if (candidate && (await RNFS.exists(toFilePath(candidate)))) {
                    path = toFilePath(candidate);
                    break;
                }
            }
            if (!path) {
                // The copy may be written this very moment: one more look a little later
                await new Promise((resolve) => setTimeout(resolve, 300));
                const latest = getSentVoiceUri(messageId);
                if (latest && (await RNFS.exists(toFilePath(latest)))) {
                    path = toFilePath(latest);
                }
            }
            if (!path) {
                toastAlert.showToastError('This voice message is no longer on this phone.');
                return;
            }
            await playVoiceFile(messageId, path, true);
        } catch (error: any) {
            console.warn('[Voice] Playing my voice message failed:', error?.message ?? error);
            toastAlert.showToastError("Couldn't play the voice message.");
        }
    }, []);

    useEffect(() => {
        if (!socket) {
            return;
        }

        const handleMediaUrl = async ({ messageId, url }: { messageId: string; url: string }) => {
            const id = String(messageId ?? '');
            // Not a voice message this screen asked for (a photo, or a tap that was given up)
            if (!id || id !== openingIdRef.current) {
                return;
            }
            clearOpenTimeout();
            // From here the server counts it as listened to: it can't be played again
            setVoiceStatus(id, 'opened');
            try {
                const path = await downloadVoiceFile(id, url);
                // Left the chat (or the app) while it was downloading: nothing plays
                if (openingIdRef.current !== id) {
                    deleteVoiceFile(path);
                    return;
                }
                openingIdRef.current = null;
                // When it ends (or is stopped: leaving the chat, another one played) it has been listened to
                await playVoiceFile(id, path, false, () => removeVoice(id));
            } catch (error: any) {
                console.warn('[Voice] Playing failed:', error?.message ?? error);
                if (openingIdRef.current === id) {
                    openingIdRef.current = null;
                }
                stopVoicePlayback();
                toastAlert.showToastError("Couldn't play the voice message.");
            }
        };

        const handleError = (payload: any) => {
            const id = openingIdRef.current;
            if (payload?.event !== 'open_media' || !id) {
                return;
            }
            if (payload?.messageId && String(payload.messageId) !== id) {
                return;
            }
            clearOpenTimeout();
            openingIdRef.current = null;
            stopVoicePlayback();
            const reason = String(payload?.message ?? '');
            // Nothing left to play: it leaves the chat
            if (/already been played|expired|no longer available|not found/i.test(reason)) {
                removeVoice(id);
            }
            toastAlert.showToastError(reason || "Couldn't play the voice message.");
        };

        socket.on('media_url', handleMediaUrl);
        socket.on('error', handleError);
        return () => {
            socket.off('media_url', handleMediaUrl);
            socket.off('error', handleError);
        };
    }, [socket, setVoiceStatus, removeVoice]);

    // The app going to the background pauses it (a tap goes on later); leaving the chat stops it. Only "background":
    // iOS is briefly "inactive" for things like pulling down the notification centre.
    useEffect(() => {
        const subscription = AppState.addEventListener('change', (state) => {
            if (state !== 'background') {
                return;
            }
            if (openingIdRef.current) {
                clearOpenTimeout();
                openingIdRef.current = null;
                stopVoicePlayback();
            } else if (isVoiceBusy()) {
                pauseVoicePlayback();
            }
        });
        return () => {
            subscription.remove();
            clearOpenTimeout();
            openingIdRef.current = null;
            stopVoicePlayback();
        };
    }, []);

    return { playVoice, playOwnVoice };
}
