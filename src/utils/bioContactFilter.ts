/**
 * Contact filter for the bio: Telegram, Instagram and WhatsApp IDs or links, phone numbers and @usernames, also when
 * they are hidden with spaces, symbols, look-alike letters, fancy fonts, Hindi, number words or invisible characters.
 *
 * checkBio(bio) -> { result, found }
 * - "block": clearly contact details (t.me, telegram, insta, whatsapp, wp no, a mobile number, @rahul_123, ...)
 * - "review": only a hint at them (✈\uFE0F / 📸 with an ID, "blue app", "gram pe aao", "id: abc_12", DM / inbox, a bare
 *   "wp", 7+ digits that are not a mobile number). These can be harmless, so the app doesn't refuse them.
 * - "ok"
 * `found` names what matched (telegram, instagram, whatsapp, username, number, contact). It is never shown to the user:
 * telling what was caught would show how to get around it.
 *
 * Not caught by code: an ID split between the name and the bio, an ID or QR code in a photo, a bare "rahul_123".
 */

export type BioCheckResult = 'block' | 'review' | 'ok';
export type BioCheck = { result: BioCheckResult; found: string[] };

/** Look-alike letters (Cyrillic a, e, o, p, c, t, m, r and Latin script g) and digits / symbols used as letters */
const LOOK: Record<string, string> = {
    '\u0430': 'a', '\u0435': 'e', '\u043E': 'o', '\u0440': 'p', '\u0441': 'c', '\u0442': 't', '\u043C': 'm', '\u0433': 'r',
    '\u0261': 'g',
    '0': 'o', '1': 'l', '3': 'e', '4': 'a', '6': 'g', '7': 't', '9': 'g', '@': 'a', '5': 's', '$': 's',
};

/** Small capital letters (a to z without q and x, in that order), as plain letters */
const SMALL_CAPITALS =
    '\u1D00\u0299\u1D04\u1D05\u1D07\uA730\u0262\u029C\u026A\u1D0A\u1D0B\u029F\u1D0D\u0274\u1D0F\u1D18\u0280\uA731\u1D1B\u1D1C' +
    '\u1D20\u1D21\u028F\u1D22';
const SMALL: Record<string, string> = Object.fromEntries(
    [...SMALL_CAPITALS].map((c, i) => [c, 'abcdefghijklmnoprstuvwyz'[i]])
);

/** Fancy fonts, flag / circled / squared letters, accents and hidden characters turned into plain text */
const clean = (bio: string): string =>
    [...bio]
        .map((c) => {
            const n = c.codePointAt(0) ?? 0;
            // Regional indicator letters (🇹🇪...), negative circled (🅣) and negative squared (🆃) letters
            for (const base of [0x1f1e6, 0x1f150, 0x1f170]) {
                if (n >= base && n < base + 26) {
                    return String.fromCharCode(97 + n - base);
                }
            }
            return SMALL[c] || c;
        })
        .join('')
        .normalize('NFKD')
        .replace(/[\u0300-\u036F]/g, '')
        .normalize('NFKC')
        // keycap digits (9 + variation selector + keycap) -> 9
        .replace(/[\uFE0F\u20E3]/g, '')
        // Devanagari digits -> 0-9
        .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966))
        .replace(/[\u00AD\u200B-\u200F\u2060\uFEFF]/g, '')
        // TeIegram, te|egram
        .replace(/([Tt][Ee3])[I|](?=[Ee3])/g, '$1l');

const NICK = '(?<![a-z])(tele|tel|tely|teli|telly|telli|tal|taly|talli|tall|tally|tale|til|tilli|tilly|tlgrm)(?![a-z])';
/** Telegram nicknames that are also everyday words ("5'11 tall", "fairy tale", "til death"): never blocked alone */
const NICK_WORD = '(?<![a-z])(tall|tally|tale|til)(?![a-z])';
const HINT = '(id|pe|par|pr|me|mein|msg|message|aao|aaja|ping|dm|on)(?![a-z])';

/** Which version of the text a pattern runs on: s = clean text, t = leet with 1 -> l, i = leet with 1 / ! / | -> i */
type TextView = 's' | 't' | 'i';

const BLOCK: Record<string, [TextView, RegExp][]> = {
    telegram: [
        ['s', /(?<![a-z0-9])(t\s*\.\s*m\s*e(?![a-z0-9])|telegram\s*\.\s*(me|dog|org))|tg:\/\//],
        ['t', /(?<![a-z])t+[\W_]*e+[\W_]*l+([\W_]*[eiy])*[\W_]*g+[\W_]*(r+[\W_]*a*|a+[\W_]*r+)[\W_]*m/],
        ['s', /ट[ेै]ल[िीे]\s*ग्राम|(टेली|टीजी)\s*(पे|पर|आईडी|id)/],
        ['s', /(?<![a-z0-9])t[\s._-]?g(?![a-z0-9])|(?<![a-z])tele\s*(id\b|[:@=-])/],
        ['s', new RegExp(`${NICK}\\W*${HINT}|(?<![a-z])(on|msg|dm|ping)\\W+${NICK}`)],
        // A nickname with a handle right after it ("tall rahul_12", "til: @abc99"): the handle has a digit or _
        ['s', new RegExp(`${NICK_WORD}\\W*@?[a-z][a-z0-9_.]*[0-9_]`)],
        // Nicknames that in a bio only mean Telegram, on their own ("my tely rahul_12", "tel123", "Telly"). Not "tall",
        // "tally", "tale", "til": those need a hint or a handle (above).
        ['s', /(?<![a-z])(tel|tely|teli|telly|telli|tal|taly|talli|tilli|tilly|tlgrm)(?![a-z])/],
        // ... and spelled out with spaces or dots: "T E L Y", "t.a.l.l.i", "t-e-l". Not when more spaced-out letters go
        // on ("t e l e v i s i o n", "t a l e n t"), unless they are a hint ("t e l l y  i d").
        ['t', /(?<![a-z])t[\W_]+[aei][\W_]+l([\W_]*l)*([\W_]*[iy])?(?![a-z])(?![\W_]+(?!(i[\W_]+d|p[\W_]+(e|a[\W_]+r|r)|m[\W_]+(e|s[\W_]+g)|o[\W_]+n|d[\W_]+m|a[\W_]+a[\W_]+o)(?![a-z]))[a-z][\W_]+[a-z](?![a-z]))/],
    ],
    instagram: [
        ['s', /instagram\s*\.\s*com|instagr\s*\.\s*am|(?<![a-z0-9])ig\s*\.\s*me(?![a-z0-9])/],
        ['i', /(?<![a-z])i+[\W_]*n+[\W_]*s+[\W_]*t+[\W_]*a+([\W_]*g+[\W_]*r+[\W_]*a*[\W_]*m+|(?![a-z]))/],
        ['s', /इ(ं|न्)स्टा/],
        ['s', /(?<![a-z0-9])i[\s._-]?g\s*(id(?![a-z])|[:@=]|-\s*[a-z]|(pe|par)(?![a-z]))/],
    ],
    whatsapp: [
        ['s', /(?<![a-z0-9])wa\s*\.\s*(me|link)(?![a-z0-9])|whatsapp\s*\.\s*com/],
        ['t', /wh?a?t+s+[\s._-]?a+p+|(?<![a-z])(whatapp|wtsp|whtsp|watsp|whatsp)(?![a-z])/],
        ['t', /(?<![a-z])w[\W_]+(h[\W_]+)?a[\W_]+t[\W_]+s[\W_]+a[\W_]+p/],
        ['s', /व(्ह)?[ाॉ]ट्?\s?स\s?[अएऐ]?प/],
        ['s', /(?<![a-z])(wp|wapp|wa|w\/a)\s*(no|num|number|pe|par|me|msg)(?![a-z])/],
    ],
    username: [
        ['s', /(?<![a-z0-9._])@\s*[a-z][a-z0-9_.]{3,31}/],
    ],
};

const REVIEW: Record<string, RegExp[]> = {
    telegram: [
        /(✈|📩|📲|🛩)\s*[:\-=>👉 ]*@?(?=[a-z0-9_]*[0-9_])[a-z][a-z0-9_]{4,31}/u,
        /(blue|neela|nila|plane|jahaz)\s*(wala|wali)?\s*app|(?<![a-z])margelet(?![a-z])|em\.t\/|paper\s*plane|✈\s*(me|pe|par)(?![a-z])/u,
    ],
    instagram: [
        /(📸|📷)\s*[:\-=>👉 ]*@?(?=[a-z0-9_.]*[0-9_])[a-z][a-z0-9_.]{4,31}/u,
        /(?<![a-z])gram\s*(pe|par|id)(?![a-z])/,
    ],
    whatsapp: [/(?<![a-z])(wp|wapp)(?![a-z])|(green|hara|hare)\s*(wala|wali)?\s*app/],
    contact: [
        /(?<![a-z])(id|username|user\s*name)\s*(is|hai|[:=\-👉])\s*[a-z0-9_.]{5,32}/u,
        /(same|wahi|vahi)\s*(id|username)|(id|username)\s*(same|wahi|vahi)/,
        /(?<![a-z])(dm|inbox|ping me|msg me|message me|text me|call me)(?![a-z])|(💌|📩|📲)\s*(me|pe|par)(?![a-z])/u,
    ],
};

/** Number words (English, Hinglish, Hindi) */
const WORDS: Record<string, number> = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
    shunya: 0, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, cheh: 6, saat: 7, aath: 8, nau: 9,
    'शून्य': 0, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छे': 6, 'सात': 7, 'आठ': 8, 'नौ': 9,
};

/** "block" = a mobile number, "review" = 7+ digits that are not one, null = no long digit run */
const checkNumber = (s: string): 'block' | 'review' | null => {
    const text = s
        .replace(/[a-z]+|[\u0900-\u097F]+/g, (w) =>
            Object.prototype.hasOwnProperty.call(WORDS, w) ? String(WORDS[w]) : w
        )
        .replace(/(double|dabal)\s*(\d)/g, '$2$2')
        .replace(/triple\s*(\d)/g, '$1$1$1')
        // 98o -> 980
        .replace(/(?<=\d)o|o(?=\d)/g, '0')
        // 2015-2019 is a span of years
        .replace(/(?<!\d)(19|20)\d\d\s*(-|to)\s*(19|20)\d\d(?!\d)/g, '')
        // a date of birth
        .replace(/(?<!\d)\d{1,2}[-/.]\d{1,2}[-/.](19|20)\d\d(?!\d)/g, '');

    let found: 'review' | null = null;
    for (const run of text.match(/\d(?:[^a-z0-9\u0900-\u097F]{0,3}\d){6,}/g) || []) {
        const digits = run.replace(/\D/g, '');
        if (/^(91|0)?[6-9]\d{9}$/.test(digits)) {
            return 'block';
        }
        // A number word right next to the number adds a digit to it ("number do 98765 43210": "do" is 2, so the run
        // is 11 digits and no longer looks like a mobile number). With 11 or 12 digits, a mobile number inside counts.
        if (digits.length <= 12 && /[6-9]\d{9}/.test(digits)) {
            return 'block';
        }
        found = 'review';
    }
    return found;
};

/** Checks a bio for contact details (see the top of this file) */
export const checkBio = (bio: string): BioCheck => {
    const s = clean(String(bio ?? ''))
        .toLowerCase()
        .replace(/\s*[([{]?\s*\bdot\b\s*[)\]}]?\s*|\[\.\]|\(\.\)/g, '.')
        .replace(/\s*\bslash\b\s*/g, '/');
    const t = [...s].map((c) => LOOK[c] || c).join('');
    const i = [...s].map((c) => ({ '1': 'i', '!': 'i', '|': 'i' } as Record<string, string>)[c] || LOOK[c] || c).join('');
    const views: Record<TextView, string> = { s, t, i };
    const number = checkNumber(s);

    const block = Object.keys(BLOCK).filter((k) => BLOCK[k].some(([view, regex]) => regex.test(views[view])));
    if (number === 'block') {
        block.push('number');
    }
    if (block.length) {
        return { result: 'block', found: block };
    }

    const review = Object.keys(REVIEW).filter((k) => REVIEW[k].some((regex) => regex.test(s)));
    if (number === 'review') {
        review.push('number');
    }
    return { result: review.length ? 'review' : 'ok', found: review };
};
