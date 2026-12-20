import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { checkMultiple, PERMISSIONS, RESULTS } from "react-native-permissions";
import Geolocation from "react-native-geolocation-service";
import { config } from "../config/config";
import { createSocket } from "../common/Socket";
import { useLatest } from "./useLatest";
import { trackAppsFlyerFirstMatch } from "../services/appsFlyerService";
import NavigationService from "../navigation/NavigationService";
import { NAVIGATION_ACCOUNT_BLOCKED_SCREEN, NAVIGATION_ACCOUNT_SUSPENDED_SCREEN, NAVIGATION_PHOTO_WARNING_SCREEN } from "../navigation/routes";

type Coordinates = { lat: string; long: string };

/** Longest the socket waits for a location fix before connecting without one */
const LOCATION_WAIT_MS = 5000;

/**
 * Silent location for the socket only: no prompts, no gating — the app already
 * requested permission during onboarding (LocationScreen). Location is optional: `settled` turns true as soon as
 * there is a fix, it failed, permission is missing, or LOCATION_WAIT_MS passed, whichever comes first.
 */
function useSilentLocation(): { location: Coordinates; settled: boolean } {
  const [location, setLocation] = useState<Coordinates>({ lat: "", long: "" });
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    let active = true;
    const settle = () => active && setSettled(true);
    const fallbackTimer = setTimeout(settle, LOCATION_WAIT_MS);
    (async () => {
      try {
        const permissions =
          Platform.OS === "ios"
            ? [PERMISSIONS.IOS.LOCATION_WHEN_IN_USE]
            : [PERMISSIONS.ANDROID.ACCESS_COARSE_LOCATION]; // approximate only (Play location policy)
        const statuses = await checkMultiple(permissions);
        if (!Object.values(statuses).some((status) => status === RESULTS.GRANTED)) return settle();

        Geolocation.getCurrentPosition(
          (position) => {
            if (!active) return;
            setLocation({
              lat: String(position?.coords?.latitude ?? ""),
              long: String(position?.coords?.longitude ?? ""),
            });
            settle();
          },
          (error) => {
            console.warn("Location fetch failed:", error);
            settle();
          },
          // Approximate fixes refresh only every few minutes: a cached one up to 15 minutes old is fine here
          { enableHighAccuracy: false, timeout: LOCATION_WAIT_MS, maximumAge: 15 * 60 * 1000, forceRequestLocation: true }
        );
      } catch (error) {
        console.warn("Location permission check failed:", error);
        settle();
      }
    })();
    return () => {
      active = false;
      clearTimeout(fallbackTimer);
    };
  }, []);

  return { location, settled };
}

// How many screens with their own match popup (Home, Likes, Views) are in front right now
let focusedMatchScreens = 0;
// The user can't leave these screens, so a match popup there would only get in the way
const NO_POPUP_ROUTES = [NAVIGATION_ACCOUNT_BLOCKED_SCREEN, NAVIGATION_ACCOUNT_SUSPENDED_SCREEN, NAVIGATION_PHOTO_WARNING_SCREEN];

/**
 * Live "it's a match" notifications over the socket. A screen shows the popup while it is in front.
 * `showWhenAway` (Home): also show it while the user is somewhere without its own popup (settings, edit profile,
 * a chat, the Chats tab...), so a match is never missed; only one popup appears, from whichever screen owns it.
 */
export function useMatchSocket(userId: string | undefined, isFocused: boolean, showWhenAway = false) {
  const { location, settled } = useSilentLocation();
  const isFocusedRef = useLatest(isFocused);
  const showWhenAwayRef = useLatest(showWhenAway);

  useEffect(() => {
    if (!isFocused) return;
    focusedMatchScreens += 1;
    return () => {
      focusedMatchScreens -= 1;
    };
  }, [isFocused]);
  const [matchVisible, setMatchVisible] = useState(false);
  const [matchData, setMatchData] = useState<any[]>([]);

  // The socket connects once: after the location settled (with or without coordinates). The coordinates are frozen
  // at that moment, so a fix arriving later doesn't change the URL and tear down / reopen the connection.
  const socketCoordsRef = useRef<Coordinates | null>(null);
  if (settled && !socketCoordsRef.current) socketCoordsRef.current = location;
  const socketCoords = socketCoordsRef.current;
  const socketUrl =
    userId && socketCoords
      ? `${config.BASE_URL}?userId=${encodeURIComponent(String(userId))}&lat=${encodeURIComponent(
          socketCoords.lat
        )}&long=${encodeURIComponent(socketCoords.long)}`
      : null;

  useEffect(() => {
    if (!socketUrl) return;
    const socket = createSocket(socketUrl);

    const handleNewMatch = (response: any) => {
      if (!response) return;
      // Counts even when the match popup isn't shown (another tab is open)
      trackAppsFlyerFirstMatch(userId);
      const ownsPopup = isFocusedRef.current || (showWhenAwayRef.current && focusedMatchScreens === 0);
      if (!ownsPopup) return;
      if (NO_POPUP_ROUTES.includes(NavigationService.getCurrentRouteName() ?? "")) return;
      setMatchData(response?.matchData ?? []);
      setMatchVisible(true);
    };
    const handleConnect = () => {
      console.log("✅ Socket connected:", socket.id);
    };
    socket.on("connect", handleConnect);
    socket.on("newMatch", handleNewMatch);

    return () => {
      socket.off?.("connect", handleConnect);
      socket.off?.("newMatch", handleNewMatch);
      socket.disconnect?.();
    };
  }, [socketUrl, isFocusedRef, showWhenAwayRef, userId]);

  const closeMatch = useCallback(() => setMatchVisible(false), []);

  return { matchVisible, matchData, closeMatch, location };
}
