import { Platform } from "react-native";
import { check, checkMultiple, request, requestMultiple, PERMISSIONS, RESULTS } from "react-native-permissions";
import Geolocation, { GeoPosition } from "react-native-geolocation-service";

// Reverse geocoding during onboarding. Restrict this key to the app's package / bundle id in Google Cloud.
const GEOCODE_API_KEY = "AIzaSyAuzRbXX8dWA2n4QGD0ja-609e1wXMkHjI";

// Approximate location only (the app needs the city and "Near By", nothing precise): Google Play's location policy
// asks apps to use the minimum scope. Android 12+ refreshes approximate fixes only every few minutes, so a fresh fix
// can take long: getPosition accepts a recent cached one, and the IP lookup below is the last fallback.
const ANDROID_LOCATION_PERMISSIONS = [PERMISSIONS.ANDROID.ACCESS_COARSE_LOCATION];
/** A cached approximate fix up to this old is good enough for the city */
const CACHED_FIX_MAX_AGE_MS = 15 * 60 * 1000;

export const checkLocationPermission = async (): Promise<boolean> => {
  if (Platform.OS === "ios") {
    return (await check(PERMISSIONS.IOS.LOCATION_WHEN_IN_USE)) === RESULTS.GRANTED;
  }
  const statuses = await checkMultiple(ANDROID_LOCATION_PERMISSIONS);
  return Object.values(statuses).some((s) => s === RESULTS.GRANTED);
};

export const requestLocationPermission = async (): Promise<boolean> => {
  if (Platform.OS === "ios") {
    return (await request(PERMISSIONS.IOS.LOCATION_WHEN_IN_USE)) === RESULTS.GRANTED;
  }
  const statuses = await requestMultiple(ANDROID_LOCATION_PERMISSIONS);
  // Either grant is enough — "Approximate" grants COARSE only.
  return Object.values(statuses).some((s) => s === RESULTS.GRANTED);
};

// Geocoding and the IP fallback are best-effort extras: on a slow network give up instead of blocking sign-up
// External lookups (geocoding, IP location) give up after this long; callers fall back to the profile city
const LOOKUP_TIMEOUT_MS = 5000;

const fetchWithTimeout = async (url: string) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
};

export interface LocationPayload {
  coordinates: { long: number | string; lat: number | string };
  city: string;
  state: string;
  country: string;
}

export const EMPTY_LOCATION: LocationPayload = {
  coordinates: { long: "", lat: "" },
  city: "",
  state: "",
  country: "",
};

const getPositionOnce = (options: object) =>
  new Promise<GeoPosition>((resolve, reject) =>
    Geolocation.getCurrentPosition(resolve, reject, options)
  );

// Network (approximate) fix. On timeout (code 3) or unavailable (code 2), retry once accepting an older cached fix
// (approximate fixes refresh only every few minutes on Android 12+; precise / GPS isn't requested any more).
const getPosition = async (): Promise<GeoPosition> => {
  try {
    return await getPositionOnce({
      enableHighAccuracy: false,
      timeout: 20000,
      maximumAge: 60000,
      forceRequestLocation: true,
      showLocationDialog: true, // prompt to enable location services if off
    });
  } catch (error: any) {
    if (error?.code === 3 || error?.code === 2) {
      console.warn("[Location] Approximate fix failed (code", error?.code, ") — retrying with a cached fix");
      return await getPositionOnce({
        enableHighAccuracy: false,
        timeout: 20000,
        maximumAge: CACHED_FIX_MAX_AGE_MS,
        forceRequestLocation: true,
        showLocationDialog: true,
      });
    }
    throw error;
  }
};

export const reverseGeocode = async (latitude: number, longitude: number) => {
  console.log("[Location] Reverse geocoding started for", latitude, longitude);
  const response = await fetchWithTimeout(
    `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${GEOCODE_API_KEY}`
  );

  const data = await response.json();
  if (!data.results?.length) {
    console.warn("[Location] Geocode returned no results, status:", data.status);
    return { city: "", state: "", country: "" };
  }

  const components = data.results[0].address_components;
  const getComponent = (type: string) =>
    components.find((c: any) => c.types.includes(type))?.long_name ?? "";

  return {
    city:
      getComponent("locality")?.trim().toLowerCase() ||
      getComponent("administrative_area_level_2")?.trim().toLowerCase() ||
      "",
    state: getComponent("administrative_area_level_1")?.trim().toLowerCase() || "",
    country: getComponent("country")?.trim().toLowerCase() || "",
  };
};

export const fetchLocationPayload = async (): Promise<LocationPayload> => {
  console.log("[Location] Starting location fetch");
  const position = await getPosition();
  const { latitude, longitude } = position.coords;
  console.log("[Location] Coordinates received:", latitude, longitude);

  let address = { city: "", state: "", country: "" };
  try {
    address = await reverseGeocode(latitude, longitude);
    console.log("[Location] City/State/Country received:", address);
  } catch (error) {
    console.warn("[Location] Geocoding error:", error);
  }
  return {
    coordinates: { long: longitude, lat: latitude },
    ...address,
  };
};

export const fetchIpLocationPayload = async (): Promise<LocationPayload> => {
  console.log("[Location] Starting IP location fallback fetch");
  try {
    const response = await fetchWithTimeout("https://ipapi.co/json/");
    const data = await response.json();
    
    if (data.error) {
      console.warn("[Location] IP Location API returned error:", data.reason);
      return EMPTY_LOCATION;
    }

    console.log("[Location] IP Location fallback received:", data.city, data.region, data.country_name);
    return {
      coordinates: { long: "", lat: "" },
      city: data.city?.trim().toLowerCase() || "",
      state: data.region?.trim().toLowerCase() || "",
      country: data.country_name?.trim().toLowerCase() || "",
    };
  } catch (error) {
    console.warn("[Location] IP Location fetch failed:", error);
    return EMPTY_LOCATION;
  }
};
