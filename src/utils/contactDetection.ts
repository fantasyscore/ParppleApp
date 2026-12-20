/**
 * Finds personal details that may not be sent in chat: phone numbers (also written in pieces, in words, with emoji
 * digits, or split over several messages) and UPI ids. A message holding one is blocked before it is sent.
 *
 * Runs synchronously on the send tap, so it must stay cheap: every regex is compiled once here at module load, and
 * the input is capped. A typical message takes a few microseconds.
 *
 * Because it blocks, it keeps clear of the common false positives in a dating chat: ages, heights, years, prices,
 * times and dates.
 */

/** 'social': a Telegram / WhatsApp / Instagram ID or link, or an @username (found by the bio filter, see ChatInputBar) */
export type ContactType = 'phone' | 'upi' | 'social';

export interface ContactDetection {
  found: boolean;
  types: ContactType[];
}

const NOT_FOUND: ContactDetection = { found: false, types: [] };
const MAX_CHECK_LENGTH = 2000;

export const CONTACT_TYPE_LABELS: Record<ContactType, string> = {
  phone: 'Phone number',
  upi: 'UPI ID',
  social: 'Social media ID',
};

// ---------- normalisation ----------

const INVISIBLE_CHARS = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD]/g;
// 9️⃣ is "9" + optional variation selector + combining keycap
const KEYCAP_DIGIT = /([0-9#*])\uFE0F?\u20E3/g;
const DEVANAGARI_DIGIT = /[\u0966-\u096F]/g;
// Look-alike letters from other scripts (Cyrillic / Greek) that people use to sneak past filters
const HOMOGLYPHS: Record<string, string> = {
  'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x', 'і': 'i', 'ѕ': 's', 'ј': 'j', 'к': 'k',
  'м': 'm', 'н': 'h', 'т': 't', 'в': 'b', 'ԁ': 'd', 'ɡ': 'g', 'ո': 'n', 'ա': 'w',
  'α': 'a', 'ο': 'o', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x',
};
const HOMOGLYPH_CHARS = new RegExp(`[${Object.keys(HOMOGLYPHS).join('')}]`, 'g');

const baseNormalize = (input: string): string => {
  let text = input.length > MAX_CHECK_LENGTH ? input.slice(0, MAX_CHECK_LENGTH) : input;
  try {
    // Folds full-width digits/letters and styled unicode letters into plain ones
    text = text.normalize('NFKC');
  } catch {
    // normalize() is missing on some JS engines; the other steps still apply
  }
  return text
    .replace(INVISIBLE_CHARS, '')
    .replace(KEYCAP_DIGIT, '$1')
    .replace(DEVANAGARI_DIGIT, (d) => String(d.charCodeAt(0) - 0x0966))
    .toLowerCase()
    .replace(HOMOGLYPH_CHARS, (c) => HOMOGLYPHS[c] || c);
};


// ---------- phone numbers ----------

// English and (romanised) Hindi number words. "do"/"ek"/"no" are common words too, which is fine: a digit coming
// from a word only matters as part of a long run of number tokens.
const NUMBER_WORDS: Record<string, string> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  shunya: '0', sunya: '0', sifar: '0', ek: '1', do: '2', teen: '3', tin: '3', char: '4', chaar: '4',
  paanch: '5', panch: '5', panc: '5', chhe: '6', chhah: '6', chah: '6', che: '6', chhey: '6', saat: '7', sat: '7',
  aath: '8', ath: '8', aat: '8', nau: '9', nao: '9',
};
const TOKEN_SPLIT = /[^a-z0-9]+/;
const ONLY_DIGITS = /^[0-9]+$/;
// Exactly an Indian mobile number: 10 digits starting 6-9, optionally after a 91 / 0 prefix
const INDIAN_MOBILE = /^(?:91|0)?[6-9][0-9]{9}$/;
const PHONE_MIN_DIGITS = 10;

interface DigitGroup {
  digits: string;
  /** Written as one unbroken number (no spaces, dashes or words in between) */
  single: boolean;
}

/**
 * The digit groups of a message. Consecutive number tokens are joined, so "98-76-54 32 10", "+91 98765 43210" and
 * "nine eight seven six ..." each become one group.
 */
const digitGroups = (base: string): DigitGroup[] => {
  const groups: DigitGroup[] = [];
  let digits = '';
  let tokens = 0;
  const flush = () => {
    if (digits) groups.push({ digits, single: tokens === 1 });
    digits = '';
    tokens = 0;
  };
  for (const token of base.split(TOKEN_SPLIT)) {
    if (!token) continue;
    const value = ONLY_DIGITS.test(token) ? token : NUMBER_WORDS[token];
    if (value === undefined) {
      flush();
      continue;
    }
    digits += value;
    tokens += 1;
  }
  flush();
  return groups;
};

/**
 * - 10+ digits written as one number is a phone number (any country);
 * - a number written in pieces ("98 76 54 32 10", "nine eight ...", or "98765 aur baaki 43210" with words between)
 *   counts when the pieces make exactly an Indian mobile number, so "25/12/2025 10:30" or "9:30 on 25/12/2025" stay out. Pieces of
 *   one digit are skipped when joining across words, so "5'10", "age 24, 2025" etc. never add up.
 */
const hasPhone = (groups: DigitGroup[]): boolean => {
  for (const group of groups) {
    if (group.digits.length < PHONE_MIN_DIGITS) continue;
    if (group.single || INDIAN_MOBILE.test(group.digits)) return true;
  }
  const joined = groups
    .filter((group) => group.digits.length >= 2)
    .map((group) => group.digits)
    .join('');
  return joined.length >= PHONE_MIN_DIGITS && joined.length <= 13 && INDIAN_MOBILE.test(joined);
};

// ---------- upi ----------

const UPI_HANDLES =
  'paytm|ybl|ibl|axl|upi|apl|yapl|fbl|jio|airtel|freecharge|okaxis|okhdfcbank|okicici|oksbi|axisbank|icici|sbi|hdfcbank|kotak|yesbank|idfcbank|pz|waaxis|wahdfcbank|waicici|wasbi|ptyes|ptaxis|pthdfc|ptsbi|ibl';
const UPI = new RegExp(`[a-z0-9._-]{2,}@(?:${UPI_HANDLES})\\b`);
const UPI_WORDS = /\bupi\s*(?:id|address|number|no)\b/;

// ---------- public API ----------

/**
 * @param text the message about to be sent
 * @param recentTexts the user's own last few messages in this chat (newest first), so a number sent in pieces over
 *                    several messages is caught too
 */
export const detectContactInfo = (text: string, recentTexts: string[] = []): ContactDetection => {
  if (!text || !text.trim()) return NOT_FOUND;
  const base = baseNormalize(text);
  const types: ContactType[] = [];

  // Phone, including a number split over the last messages. Only when this message itself carries 2+ digits, so a
  // plain "ok" after them is not blocked, and recent messages that already were a full number are not counted again.
  const groups = digitGroups(base);
  let phone = hasPhone(groups);
  if (!phone && recentTexts.length > 0 && groups.some((group) => group.digits.length >= 2)) {
    const earlier: DigitGroup[] = [];
    for (let i = recentTexts.length - 1; i >= 0; i--) {
      const previous = digitGroups(baseNormalize(recentTexts[i] || ''));
      if (!hasPhone(previous)) earlier.push(...previous);
    }
    phone = hasPhone([...earlier, ...groups]);
  }
  if (phone) types.push('phone');

  if (UPI.test(base) || UPI_WORDS.test(base)) types.push('upi');

  return types.length > 0 ? { found: true, types } : NOT_FOUND;
};
