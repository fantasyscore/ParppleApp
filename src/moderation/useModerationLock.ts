import { useEffect, useState } from "react";
import { getModerationLock, subscribeModerationLock } from "./moderationState";
import { ModerationLock } from "./moderationTypes";

/** The current moderation lock, re-rendering when it changes. */
export function useModerationLock(): ModerationLock {
  const [lock, setLock] = useState<ModerationLock>(getModerationLock());
  useEffect(() => {
    setLock(getModerationLock());
    return subscribeModerationLock(setLock);
  }, []);
  return lock;
}
