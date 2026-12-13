import { useEffect, useState } from "react";
import { appOperation } from "../appOperation";

/**
 * Rules the admin manages in the CMS (App settings), from `GET dattingApp/app-config`. No token is needed, so it also
 * works on the sign-up screens. Only the parts the app uses are typed; unknown sections are kept but ignored.
 */
export interface AppConfig {
  photos?: { maleMinPhotos?: number; femaleMinPhotos?: number; otherMinPhotos?: number };
  plans?: { showOneDayPass?: boolean };
  [section: string]: any;
}

/** Used until the config has loaded (or when it can't load): the rule the app had before it came from the server */
const FALLBACK_MIN_PHOTOS = { male: 0, female: 2, other: 2 };

let config: AppConfig | null = null;
let loading: Promise<AppConfig | null> | null = null;
const listeners = new Set<() => void>();

/** Loads the config (again). Calls made while a load is running share it. Never throws. */
export const loadAppConfig = (): Promise<AppConfig | null> => {
  if (loading) return loading;
  loading = (async () => {
    try {
      const response: any = await appOperation.customer.appConfigAPI();
      if (response?.statusCode == 200 && response?.data) {
        config = response.data;
        listeners.forEach((listener) => listener());
      }
    } catch {
      // Keep the last config (or the fallback); the server checks the rules again anyway
    } finally {
      loading = null;
    }
    return config;
  })();
  return loading;
};

const genderKey = (gender?: string): "male" | "female" | "other" => {
  const value = String(gender ?? "").toLowerCase();
  return value === "male" || value === "female" ? value : "other";
};

/** Minimum photos a profile of this gender must have (0 = no minimum) */
export const getMinPhotos = (gender?: string): number => {
  const key = genderKey(gender);
  const value = Number(config?.photos?.[`${key}MinPhotos`]);
  return Number.isFinite(value) && value >= 0 ? value : FALLBACK_MIN_PHOTOS[key];
};

/** Re-renders when the config arrives; also refreshes the config when the screen opens */
const useAppConfigUpdates = () => {
  const [, setVersion] = useState(0);
  useEffect(() => {
    const listener = () => setVersion((v) => v + 1);
    listeners.add(listener);
    loadAppConfig();
    return () => {
      listeners.delete(listener);
    };
  }, []);
};

/** `getMinPhotos` that re-renders when the config arrives; also refreshes the config when the screen opens */
export const useMinPhotos = (gender?: string): number => {
  useAppConfigUpdates();
  return getMinPhotos(gender);
};

/**
 * Whether the admin shows the 1 Day Pass (`plans.showOneDayPass`). Missing (older backend, or not loaded yet) counts as
 * shown. Only hides the offer: a pass already bought keeps working and is still verified.
 */
export const isOneDayPassEnabled = (): boolean => config?.plans?.showOneDayPass !== false;

/** `isOneDayPassEnabled` that re-renders when the config arrives; also refreshes the config when the screen opens */
export const useOneDayPassEnabled = (): boolean => {
  useAppConfigUpdates();
  return isOneDayPassEnabled();
};
