import { createSlice, PayloadAction } from "@reduxjs/toolkit";

type SeenMap = Record<string, true>;

interface InAppNotificationState {
  /** matchId of the currently open chat (TakingScreen). Used for suppression. */
  activeChatMatchId: string | null;
  /** keys that have already been processed (dedupe across navigation/rerenders) */
  processed: SeenMap;
  /** insertion order to allow pruning */
  processedOrder: string[];
}

const MAX_PROCESSED = 1000;

/** Records one key (skipped when empty or already there) */
const addProcessed = (state: InAppNotificationState, key: string) => {
  if (!key || state.processed[key]) return;
  state.processed[key] = true;
  state.processedOrder.push(key);
};

/** Keeps only the newest MAX_PROCESSED keys */
const pruneProcessed = (state: InAppNotificationState) => {
  if (state.processedOrder.length <= MAX_PROCESSED) return;
  const overflow = state.processedOrder.length - MAX_PROCESSED;
  const toRemove = state.processedOrder.splice(0, overflow);
  for (const k of toRemove) {
    delete state.processed[k];
  }
};

const initialState: InAppNotificationState = {
  activeChatMatchId: null,
  processed: {},
  processedOrder: [],
};

export const inAppNotificationSlice = createSlice({
  name: "inAppNotification",
  initialState,
  reducers: {
    setActiveChatMatchId: (state, action: PayloadAction<string | null>) => {
      state.activeChatMatchId = action.payload;
    },
    clearActiveChat: (state) => {
      state.activeChatMatchId = null;
    },
    markProcessed: (state, action: PayloadAction<string>) => {
      addProcessed(state, action.payload);
      pruneProcessed(state);
    },
    /** Several keys in one update (the notification manager collects them for a moment) */
    markProcessedMany: (state, action: PayloadAction<string[]>) => {
      (action.payload || []).forEach((key) => addProcessed(state, key));
      pruneProcessed(state);
    },
  },
});

export const { setActiveChatMatchId, clearActiveChat, markProcessed, markProcessedMany } =
  inAppNotificationSlice.actions;

export default inAppNotificationSlice.reducer;


