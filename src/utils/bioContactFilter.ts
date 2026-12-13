/**
 * Finds Telegram / Instagram / WhatsApp contacts and phone numbers in a bio, including the usual tricks to slip them past a filter:
 * spaced-out letters ("t e l e", "w.h.a.t.s.a.p.p"), words split in two ("insta gram", "whats app") and digits for
 * letters ("t3l3gram", "1nstagram"). Short forms ("tele", "insta", "wa") count only as whole words, so ordinary words
 * that contain them ("tell", "hotel", "instant", "wait") are allowed.
 */

export type BlockedContact = "Telegram" | "Instagram" | "WhatsApp" | "handle" | "phone";

type App = Exclude<BlockedContact, "handle" | "phone">;

/** Names and short forms; matched as whole words only */
const WORDS: Record<App, string[]> = {
  Telegram: ["tel", "tele", "teleg", "telegr", "telegra", "telegram", "telegrm", "tg"],
  Instagram: ["insta", "instag", "instagr", "instagra", "instagram", "instagrm", "instgram", "instgrm", "ig"],
  WhatsApp: ["whatsapp", "whatsap", "whatapp", "watsapp", "watsap", "whtsapp", "whtsap", "wtsp", "watsp", "wapp", "wa"],
};

/** Full names: found even with spaces, dots or digits inside them ("w h a t s a p p", "insta.gram", "t3l3gram") */
const FULL_NAMES: [App, string[]][] = [
  ["Telegram", ["telegram", "telegrm"]],
  ["Instagram", ["instagram", "instagrm", "instgram"]],
  ["WhatsApp", ["whatsapp", "whatsap", "watsapp", "whtsapp"]],
];

/** Links that don't contain one of the words above */
const LINKS: [App, RegExp][] = [
  ["Telegram", /\bt\s*\.\s*me\b|tg:\/\//i],
  ["WhatsApp", /\bwa\s*\.\s*(?:me|link)\b|whatsapp:\/\/|\bchat\s*\.\s*whatsapp/i],
  ["Instagram", /\binstagr\s*\.\s*am\b|\big\s*\.\s*me\b|instagram:\/\//i],
];

/** Number words, so "nine eight seven..." counts as digits too */
const NUMBER_WORDS: Record<string, string> = {
  zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9",
};
const NUMBER_WORD = Object.keys(NUMBER_WORDS).join("|");
const NUMBER_WORD_REGEX = new RegExp(`\\b(?:${NUMBER_WORD})\\b`, "gi");

/**
 * 10+ digits in a row, with anything people put between them: spaces, dashes, dots, brackets, "+", slashes and
 * keycap emoji ("9️⃣"). A phone number is 10 digits (12 with 91), while ages, heights or years never get that long.
 */
const PHONE = /(?:\d[\s\-.()+/\\_*|,~\uFE0F\u20E3]*){10,}/;

/** Fullwidth / other-script digits ("９８７", "९८७") turned into 0-9 */
const toAsciiDigits = (text: string) =>
  text.replace(/[\uFF10-\uFF19\u0966-\u096F\u0660-\u0669]/g, (c) => {
    const code = c.charCodeAt(0);
    if (code >= 0xff10) return String(code - 0xff10);
    if (code >= 0x0966) return String(code - 0x0966);
    return String(code - 0x0660);
  });

const hasPhoneNumber = (text: string) => {
  const digits = toAsciiDigits(text);
  if (PHONE.test(digits)) return true;
  // Written out, or mixed: "nine 8 seven 6 five..."
  return PHONE.test(digits.replace(NUMBER_WORD_REGEX, (word) => NUMBER_WORDS[word.toLowerCase()]));
};

/** @username (5-32 characters, as Telegram / Instagram allow); also catches emails */
const HANDLE = /@\s?[a-z][a-z0-9_.]{4,31}/i;

/** Single letters separated by spaces / dots / dashes etc., e.g. "t e l e" or "w.a" */
const SPACED_LETTERS = /\b[a-z0-9](?:[\s.\-_*|,+~/\\]+[a-z0-9]\b)+/gi;

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s" };

const wordRegex = (words: string[]) => new RegExp(`\\b(?:${words.join("|")})\\b`, "i");
const WORD_REGEX = Object.entries(WORDS).map(([app, words]) => [app, wordRegex(words)] as const);

/** The text with every spaced-out run of letters joined up: "my t e l e id" -> "my tele id" */
const joinSpacedLetters = (text: string) => text.replace(SPACED_LETTERS, (run) => run.replace(/[^a-z0-9]/gi, ""));

/** Lower case, digits turned into the letters they stand for, everything else removed: "T3l3 gram!" -> "telegram" */
const squash = (text: string) =>
  text
    .toLowerCase()
    .replace(/[01345@$7]/g, (c) => LEET[c] ?? c)
    .replace(/[^a-z]/g, "");

/** The first contact found in the bio, or null when it's clean */
export const findBlockedContact = (bio: string): BlockedContact | null => {
  const text = String(bio ?? "");

  for (const [app, regex] of LINKS) {
    if (regex.test(text)) return app;
  }

  // Whole words, in the text as typed and with spaced-out letters joined up
  const joined = joinSpacedLetters(text);
  for (const [app, regex] of WORD_REGEX) {
    if (regex.test(text) || regex.test(joined)) return app as BlockedContact;
  }

  // Inside a spaced-out run, any name or short form of 3+ letters counts ("a t e l e" -> "atele")
  const runs = (text.match(SPACED_LETTERS) ?? []).map(squash);
  for (const [app, words] of Object.entries(WORDS)) {
    if (runs.some((run) => words.some((word) => word.length >= 3 && run.includes(word)))) return app as BlockedContact;
  }

  // Full names hidden by spaces, dots or digits
  const squashed = squash(text);
  for (const [app, names] of FULL_NAMES) {
    if (names.some((name) => squashed.includes(name))) return app;
  }

  if (hasPhoneNumber(text)) return "phone";
  if (HANDLE.test(text)) return "handle";
  return null;
};

/** Error shown under the bio box */
export const blockedContactMessage = (contact: BlockedContact) =>
  contact === "phone"
    ? "Phone numbers aren't allowed in your bio."
    : contact === "handle"
      ? "Usernames (@...) or emails aren't allowed in your bio."
      : `${contact} IDs or links aren't allowed in your bio.`;
