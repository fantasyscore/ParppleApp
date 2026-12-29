import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { toastAlert } from '../../../actions/UploadImageActions';
import {
    deleteVoiceFile,
    ensureMicPermission,
    getVoiceRecorder,
    hasMicPermission,
    HOLD_TO_RECORD_HINT,
    MAX_VOICE_SECONDS,
    MIN_VOICE_SECONDS,
    newRecordingPath,
    setVoiceRecordingActive,
    stopVoicePlayback,
    VOICE_RECORDING_SETTINGS,
} from './voiceAudio';

export type RecorderPhase = 'idle' | 'starting' | 'recording';

/** Stops the native recorder; resolves with the file's uri, or null when nothing usable was recorded */
const stopNativeRecorder = async (): Promise<string | null> => {
    const recorder = getVoiceRecorder();
    if (!recorder) {
        return null;
    }
    recorder.removeRecordBackListener();
    try {
        return await recorder.stopRecorder();
    } catch {
        // Android refuses to stop a recording that has no sound in it yet (stopped right after starting)
        return null;
    }
};

/**
 * Recording a voice message in the message box (hold the microphone, see useHoldToRecord): `start`, then `finish`
 * (hands the file to `onRecorded`) or `cancel` (throws it away). It stops and sends by itself at MAX_VOICE_SECONDS.
 * Leaving the chat or the app going to the background throws the recording away.
 * The first time, holding the microphone only asks for permission (the dialog takes the touch away, as in WhatsApp):
 * once allowed, the next hold records.
 */
/**
 * Why recording didn't start, for the user. Almost always the microphone is taken: during a phone / WhatsApp call iOS
 * refuses to activate the recording (OSStatus 561017449, "insufficient priority", or record() failing three times in
 * nitro-sound), and Android's MediaRecorder fails to start. WhatsApp doesn't record during a call either.
 */
const startErrorText = (reason: string) => {
    if (/permission/i.test(reason)) {
        return 'Please allow microphone access in Settings.';
    }
    if (/561017449|insufficient priority|activate audio session|audio session setup failed|failed to start recording|hijacked|other audio|start failed|in use/i.test(reason)) {
        return "Can't record while you're on a call or another app is using the microphone.";
    }
    return "Couldn't start recording. If you're on a call, try again after it ends.";
};

/** The phase right now (a plain read: TypeScript would otherwise keep the value it narrowed before an await) */
const phaseOf = (ref: React.MutableRefObject<RecorderPhase>): RecorderPhase => ref.current;

export function useVoiceRecorder(onRecorded: (fileUri: string, durationSeconds: number) => void) {
    const [phase, setPhaseState] = useState<RecorderPhase>('idle');
    // Whole seconds recorded, for the timer (changes once a second, so the box re-renders once a second)
    const [seconds, setSeconds] = useState(0);
    const phaseRef = useRef<RecorderPhase>('idle');
    const secondsRef = useRef(0);
    const startedAtRef = useRef(0);
    const pathRef = useRef<string | null>(null);
    const onRecordedRef = useRef(onRecorded);
    onRecordedRef.current = onRecorded;
    const finishRef = useRef<() => void>(() => undefined);

    const setPhase = useCallback((next: RecorderPhase) => {
        phaseRef.current = next;
        setVoiceRecordingActive(next !== 'idle');
        setPhaseState(next);
    }, []);

    const start = useCallback(async () => {
        if (phaseRef.current !== 'idle') {
            return;
        }
        setPhase('starting');
        secondsRef.current = 0;
        setSeconds(0);
        if (!(await hasMicPermission())) {
            setPhase('idle');
            if (await ensureMicPermission()) {
                toastAlert.showToastError('Now hold the microphone to record.');
            }
            return;
        }
        // Cancelled while the permission was asked (or the chat was left). Not checked against AppState: on Android the
        // permission's answer arrives before the app is back to "active".
        if (phaseOf(phaseRef) !== 'starting') {
            return;
        }
        const recorder = getVoiceRecorder();
        if (!recorder) {
            setPhase('idle');
            toastAlert.showToastError('Voice messages need the latest version of the app.');
            return;
        }
        // A voice message that is playing stops: the microphone would pick it up
        stopVoicePlayback();
        const path = newRecordingPath();
        pathRef.current = path;
        recorder.removeRecordBackListener();
        recorder.addRecordBackListener(({ currentPosition }: { currentPosition: number }) => {
            if (phaseRef.current !== 'recording') {
                return;
            }
            const whole = Math.floor((currentPosition || 0) / 1000);
            if (whole !== secondsRef.current) {
                secondsRef.current = whole;
                setSeconds(whole);
            }
            if (whole >= MAX_VOICE_SECONDS) {
                finishRef.current();
            }
        });
        try {
            await recorder.startRecorder(path, VOICE_RECORDING_SETTINGS, false);
        } catch (error: any) {
            recorder.removeRecordBackListener();
            deleteVoiceFile(path);
            pathRef.current = null;
            const reason = String(error?.message ?? error ?? '');
            console.warn('[Voice] Recording could not start:', reason);
            if (phaseOf(phaseRef) === 'starting') {
                setPhase('idle');
                toastAlert.showToastError(startErrorText(reason));
            }
            return;
        }
        // Cancelled while the recorder was starting: stop it again and throw the file away
        if (phaseOf(phaseRef) !== 'starting') {
            await stopNativeRecorder();
            deleteVoiceFile(path);
            if (pathRef.current === path) {
                pathRef.current = null;
            }
            return;
        }
        startedAtRef.current = Date.now();
        setPhase('recording');
    }, [setPhase]);

    const cancel = useCallback(async () => {
        const was = phaseRef.current;
        if (was === 'idle') {
            return;
        }
        setPhase('idle');
        // Still starting: start() sees the change and cleans up itself
        if (was !== 'recording') {
            return;
        }
        const path = pathRef.current;
        pathRef.current = null;
        await stopNativeRecorder();
        deleteVoiceFile(path);
    }, [setPhase]);

    const finish = useCallback(async () => {
        if (phaseRef.current !== 'recording') {
            return;
        }
        const duration = Math.min((Date.now() - startedAtRef.current) / 1000, MAX_VOICE_SECONDS);
        setPhase('idle');
        const path = pathRef.current;
        pathRef.current = null;
        const uri = await stopNativeRecorder();
        if (!uri || duration < MIN_VOICE_SECONDS) {
            deleteVoiceFile(uri ?? path);
            toastAlert.showToastError(HOLD_TO_RECORD_HINT);
            return;
        }
        onRecordedRef.current(uri, Math.round(duration * 10) / 10);
    }, [setPhase]);
    finishRef.current = finish;

    // The app going to the background stops the microphone anyway: the recording is thrown away. Same on leaving the chat.
    // Only a recording that is running: Android's permission dialog also sends the app to "background" for a moment,
    // and the first tap on the microphone (which shows that dialog) must still start recording.
    useEffect(() => {
        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'background' && phaseRef.current === 'recording') {
                cancel();
            }
        });
        return () => {
            subscription.remove();
            cancel();
        };
    }, [cancel]);

    /** The phase right now (the `phase` state can be one render behind, e.g. inside a touch handler) */
    const getPhase = useCallback(() => phaseRef.current, []);

    return { phase, seconds, start, cancel, finish, getPhase };
}
