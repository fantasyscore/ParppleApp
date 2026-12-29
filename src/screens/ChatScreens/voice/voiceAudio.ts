import { useSyncExternalStore } from 'react';
import { Alert, Platform } from 'react-native';
import RNFS from 'react-native-fs';
import { check, openSettings, PERMISSIONS, request, RESULTS } from 'react-native-permissions';
import { AudioSourceAndroidType, createSound } from 'react-native-nitro-sound';

/**
 * Voice messages in chat (see the backend's CHAT_AUDIO_INTEGRATION): recorded here as AAC in an .m4a file, uploaded and
 * sent like a view-once photo (`messageType: "audio"`). Like a photo they can be listened to once: the receiver asks for
 * a link (`open_media`), gets one that works for 60 seconds, downloads the file and plays it from the phone.
 */

/** What the server puts in `message` for a voice message (chat list, notifications and reply quotes show it) */
export const VOICE_LABEL = '🎤 Voice message';
/**
 * Longest voice message: 1 minute. At 1:00 the recording stops and is sent by itself, whether the microphone is still
 * held or locked (the server would accept up to 300 s and 5 MB).
 */
export const MAX_VOICE_SECONDS = 60;
/** Shorter recordings are not sent (the server refuses less than 1 s) */
export const MIN_VOICE_SECONDS = 1;
/** Shown after a quick tap on the microphone, or a recording that was too short */
export const HOLD_TO_RECORD_HINT = 'Hold to record, release to send.';

/**
 * Mono AAC at 44.1 kHz / 96 kbps: clear speech, about 0.7 MB a minute. Recorded through the phone's voice processing
 * (Android VOICE_COMMUNICATION, iOS "voiceChat"): automatic gain and noise suppression, as calling apps use. The plain
 * microphone source recorded speech too quietly on many phones (played back, it was hard to hear).
 */
export const VOICE_RECORDING_SETTINGS = {
    AudioQuality: 'low' as const,
    AudioChannels: 1,
    AudioSamplingRate: 44100,
    AudioEncodingBitRate: 96000,
    AudioSourceAndroid: AudioSourceAndroidType.VOICE_COMMUNICATION,
    AVModeIOS: 'voiceChat' as const,
};

export const isVoiceMessage = (message: any) => message?.messageType === 'audio';

/** 12.5 -> "0:12", 75 -> "1:15" */
export const formatVoiceDuration = (seconds?: number | null) => {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/** "file:///data/.../x.m4a" -> "/data/.../x.m4a" (react-native-fs wants plain paths) */
export const toFilePath = (uri: string) => uri.replace(/^file:\/\//, '');

/** Deletes a recording or a downloaded voice message; a file that is already gone is fine */
export const deleteVoiceFile = (uri?: string | null) => {
    if (!uri) {
        return;
    }
    RNFS.unlink(toFilePath(uri)).catch(() => undefined);
};

const openSettingsAlert = (title: string, message: string) =>
    Alert.alert(title, message, [
        { text: 'Open Settings', onPress: () => openSettings().catch(() => null) },
        { text: 'Cancel', style: 'cancel' },
    ]);

const micPermission = () => (Platform.OS === 'ios' ? PERMISSIONS.IOS.MICROPHONE : PERMISSIONS.ANDROID.RECORD_AUDIO);

/** The microphone is already allowed (checked only: nothing is asked) */
export async function hasMicPermission(): Promise<boolean> {
    try {
        return (await check(micPermission())) === RESULTS.GRANTED;
    } catch {
        return false;
    }
}

/** Checks / asks for the microphone. Refused for good: offers the app's settings. */
export async function ensureMicPermission(): Promise<boolean> {
    try {
        const permission = micPermission();
        const current = await check(permission);
        if (current === RESULTS.GRANTED) {
            return true;
        }
        if (current === RESULTS.BLOCKED) {
            openSettingsAlert('Microphone access needed', 'Please allow microphone access in Settings to send voice messages.');
            return false;
        }
        const requested = await request(permission);
        if (requested === RESULTS.GRANTED) {
            return true;
        }
        if (requested === RESULTS.BLOCKED) {
            openSettingsAlert('Microphone access needed', 'Please allow microphone access in Settings to send voice messages.');
        }
        return false;
    } catch (error: any) {
        console.warn('[Voice] Microphone permission check failed:', error?.message ?? error);
        return false;
    }
}

type SoundType = ReturnType<typeof createSound>;

// One native instance records and another one plays: they never get in each other's way
let recorder: SoundType | null = null;
let player: SoundType | null = null;

/** The recorder, or null when the native module isn't in this build (an app built before voice messages) */
export const getVoiceRecorder = (): SoundType | null => {
    if (!recorder) {
        try {
            recorder = createSound();
            // The timer on screen moves once a second; four updates a second keep it on time without extra work
            recorder.setSubscriptionDuration(0.25);
        } catch (error: any) {
            console.warn('[Voice] Recorder unavailable:', error?.message ?? error);
            recorder = null;
        }
    }
    return recorder;
};

const getVoicePlayer = (): SoundType | null => {
    if (!player) {
        try {
            player = createSound();
            player.setSubscriptionDuration(0.2);
        } catch (error: any) {
            console.warn('[Voice] Player unavailable:', error?.message ?? error);
            player = null;
        }
    }
    return player;
};

// A recording is being made (or started): nothing plays meanwhile, the microphone would pick it up
let recordingActive = false;
export const setVoiceRecordingActive = (active: boolean) => {
    recordingActive = active;
};
export const isVoiceRecording = () => recordingActive;

// ---- Playback state, outside React: only the bubble that is playing re-renders as it moves (not the whole chat) ----

export type VoicePlayback = {
    messageId: string | null;
    phase: 'idle' | 'loading' | 'playing' | 'paused';
    positionMs: number;
    durationMs: number;
};

const IDLE: VoicePlayback = { messageId: null, phase: 'idle', positionMs: 0, durationMs: 0 };
let playback: VoicePlayback = IDLE;
const listeners = new Set<() => void>();
const setPlayback = (next: VoicePlayback) => {
    playback = next;
    listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

/** Playback of one voice message: loading / playing with its position, or idle (also when another one plays) */
export const useVoicePlayback = (messageId: string): VoicePlayback =>
    useSyncExternalStore(subscribe, () => (playback.messageId === messageId ? playback : IDLE));

/** Something is loading or playing right now */
export const isVoiceBusy = () => playback.phase !== 'idle';
/** This voice message is loading or playing right now */
export const isVoiceActive = (messageId: string) => playback.messageId === messageId && playback.phase !== 'idle';

/** The bubble shows a spinner while the link is asked for and the file downloads */
export const setVoiceLoading = (messageId: string) => setPlayback({ messageId, phase: 'loading', positionMs: 0, durationMs: 0 });

// Each play gets a number: callbacks of a play that was stopped (or replaced) are ignored
let playToken = 0;
let playingFile: string | null = null;
// A received voice message's download is deleted once played; my own kept recording is not
let deletePlayingFile = false;
// Told once when the voice message that was playing (or paused) ends or is stopped
let onPlaybackDone: (() => void) | null = null;

const endPlayback = () => {
    playToken += 1;
    const sound = player;
    if (sound) {
        sound.removePlayBackListener();
        sound.removePlaybackEndListener();
        sound.stopPlayer().catch(() => undefined);
    }
    // A received one was listened to once: its download goes as soon as it has been played
    if (deletePlayingFile) {
        deleteVoiceFile(playingFile);
    }
    playingFile = null;
    deletePlayingFile = false;
    setPlayback(IDLE);
    const done = onPlaybackDone;
    onPlaybackDone = null;
    done?.();
};

/** Stops whatever is loading or playing (leaving the chat, the app going to the background, recording, another play) */
export const stopVoicePlayback = () => {
    if (playback.phase === 'idle' && !playingFile) {
        return;
    }
    endPlayback();
};

/**
 * Plays a voice message from a file on the phone. A downloaded one (`keepFile` false) is deleted when it ends or is
 * stopped; my own kept recording (`keepFile` true) stays, so it can be played again.
 */
export async function playVoiceFile(messageId: string, path: string, keepFile = false, onDone?: () => void): Promise<void> {
    const sound = getVoicePlayer();
    if (!sound) {
        if (!keepFile) {
            deleteVoiceFile(path);
        }
        throw new Error('Voice player unavailable');
    }
    // Whatever played before stops first (its file handled as that one asked)
    if (playback.phase !== 'idle' || playingFile) {
        endPlayback();
    }
    playToken += 1;
    const token = playToken;
    playingFile = path;
    deletePlayingFile = !keepFile;
    onPlaybackDone = onDone ?? null;
    sound.removePlayBackListener();
    sound.removePlaybackEndListener();
    sound.addPlayBackListener(({ currentPosition, duration }: { currentPosition: number; duration: number }) => {
        if (token !== playToken || playback.phase === 'paused') {
            return;
        }
        setPlayback({ messageId, phase: 'playing', positionMs: currentPosition, durationMs: duration });
    });
    sound.addPlaybackEndListener(() => {
        if (token === playToken) {
            endPlayback();
        }
    });
    setPlayback({ messageId, phase: 'playing', positionMs: 0, durationMs: 0 });
    try {
        await sound.startPlayer(path);
    } catch (error) {
        if (token === playToken) {
            endPlayback();
        }
        throw error;
    }
}

/** Pauses the voice message that is playing (the file stays, it goes on from there) */
export const pauseVoicePlayback = () => {
    if (playback.phase !== 'playing' || !player) {
        return;
    }
    setPlayback({ ...playback, phase: 'paused' });
    player.pausePlayer().catch(() => undefined);
};

/** Goes on with a paused voice message */
export const resumeVoicePlayback = () => {
    if (playback.phase !== 'paused' || !player) {
        return;
    }
    setPlayback({ ...playback, phase: 'playing' });
    player.resumePlayer().catch(() => endPlayback());
};

/** Tap on the voice message that is playing / paused: pause or go on */
export const toggleVoicePause = (messageId: string) => {
    if (playback.messageId !== messageId) {
        return;
    }
    if (playback.phase === 'playing') {
        pauseVoicePlayback();
    } else if (playback.phase === 'paused') {
        resumeVoicePlayback();
    }
};

const DOWNLOAD_DIRECTORY = `${RNFS.CachesDirectoryPath}/voice-play`;
let leftoversCleared = false;

/** Downloads a voice message's 60-second link into the cache, right away */
export async function downloadVoiceFile(messageId: string, url: string): Promise<string> {
    if (!leftoversCleared) {
        leftoversCleared = true;
        // Files left by a play that never finished (the app was closed meanwhile)
        await RNFS.unlink(DOWNLOAD_DIRECTORY).catch(() => undefined);
    }
    await RNFS.mkdir(DOWNLOAD_DIRECTORY);
    const path = `${DOWNLOAD_DIRECTORY}/${String(messageId).replace(/[^a-zA-Z0-9_-]/g, '')}-${Date.now()}.m4a`;
    const result = await RNFS.downloadFile({ fromUrl: url, toFile: path }).promise;
    if (result.statusCode < 200 || result.statusCode >= 300) {
        deleteVoiceFile(path);
        throw new Error(`Download failed (${result.statusCode})`);
    }
    return path;
}

/** Where a new recording is written (the cache: it is deleted once sent or cancelled) */
export const newRecordingPath = () => `${RNFS.CachesDirectoryPath}/voice-rec-${Date.now()}.m4a`;
