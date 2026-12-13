import { AppEventsLogger } from 'react-native-fbsdk-next';

const { AppEventParams, AppEvents } = AppEventsLogger;

/**
 * Meta's standard app event names (fb_mobile_...). The web Pixel names ("CompleteRegistration", "ViewContent", ...)
 * arrive from an app as custom events, so ads can't optimise for them and the standard events stay empty.
 */
export const META_EVENTS = {
  CompletedRegistration: AppEvents?.CompletedRegistration ?? 'fb_mobile_complete_registration',
  ViewedContent: AppEvents?.ViewedContent ?? 'fb_mobile_content_view',
  Searched: AppEvents?.Searched ?? 'fb_mobile_search',
  InitiatedCheckout: AppEvents?.InitiatedCheckout ?? 'fb_mobile_initiated_checkout',
  Subscribe: AppEvents?.Subscribe ?? 'Subscribe',
};

/**
 * Our short param names -> the names Meta reads. Meta ignores plain `currency` / `content_id` etc.: every Purchase
 * arrived without `fb_currency`, so Meta couldn't tell the amount's currency (value / ROAS reporting broke).
 */
const META_PARAM_NAMES: Record<string, string> = {
  currency: AppEventParams.Currency, // fb_currency
  content_id: AppEventParams.ContentID, // fb_content_id
  content_type: AppEventParams.ContentType, // fb_content_type
  search_string: AppEventParams.SearchString, // fb_search_string
  registration_method: AppEventParams.RegistrationMethod, // fb_registration_method
};

const toMetaParams = (params: Record<string, any> = {}) => {
  const mapped: Record<string, string | number> = {};
  Object.keys(params).forEach((key) => {
    const value = params[key];
    if (value === undefined || value === null) return;
    mapped[META_PARAM_NAMES[key] ?? key] = typeof value === 'number' ? value : String(value);
  });
  return mapped;
};

export const logMetaEvent = async (eventName: any, valueToSum: any, params: Record<string, any> = {}) => {
  try {
    const metaParams = toMetaParams(params);
    if (valueToSum !== undefined && valueToSum !== null) {
      await AppEventsLogger.logEvent(eventName, valueToSum, metaParams);
    } else {
      await AppEventsLogger.logEvent(eventName, metaParams);
    }
  } catch (error) {
    console.log('Meta Event Error:', error);
  }
};

/**
 * A purchase, through the SDK's own purchase call: sends Meta's standard purchase event (fb_mobile_purchase) with the
 * amount and `fb_currency`, as Meta asks. `currency` is a 3-letter code such as "INR".
 */
export const logMetaPurchase = async (amount: number, currency: string, params: Record<string, any> = {}) => {
  // Checked first: on Android the SDK does Currency.getInstance(code) / BigDecimal.valueOf(amount) natively, and a bad
  // code ("", "₹") or NaN throws there, outside this try/catch, which can crash the app
  const code = String(currency ?? '').trim().toUpperCase();
  const value = Number(amount);
  if (!/^[A-Z]{3}$/.test(code) || !Number.isFinite(value) || value < 0) {
    console.warn('[Meta] Purchase not logged: invalid amount or currency', { amount, currency });
    return;
  }
  try {
    await AppEventsLogger.logPurchase(value, code, toMetaParams(params));
  } catch (error) {
    console.log('Meta Purchase Error:', error);
  }
};
