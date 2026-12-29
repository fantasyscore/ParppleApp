import AsyncStorage from '@react-native-async-storage/async-storage';
import RNFS from 'react-native-fs';

/**
 * A copy of every voice message I sent, so I can listen to what I sent. The server only ever gives the receiver a link
 * (once), never the sender, so the recording is kept on this phone, keyed by the message id (like sentPhotoCache for
 * view-once photos). Copies go when the message is deleted, or after MAX_AGE_MS (the server's own expiry).
 */
const STORAGE_KEY = '@parpple_sent_voice_messages';
const DIRECTORY = `${RNFS.DocumentDirectoryPath}/voice-sent`;
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

type Entry = { uri: string; savedAt: number };
const entries: Record<string, Entry> = {};

const toPath = (uri: string) => uri.replace(/^file:\/\//, '');
const toUri = (path: string) => (path.startsWith('file://') ? path : `file://${path}`);

const persist = () => {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(entries)).catch(() => undefined);
};

const deleteFile = (uri: string) => {
    if (uri) {
        RNFS.unlink(toPath(uri)).catch(() => undefined);
    }
};

// Loaded once at start-up; chats opened later read it synchronously
(async () => {
    try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        const stored: Record<string, Entry> = raw ? JSON.parse(raw) : {};
        const now = Date.now();
        Object.entries(stored).forEach(([id, entry]) => {
            if (!entry?.uri || now - entry.savedAt > MAX_AGE_MS) {
                deleteFile(entry?.uri ?? '');
            } else if (!entries[id]) {
                entries[id] = entry;
            }
        });
        persist();
    } catch {
        // nothing stored yet
    }
})();

/** My own recording of a voice message I sent, if this phone still has it */
export const getSentVoiceUri = (messageId: string | number | undefined): string | undefined =>
    messageId === undefined ? undefined : entries[String(messageId)]?.uri;

/** Keeps the recording of a voice message the server just confirmed (moved out of the cache, which the system may clear) */
export const rememberSentVoice = (messageId: string, recordingUri: string | undefined) => {
    if (!messageId || !recordingUri) {
        return;
    }
    // Playable at once from the recording itself; the kept copy takes over once it is written
    entries[messageId] = { uri: recordingUri, savedAt: Date.now() };
    persist();
    const destination = `${DIRECTORY}/${messageId.replace(/[^a-zA-Z0-9_-]/g, '')}.m4a`;
    RNFS.mkdir(DIRECTORY)
        .then(() => RNFS.copyFile(toPath(recordingUri), destination))
        .then(() => {
            deleteFile(recordingUri);
            if (!entries[messageId]) {
                // Deleted meanwhile
                deleteFile(destination);
                return;
            }
            entries[messageId] = { uri: toUri(destination), savedAt: entries[messageId].savedAt };
            persist();
        })
        .catch((error) => console.warn('[Voice] Could not keep a copy of the sent voice message:', error?.message ?? error));
};

/** The voice message was deleted: its copy isn't needed any more */
export const forgetSentVoice = (messageId: string | number | undefined) => {
    const key = String(messageId ?? '');
    const entry = entries[key];
    if (!entry) {
        return;
    }
    delete entries[key];
    deleteFile(entry.uri);
    persist();
};
