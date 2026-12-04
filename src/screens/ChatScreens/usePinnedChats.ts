import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const keyFor = (userId: string) => `PINNED_CHATS_${userId}`;

/**
 * Chats the user pinned to the top of the Chats list. There is no server API for this, so the match ids are kept on
 * the phone, per signed-in user (another account on the same phone has its own list). Newest pin first.
 */
export function usePinnedChats(userId?: string) {
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);

  useEffect(() => {
    setPinnedIds([]);
    if (!userId) return;
    let cancelled = false;
    AsyncStorage.getItem(keyFor(userId))
      .then((raw) => {
        if (cancelled || !raw) return;
        const ids = JSON.parse(raw);
        if (Array.isArray(ids)) setPinnedIds(ids.map(String));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const save = useCallback(
    (ids: string[]) => {
      if (userId) AsyncStorage.setItem(keyFor(userId), JSON.stringify(ids)).catch(() => {});
    },
    [userId]
  );

  /** Pins a chat (to the very top), or unpins it when it is already pinned */
  const togglePin = useCallback(
    (matchId: string) => {
      const id = String(matchId);
      setPinnedIds((current) => {
        const next = current.includes(id) ? current.filter((value) => value !== id) : [id, ...current];
        save(next);
        return next;
      });
    },
    [save]
  );

  /** Drops a chat from the pins (it was unmatched) */
  const removePin = useCallback(
    (matchId: string) => {
      const id = String(matchId);
      setPinnedIds((current) => {
        if (!current.includes(id)) return current;
        const next = current.filter((value) => value !== id);
        save(next);
        return next;
      });
    },
    [save]
  );

  return { pinnedIds, togglePin, removePin };
}
