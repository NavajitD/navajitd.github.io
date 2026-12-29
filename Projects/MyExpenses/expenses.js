/* MyExpenses. Loaded after shared/kit.js, which has esc, localYmd, toast, the AI
   call, dictation, sign-in and account deletion. */

/* ═══════════════════════════════════════════════════
   FIREBASE + OFFLINE WRITES
   ═══════════════════════════════════════════════════ */
const { auth, db } = startFirebase({
    apiKey: "AIzaSyDWK-pRnYW1uYS2IfqfW-H9lNNzB-UZlFc",
    authDomain: "expense-tracker-navajitd.firebaseapp.com",
    projectId: "expense-tracker-navajitd",
    storageBucket: "expense-tracker-navajitd.firebasestorage.app",
    messagingSenderId: "417980148545",
    appId: "1:417980148545:web:b8a7a0bdb59905a8098fc0"
});
const MAX_USERS = 15;

// Offline, a Firestore write is queued and its promise stays pending until the
// network is back. So update the screen first and never await a write: it would
// leave the button that started it stuck.
let _offlineWriteCount = 0; // reported when the tab reconnects
function noteWrite() {
    if (!navigator.onLine) _offlineWriteCount++;
}

function syncInBackground(write, failMsg = 'Sync failed') {
    noteWrite();
    write.catch(err => {
        toast(`${failMsg}: ${err.message}`, 'error');
        console.error(err);
    });
}

window.addEventListener('offline', () => toast("You're offline — changes will save and sync later"));

window.addEventListener('online', async () => {
    if (_offlineWriteCount === 0) return;
    const n = _offlineWriteCount;
    _offlineWriteCount = 0;
    toast(`Back online — syncing ${n} change${n === 1 ? '' : 's'}`, 'success');
    try {
        await db.waitForPendingWrites();
        toast('All changes synced', 'success');
    } catch { /* signed out meanwhile */ }
});

/* ═══════════════════════════════════════════════════
   STATE
   ═══════════════════════════════════════════════════ */
let currentUser = null;
let userProfile = null;
let allExpenses = [];         // newest first; every `date` is a Date (see loadExpenses)
let chatHistory = [];
let editingExpenseId = null;

/* ═══════════════════════════════════════════════════
   FORMATTING + SUMS
   ═══════════════════════════════════════════════════ */
// Formatters are built once: making one is the slow part of toLocaleString().
const INR_WHOLE = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const INR_EXACT = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtInt = n => INR_WHOLE.format(Math.round(n));
const rupees = n => '₹' + INR_EXACT.format(n);

const DAY_MONTH = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const DAY_MONTH_YEAR = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const MONTH = new Intl.DateTimeFormat('en', { month: 'long' });
const MONTH_YEAR = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' });
const monthName = monthIdx => MONTH.format(new Date(2000, monthIdx, 1));
const parseYmd = ymd => new Date(ymd + 'T00:00:00');

const totalOf = expenses => expenses.reduce((sum, e) => sum + e.amount, 0);

// [[key, total], …], biggest first.
function totalsBy(expenses, keyOf) {
    const totals = new Map();
    for (const e of expenses) totals.set(keyOf(e), (totals.get(keyOf(e)) || 0) + e.amount);
    return [...totals].sort((a, b) => b[1] - a[1]);
}
const byCategory = e => e.category;
const byTheme = e => getTheme(e.category);
const byPayment = e => e.paymentMethod;

/* ═══════════════════════════════════════════════════
   VERNACULAR — Bengali / Hindi support
   ═══════════════════════════════════════════════════ */

const VOICE_LANGS = [
    { code: 'en-IN', label: 'EN', name: 'English' },
    { code: 'hi-IN', label: 'हि', name: 'Hindi' },
    { code: 'bn-IN', label: 'বা', name: 'Bengali' }
];
let currentVoiceLangIdx = 0;

function cycleLang() {
    currentVoiceLangIdx = (currentVoiceLangIdx + 1) % VOICE_LANGS.length;
    document.getElementById('langToggle').textContent = VOICE_LANGS[currentVoiceLangIdx].label;
}

function countScripts(text) {
    const count = re => (text.match(re) || []).length;
    return { bengali: count(/[\u0980-\u09FF]/g), hindi: count(/[\u0900-\u097F]/g), english: count(/[a-zA-Z]/g) };
}

function detectLanguageWithConfidence(text) {
    const details = countScripts(text);
    const indic = details.bengali + details.hindi;
    const letters = indic + details.english;
    if (letters === 0) return { lang: 'english', confidence: 0.5 };
    const indicRatio = indic / letters;
    return {
        lang: indicRatio >= 0.3 ? 'indic' : 'english',
        confidence: Math.max(indicRatio, 1 - indicRatio),
        details
    };
}

// The language the advisor should answer `text` in.
function replyLanguage(text) {
    const { bengali, hindi, english } = countScripts(text);
    if (bengali > 0 && bengali >= hindi && bengali >= english * 0.3) return 'Bengali';
    if (hindi > 0 && hindi >= english * 0.3) return 'Hindi';
    return 'English';
}

const DEFAULT_PAYMENTS = ['Cred UPI', 'Credit card', 'GPay UPI', 'Pine Perks', 'Cash', 'Debit card', 'Net Banking'];
const DEFAULT_CATEGORIES = [
    'Miscellaneous', 'Bike', 'Auto/Cab', 'Public transport', 'Groceries', 'Eating out',
    'Party', 'Household supplies', 'Education', 'Gift', 'Cinema', 'Entertainment',
    'Rent/Maintenance', 'Furniture', 'Services', 'Electricity', 'Internet', 'Investment',
    'Insurance', 'Medical expenses', 'Flights', 'Travel', 'Clothes', 'Gas', 'Phone', 'Liquor', 'Games/Sports'
];
const DEFAULT_THEMES = {
    'Cost of living': ['Bike', 'Public transport', 'Groceries', 'Household supplies', 'Rent/Maintenance', 'Furniture', 'Services', 'Electricity', 'Internet', 'Insurance', 'Medical expenses', 'Gas', 'Phone'],
    'Going out': ['Auto/Cab', 'Eating out', 'Party', 'Cinema', 'Entertainment', 'Liquor', 'Travel', 'Games/Sports'],
    'Incidentals': ['Education', 'Gift', 'Investment', 'Flights', 'Clothes', 'Miscellaneous']
};

const getThemes = () => userProfile?.themes || DEFAULT_THEMES;

function getTheme(category) {
    for (const [theme, cats] of Object.entries(getThemes())) {
        if (cats.includes(category)) return theme;
    }
    return 'Other';
}

/* ═══════════════════════════════════════════════════
   CREDIT CARDS — per-card statement day, due day, last 4 digits
   Profile shape: creditCards: ['Sapphiro', …] (names, unchanged)
                  cardDetails: [{ name, statementDay, dueDay, last4 }]
   A card without details keeps the legacy 25th-to-25th cycle.
   An expense on a card has paymentMethod 'CC - <name>'.
   ═══════════════════════════════════════════════════ */
const LEGACY_CARD_NAMES = ['Sapphiro', 'Neucard'];
const PAYMENT_METHOD_TYPES = ['Credit card', 'UPI', 'Debit card', 'Net banking', 'Cash', 'Wallet', 'Other'];

// Card names the app treats as the user's cards. Profiles created before
// credit cards were configurable have no `creditCards` field at all.
function getCardNames(profile = userProfile) {
    if (profile && Array.isArray(profile.creditCards)) return profile.creditCards;
    return LEGACY_CARD_NAMES;
}

function getCardDetails(name, profile = userProfile) {
    if (!name || !profile || !Array.isArray(profile.cardDetails)) return null;
    const n = String(name).trim().toLowerCase();
    return profile.cardDetails.find(c => c && String(c.name).toLowerCase() === n) || null;
}

// The card in 'CC - <name>', or null for any other payment method.
function cardOf(paymentMethod) {
    return /^cc\s*-\s*(.+)$/i.exec(paymentMethod || '')?.[1].trim() || null;
}

function isValidDayOfMonth(v) {
    const n = Number(v);
    return Number.isInteger(n) && n >= 1 && n <= 31;
}

// The given day in (year, month), pulled back to the month's last day
// when the month is shorter (statement day 31 → Feb 28/29, Apr 30).
// `month` may overflow either way; Date normalises it.
function dayInMonth(year, month, day) {
    const first = new Date(year, month, 1);
    const y = first.getFullYear(), m = first.getMonth();
    const last = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(day, last));
}

// Cycle containing dateObj for a card whose statement is generated on
// `statementDay`: it runs from the day after the previous statement to
// the next statement date (inclusive).
function getCardCycleRange(dateObj, statementDay) {
    const y = dateObj.getFullYear(), m = dateObj.getMonth();
    const thisMonthStmt = dayInMonth(y, m, statementDay);
    const end = dateObj.getDate() <= thisMonthStmt.getDate()
        ? thisMonthStmt
        : dayInMonth(y, m + 1, statementDay);
    const prevStmt = dayInMonth(end.getFullYear(), end.getMonth() - 1, statementDay);
    const start = new Date(prevStmt.getFullYear(), prevStmt.getMonth(), prevStmt.getDate() + 1);
    return { start, end };
}

// Payment due date for the statement covering dateObj: the first
// `dueDay` strictly after that statement date.
function getCardDueDate(dateObj, cardName, profile = userProfile) {
    const det = getCardDetails(cardName, profile);
    if (!det || !isValidDayOfMonth(det.statementDay) || !isValidDayOfMonth(det.dueDay)) return null;
    const { end } = getCardCycleRange(dateObj, Number(det.statementDay));
    const sameMonth = dayInMonth(end.getFullYear(), end.getMonth(), Number(det.dueDay));
    return sameMonth > end ? sameMonth : dayInMonth(end.getFullYear(), end.getMonth() + 1, Number(det.dueDay));
}

function formatMonthDay(d) {
    return `${d.toLocaleString('en', { month: 'short' })} ${d.getDate()}`;
}

function ordinalDay(n) {
    const v = Number(n);
    const s = (v % 100 >= 11 && v % 100 <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[v % 10] || 'th');
    return v + s;
}

// "Billing Cycle: Feb 16 - Mar 15 · Due Apr 3" (due part only when known)
function describeBillingCycle(dateObj, cardName, profile = userProfile) {
    let text = 'Billing Cycle: ' + getBillingCycle(dateObj, cardName, profile);
    const due = getCardDueDate(dateObj, cardName, profile);
    if (due) text += ' · Due ' + formatMonthDay(due);
    return text;
}

// Validate the "Add payment method" form. `editingName` is set when
// editing an existing card (its name is fixed, so it skips the
// duplicate check). Returns { ok, errors: {field: msg}, value }.
function validatePaymentMethodInput(input, profile = userProfile, editingName = null) {
    const errors = {};
    const type = PAYMENT_METHOD_TYPES.includes(input?.type) ? input.type : 'Other';
    const isCard = type === 'Credit card';
    const name = String(input?.name ?? '').trim().replace(/\s+/g, ' ');
    const lower = name.toLowerCase();
    const cards = getCardNames(profile);
    const methods = (profile && profile.paymentMethods) || [];

    if (!name) errors.name = isCard ? 'Enter the card name' : 'Enter a name';
    else if (name.length > 40) errors.name = 'Keep the name under 40 characters';
    else if (/^cc\s*-/i.test(name)) errors.name = 'Name can’t start with "CC -"';
    else if (/[<>"`\\]/.test(name)) errors.name = 'Avoid < > " ` and \\ in the name';
    else if (!isCard && lower === 'credit card') errors.name = 'Pick "Credit card" as the type to add a card';
    else if (isCard && lower === 'credit card') errors.name = 'Give the card its own name, e.g. HDFC Millennia';
    else if (isCard && lower !== String(editingName || '').toLowerCase()
        && cards.some(c => c.toLowerCase() === lower)) errors.name = 'You already have a card with this name';
    else if (!isCard && methods.some(p => p.toLowerCase() === lower)) errors.name = 'This payment method already exists';

    const value = { type, name };
    if (isCard) {
        const sd = String(input?.statementDay ?? '').trim();
        const dd = String(input?.dueDay ?? '').trim();
        const last4 = String(input?.last4 ?? '').trim();
        if (!isValidDayOfMonth(sd)) errors.statementDay = 'Pick the statement date';
        if (!isValidDayOfMonth(dd)) errors.dueDay = 'Pick the payment due date';
        if (last4 && !/^\d{4}$/.test(last4)) errors.last4 = 'Enter exactly 4 digits';
        else if (last4) {
            const clash = ((profile && profile.cardDetails) || []).find(c =>
                c && c.last4 === last4 && String(c.name).toLowerCase() !== String(editingName || '').toLowerCase());
            if (clash) errors.last4 = `${clash.name} already ends in ${last4}`;
        }
        value.statementDay = Number(sd);
        value.dueDay = Number(dd);
        value.last4 = last4;
    }
    return { ok: Object.keys(errors).length === 0, errors, value };
}

// Pure: the Firestore patch that adds (or, with editingName, updates)
// a payment method. Never mutates `profile`.
function buildPaymentMethodPatch(profile, value, editingName = null) {
    const paymentMethods = [...((profile && profile.paymentMethods) || DEFAULT_PAYMENTS)];
    const creditCards = [...getCardNames(profile)];
    let cardDetails = [...((profile && profile.cardDetails) || [])];
    if (value.type === 'Credit card') {
        const name = editingName
            ? (creditCards.find(c => c.toLowerCase() === editingName.toLowerCase()) || value.name)
            : value.name;
        if (!creditCards.some(c => c.toLowerCase() === name.toLowerCase())) creditCards.push(name);
        cardDetails = cardDetails.filter(c => c && String(c.name).toLowerCase() !== name.toLowerCase());
        cardDetails.push({ name, statementDay: value.statementDay, dueDay: value.dueDay, last4: value.last4 || '' });
        if (!paymentMethods.some(p => p.toLowerCase() === 'credit card')) paymentMethods.push('Credit card');
    } else {
        paymentMethods.push(value.name);
    }
    return { paymentMethods, creditCards, cardDetails };
}

// Pure: the patch that removes a method ('method') or card ('card').
// Removing the last card also removes the generic "Credit card" option.
// Returns { error } instead when it would leave no way to pay.
function buildRemovePaymentPatch(profile, kind, name) {
    const lower = String(name).toLowerCase();
    let paymentMethods = [...((profile && profile.paymentMethods) || DEFAULT_PAYMENTS)];
    let creditCards = [...getCardNames(profile)];
    let cardDetails = [...((profile && profile.cardDetails) || [])];
    if (kind === 'card') {
        creditCards = creditCards.filter(c => c.toLowerCase() !== lower);
        cardDetails = cardDetails.filter(c => c && String(c.name).toLowerCase() !== lower);
        if (creditCards.length === 0) paymentMethods = paymentMethods.filter(p => p.toLowerCase() !== 'credit card');
    } else {
        paymentMethods = paymentMethods.filter(p => p.toLowerCase() !== lower);
    }
    if (paymentMethods.length === 0) return { error: 'Keep at least one payment method' };
    return { paymentMethods, creditCards, cardDetails };
}

// Find the user's card from masked card digits in an SMS / bank alert:
// "XX1234", "**1234", "xxxx-xxxx-xxxx-1234", "ending 1234",
// "ending in 1234", "ends with 1234", "Card 1234", "Card x1234",
// "card no. XX1234". Bare numbers ("Rs 1234", "OTP 1234") never match.
function findCardByLast4(text, profile = userProfile) {
    if (!text || !profile || !Array.isArray(profile.cardDetails)) return null;
    const cards = profile.cardDetails.filter(c => c && /^\d{4}$/.test(c.last4 || ''));
    if (!cards.length) return null;
    const re = /(?:[x*•]{2,}[\s-]?|\bend(?:s|ing)?\s+(?:in\s+|with\s+)?|\bcard\s+(?:(?:no\.?|number|#)\s*:?\s*)?[x*•]*[\s-]?)(\d{4})(?!\d)/gi;
    let m;
    while ((m = re.exec(String(text)))) {
        const hit = cards.find(c => c.last4 === m[1]);
        if (hit) return hit.name;
    }
    return null;
}

// Card digits in the source text are authoritative over the LLM's guess.
// Single result: always use the matched card. Several results: only
// re-point items the model already put on a credit card.
function applyCardLast4Match(parsed, text, profile = userProfile) {
    const card = findCardByLast4(text, profile);
    if (!card || parsed == null) return parsed;
    const pm = 'CC - ' + card;
    if (!Array.isArray(parsed)) return { ...parsed, paymentMethod: pm };
    return parsed.map(it => {
        const cur = String(it?.paymentMethod || '').toLowerCase();
        return (cur === 'credit card' || cur.startsWith('cc')) ? { ...it, paymentMethod: pm } : it;
    });
}

function getBillingCycle(dateObj, cardName, profile = userProfile) {
    const det = cardName ? getCardDetails(cardName, profile) : null;
    if (det && isValidDayOfMonth(det.statementDay)) {
        const { start, end } = getCardCycleRange(dateObj, Number(det.statementDay));
        return `${formatMonthDay(start)} - ${formatMonthDay(end)}`;
    }
    // Legacy cycle for cards without a statement day (kept as-is).
    const startMonth = dateObj.getMonth() - (dateObj.getDate() < 16 ? 1 : 0);
    const start = new Date(dateObj.getFullYear(), startMonth, 25);
    const end = new Date(dateObj.getFullYear(), startMonth + 1, 25);
    return `${formatMonthDay(start)} - ${formatMonthDay(end)}`;
}

/* ═══════════════════════════════════════════════════
   AUTO-CATEGORIZATION (keyword match, instant)
   ═══════════════════════════════════════════════════ */
const CATEGORY_KEYWORDS = {
    'Auto/Cab': ['uber', 'ola', 'cab', 'auto', 'taxi', 'ride', 'rapido', 'lyft'],
    'Eating out': ['zomato', 'swiggy', 'restaurant', 'cafe', 'coffee', 'chai', 'dinner', 'lunch', 'breakfast', 'biryani', 'pizza', 'burger', 'dominos', 'starbucks', 'mcd', 'kfc', 'dine'],
    'Groceries': ['bigbasket', 'blinkit', 'zepto', 'grocery', 'vegetables', 'fruits', 'milk', 'supermarket', 'dmart', 'more', 'reliance fresh'],
    'Public transport': ['metro', 'bus', 'train', 'namma', 'bmtc', 'irctc', 'ticket'],
    'Bike': ['petrol', 'fuel', 'servicing', 'helmet', 'tyre'],
    'Rent/Maintenance': ['rent', 'maintenance', 'society', 'hoa'],
    'Electricity': ['electricity', 'bescom', 'power bill'],
    'Internet': ['wifi', 'broadband', 'jio', 'airtel', 'internet', 'bsnl'],
    'Phone': ['recharge', 'mobile', 'phone bill'],
    'Medical expenses': ['pharmacy', 'medicine', 'doctor', 'hospital', 'clinic', 'apollo', 'medplus', '1mg', 'pharmeasy'],
    'Entertainment': ['netflix', 'spotify', 'prime', 'hotstar', 'subscription', 'youtube'],
    'Cinema': ['movie', 'cinema', 'pvr', 'inox', 'film', 'imax'],
    'Clothes': ['clothes', 'shirt', 'shoes', 'amazon fashion', 'myntra', 'ajio', 'shopping'],
    'Flights': ['flight', 'airline', 'indigo', 'spicejet', 'air india', 'vistara', 'goair', 'airport'],
    'Travel': ['hotel', 'hostel', 'airbnb', 'oyo', 'booking', 'resort', 'trip'],
    'Education': ['course', 'book', 'udemy', 'coursera', 'class', 'tuition'],
    'Gift': ['gift', 'present', 'birthday', 'anniversary'],
    'Investment': ['invest', 'mutual fund', 'sip', 'stock', 'zerodha', 'groww'],
    'Insurance': ['insurance', 'premium', 'lic', 'policy'],
    'Liquor': ['beer', 'wine', 'whiskey', 'liquor', 'bar', 'pub', 'brewery'],
    'Party': ['party', 'celebration', 'event'],
    'Games/Sports': ['gym', 'sport', 'badminton', 'cricket', 'football', 'game', 'decathlon'],
    'Household supplies': ['cleaning', 'detergent', 'mop', 'broom', 'tissue', 'toiletries'],
    'Furniture': ['furniture', 'ikea', 'chair', 'desk', 'table', 'shelf', 'mattress'],
    'Services': ['haircut', 'salon', 'laundry', 'dry clean', 'plumber', 'electrician', 'repair'],
    'Gas': ['gas', 'cylinder', 'lpg', 'indane', 'bharat gas', 'hp gas'],
};

// Whole-word keyword match (Unicode-aware, cached) so short keywords like
// 'bar', 'gas', 'bus' or 'more' don't fire inside 'barber', 'vegas',
// 'business' or 'moreover'. Works for Latin and Indic scripts alike.
const _kwRegexCache = new Map();
function keywordRegex(kw) {
    let re = _kwRegexCache.get(kw);
    if (!re) {
        const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        re = new RegExp(`(?:^|[^\\p{L}\\p{N}])${esc}(?:[^\\p{L}\\p{N}]|$)`, 'iu');
        _kwRegexCache.set(kw, re);
    }
    return re;
}

const LEARN_THRESHOLD = 2; // corrections before a word counts as a keyword
let effectiveCategoryKeywords = {};

function autoCategory(name) {
    const lower = name.toLowerCase();
    for (const [cat, kws] of Object.entries(effectiveCategoryKeywords)) {
        if (kws.some(kw => keywordRegex(kw).test(lower))) return cat;
    }
    return ragCategoryVote(name);
}

function rebuildEffectiveKeywords() {
    effectiveCategoryKeywords = Object.fromEntries(Object.entries(CATEGORY_KEYWORDS).map(([cat, kws]) => [cat, [...kws]]));
    for (const [word, catCounts] of Object.entries(userProfile?.learnedKeywords || {})) {
        for (const [cat, count] of Object.entries(catCounts)) {
            if (count < LEARN_THRESHOLD) continue;
            const kws = effectiveCategoryKeywords[cat] ??= [];
            if (!kws.includes(word)) kws.push(word);
        }
    }
}

const STOP_WORDS = new Set(['at', 'for', 'the', 'a', 'an', 'in', 'on', 'of', 'to', 'and', 'or', 'from', 'with', 'by', 'my', 'is', 'was', 'it']);
function extractKeywords(name) {
    return name.toLowerCase().split(/\s+/)
        .filter(w => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
}

function logManualCategory(expenseName, chosenCategory) {
    if (!userProfile || !chosenCategory) return;
    const words = extractKeywords(expenseName);
    if (words.length === 0) return;
    const learned = userProfile.learnedKeywords ??= {};
    for (const word of words) {
        const counts = learned[word] ??= {};
        counts[chosenCategory] = (counts[chosenCategory] || 0) + 1;
    }
    rebuildEffectiveKeywords();
    saveProfileFieldSoon('learnedKeywords');
}

// Saves one field of users/{uid} shortly after its last change.
const _fieldSaveTimers = {};
function saveProfileFieldSoon(field) {
    clearTimeout(_fieldSaveTimers[field]);
    _fieldSaveTimers[field] = setTimeout(() => {
        if (!currentUser || !userProfile) return;
        noteWrite();
        persistProfileUpdate({ [field]: userProfile[field] || {} })
            .catch(err => console.warn(`[Profile] ${field} not saved:`, err.message));
    }, 400);
}

/* ═══════════════════════════════════════════════════
   RAG PIPELINE — retrieves the user's past similar
   expenses to (a) classify locally without an LLM
   call when confident, and (b) inject few-shot
   examples into LLM parse prompts for text / voice /
   image inputs. Grows autonomously: every add / edit
   / delete rebuilds the index, and user corrections
   get a weight boost, so accuracy compounds with use.
   ═══════════════════════════════════════════════════ */
const RAG_CONFIG = {
    topK: 5,                    // few-shot examples injected into LLM prompt
    classifyK: 8,               // neighbours consulted for local category vote
    minScore: 0.15,             // similarity floor for any retrieval
    confidentMargin: 0.55,      // top-category vote share to auto-classify
    ngramSize: 3,               // char n-gram length (works for Latin + Indic)
    recencyHalfLifeDays: 120,   // decay old examples
    correctionBoost: 1.3,       // user-edited docs weigh more
};

const ageWeight = (date, now) => date ? Math.exp(-Math.max(0, (now - date.getTime()) / 86400000) / RAG_CONFIG.recencyHalfLifeDays) : 1;

function countTokens(tokens) {
    const counts = new Map();
    for (const t of tokens) counts.set(t, (counts.get(t) || 0) + 1);
    return counts;
}

let _ragIndex = null;
// Per-category payment frequency, recency-decayed. Built in the same pass as
// the RAG index so suggestion lookup is O(1) and there is no extra walk over
// allExpenses — index build remains the only O(n) work, no matter the volume.
// Shape: { [category]: { methods: Map<paymentMethod, weight>, topMethod, topWeight } }
let _categoryPaymentStats = null;

function ragTokenize(text) {
    const s = (text || '').toString().toLowerCase().normalize('NFKC');
    if (!s) return [];
    const words = s.split(/[^\p{L}\p{N}]+/u).filter(w => w && w.length >= 2);
    const grams = [];
    const n = RAG_CONFIG.ngramSize;
    for (const chunk of s.replace(/[^\p{L}\p{N}]+/gu, ' ').split(/\s+/)) {
        if (chunk.length < n) continue;
        for (let i = 0; i <= chunk.length - n; i++) {
            grams.push('#' + chunk.substring(i, i + n));
        }
    }
    return [...words, ...grams];
}

function buildRagIndex() {
    const docs = [];
    const df = new Map();
    const payStats = {};
    const now = Date.now();
    for (const e of allExpenses) {
        if (!e.expenseName || !e.category) continue;
        const tokens = ragTokenize(e.expenseName);
        if (tokens.length === 0) continue;
        const tf = countTokens(tokens);
        for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
        docs.push({
            id: e.id,
            name: e.expenseName,
            category: e.category,
            paymentMethod: e.paymentMethod,
            date: e.date,
            tf,
            norm: Math.sqrt(tokens.length),
            corrected: !!e.manuallyCategorized,
        });
        if (e.paymentMethod) {
            let w = ageWeight(e.date, now);
            if (e.manuallyCategorized) w *= RAG_CONFIG.correctionBoost;
            const bucket = payStats[e.category] ??= { methods: new Map(), topMethod: null, topWeight: 0 };
            const next = (bucket.methods.get(e.paymentMethod) || 0) + w;
            bucket.methods.set(e.paymentMethod, next);
            if (next > bucket.topWeight) {
                bucket.topMethod = e.paymentMethod;
                bucket.topWeight = next;
            }
        }
    }
    _ragIndex = { docs, df };
    _categoryPaymentStats = payStats;
}

// O(1) lookup against the precomputed map.
// Returns { method, card } or null. `method` is the value to set in the
// #expPayment select; `card` is the credit-card name when applicable.
function suggestPaymentForCategory(category) {
    const top = _categoryPaymentStats?.[category]?.topMethod;
    if (!top) return null;
    const card = cardOf(top);
    return card ? { method: 'Credit card', card } : { method: top, card: null };
}

// Tracks whether the user has manually touched the payment field in this
// form session. If true, category-driven suggestions stop overriding it.
let _paymentUserSet = false;

function applyPaymentSuggestion() {
    if (_paymentUserSet) return;
    const paySelect = document.getElementById('expPayment');
    const sug = suggestPaymentForCategory(document.getElementById('expCategory').value);
    if (!sug || !Array.from(paySelect.options).some(o => o.value === sug.method)) return;
    paySelect.value = sug.method;
    if (sug.card && checkCard('', sug.card)) saveLastSelectedCard(sug.card);
    updateBillingInfo();
}

function ragRetrieve(query, k) {
    if (!_ragIndex || _ragIndex.docs.length === 0) return [];
    const N = _ragIndex.docs.length;
    const qTokens = ragTokenize(query);
    if (qTokens.length === 0) return [];
    const qtf = countTokens(qTokens);
    const qnorm = Math.sqrt(qTokens.length);
    const now = Date.now();

    const scored = [];
    for (const d of _ragIndex.docs) {
        let dot = 0;
        for (const [t, q] of qtf) {
            const dtf = d.tf.get(t);
            if (!dtf) continue;
            const df = _ragIndex.df.get(t) || 1;
            const idf = Math.log(1 + N / df);
            dot += q * dtf * idf * idf;
        }
        if (dot === 0) continue;
        let score = dot / (qnorm * d.norm + 1e-6) * ageWeight(d.date, now);
        if (d.corrected) score *= RAG_CONFIG.correctionBoost;
        scored.push({ doc: d, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, k).filter(s => s.score >= RAG_CONFIG.minScore);
}

function ragCategoryVote(query) {
    const hits = ragRetrieve(query, RAG_CONFIG.classifyK);
    if (hits.length === 0) return null;
    const tally = {};
    let total = 0;
    for (const { doc, score } of hits) {
        tally[doc.category] = (tally[doc.category] || 0) + score;
        total += score;
    }
    const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
    if (!sorted.length || total === 0) return null;
    const [topCat, topScore] = sorted[0];
    const userCats = userProfile?.categories;
    if (userCats && userCats.length && !userCats.includes(topCat)) return null;
    return (topScore / total) >= RAG_CONFIG.confidentMargin ? topCat : null;
}

const ragExamples = docs => docs.map(d => `- "${d.name}" → category: ${d.category}, payment: ${d.paymentMethod || 'Cash'}`).join('\n');

function ragBuildFewShot(query) {
    const uniq = new Map(); // same name and category once, best match first
    for (const { doc } of ragRetrieve(query, RAG_CONFIG.topK)) {
        const key = doc.name.toLowerCase() + '|' + doc.category;
        if (!uniq.has(key)) uniq.set(key, doc);
    }
    if (uniq.size === 0) return '';
    return `\n\nPREVIOUS SIMILAR EXPENSES FROM THIS USER (follow the same category and payment conventions when the new expense looks similar):\n${ragExamples([...uniq.values()])}`;
}

function ragBuildRecentContext(limit = 10) {
    if (!_ragIndex || _ragIndex.docs.length === 0) return '';
    const recent = [..._ragIndex.docs].sort((a, b) => (b.date || 0) - (a.date || 0)).slice(0, limit);
    return `\n\nUSER'S RECENT EXPENSE PATTERNS (for context — match category/payment style):\n${ragExamples(recent)}`;
}

/* ═══════════════════════════════════════════════════
   SIGNED IN / OUT → which screen shows
   ═══════════════════════════════════════════════════ */
const SCREENS = { mainApp: 'block', onboardingScreen: 'block', capScreen: 'flex' };

// Shows one of the screens above, or none of them.
function showScreen(id) {
    for (const [screen, display] of Object.entries(SCREENS)) {
        document.getElementById(screen).style.display = screen === id ? display : 'none';
    }
}

onSignInChange(async user => {
    currentUser = user;
    userProfile = null;
    showScreen(null);
    document.getElementById('userMenu').style.display = user ? 'flex' : 'none';
    if (!user) {
        allExpenses = [];
        _sync = null;
        chatHistory = [];
        document.getElementById('chatMessages').innerHTML = '';
        document.getElementById('recentList').innerHTML = '';
        logFilters = emptyLogFilters();
        return;
    }
    document.getElementById('userAvatar').src = user.photoURL || '';

    try {
        const profileDoc = await userDoc(user.uid).get(readOptions());
        if (profileDoc.exists) {
            openApp(profileDoc.data());
        } else if (await hasUserSlot(MAX_USERS)) {
            initOnboarding();
            showScreen('onboardingScreen');
        } else {
            showScreen('capScreen');
        }
    } catch (err) {
        toast('Error loading profile: ' + err.message, 'error');
        console.error(err);
    }
});

// Offline: skip the network round-trip and read Firestore's cache at once.
const readOptions = () => navigator.onLine ? {} : { source: 'cache' };

function openApp(profile) {
    userProfile = profile;
    rebuildEffectiveKeywords();
    applyUserProfile();
    showScreen('mainApp');
    document.getElementById('filterMonth').value = document.getElementById('filterYear').value = '';
    document.getElementById('expDate').value = getLastUsedDate() || localYmd();
    updateBillingInfo();
    renderSuggestionsBanner();
    loadExpenses();
    checkIncomingShare();
}

function signOut() {
    closeProfileSheet();
    auth.signOut();
}

/* ═══════════════════════════════════════════════════
   PROFILE SHEET — opened from the avatar: identity,
   payment methods (add / edit card details / remove), sign out
   ═══════════════════════════════════════════════════ */
let _pmEditingCard = null; // name of the card being edited, null when adding

function openProfileSheet() {
    closePaymentMethodForm();
    renderProfileSheet();
    document.getElementById('profileSheet').classList.add('show');
    document.body.style.overflow = 'hidden';
}

function closeProfileSheet() {
    const el = document.getElementById('profileSheet');
    if (!el || !el.classList.contains('show')) return;
    el.classList.remove('show');
    document.body.style.overflow = '';
}

// "•• 1234 · Statement 15th · Due 3rd", or a prompt when details are missing.
function cardMetaHtml(d) {
    if (!d || !isValidDayOfMonth(d.statementDay)) return '<span class="pm-missing">Add statement &amp; due dates</span>';
    return [d.last4 ? '•• ' + esc(d.last4) : '', 'Statement ' + ordinalDay(d.statementDay),
        isValidDayOfMonth(d.dueDay) ? 'Due ' + ordinalDay(d.dueDay) : ''].filter(Boolean).join(' · ');
}

function getOtherPaymentMethods(profile = userProfile) {
    return ((profile && profile.paymentMethods) || DEFAULT_PAYMENTS).filter(p => p.toLowerCase() !== 'credit card');
}

function renderProfileSheet() {
    const u = currentUser || {};
    const avatar = document.getElementById('profileAvatar');
    avatar.src = u.photoURL || '';
    avatar.style.display = u.photoURL ? '' : 'none';
    document.getElementById('profileName').textContent = u.displayName || 'Signed in';
    document.getElementById('profileEmail').textContent = u.email || '';

    const section = document.getElementById('profilePaymentSection');
    if (!userProfile) { section.style.display = 'none'; return; }
    section.style.display = '';

    const cards = getCardNames();
    const others = getOtherPaymentMethods();
    const cardRows = cards.map((c, i) => {
        const meta = cardMetaHtml(getCardDetails(c));
        return `<div class="pm-row" data-card="${esc(c)}">
            <span aria-hidden="true">💳</span>
            <div class="pm-main"><div class="pm-name">${esc(c)}</div><div class="pm-meta">${meta}</div></div>
            <button class="pm-action" onclick="editProfileCard(${i})" aria-label="Edit ${esc(c)}">Edit</button>
            <button class="pm-action pm-remove" onclick="removeProfilePaymentMethod('card', ${i})" aria-label="Remove ${esc(c)}">✕</button>
        </div>`;
    }).join('');
    const otherRows = others.map((m, i) => `<div class="pm-row" data-method="${esc(m)}">
            <div class="pm-main"><div class="pm-name">${esc(m)}</div></div>
            <button class="pm-action pm-remove" onclick="removeProfilePaymentMethod('method', ${i})" aria-label="Remove ${esc(m)}">✕</button>
        </div>`).join('');
    document.getElementById('profilePaymentList').innerHTML =
        `<div class="pm-group-label">Credit cards</div>` +
        (cardRows || '<div class="pm-empty">No credit cards yet</div>') +
        `<div class="pm-group-label">Other methods</div>` +
        (otherRows || '<div class="pm-empty">None</div>');
}

function fillDaySelect(sel, value) {
    if (!sel.dataset.filled) {
        let html = '<option value="">Select day</option>';
        for (let d = 1; d <= 31; d++) html += `<option value="${d}">${ordinalDay(d)}</option>`;
        sel.innerHTML = html;
        sel.dataset.filled = '1';
    }
    sel.value = value ? String(value) : '';
}

function setPmFormFields({ type = 'Credit card', name = '', statementDay = '', dueDay = '', last4 = '', locked = false } = {}) {
    const typeSel = document.getElementById('pmType');
    if (!typeSel.dataset.filled) {
        typeSel.innerHTML = PAYMENT_METHOD_TYPES.map(t => `<option value="${t}">${t}</option>`).join('');
        typeSel.dataset.filled = '1';
    }
    typeSel.value = type;
    typeSel.disabled = locked;
    const nameEl = document.getElementById('pmName');
    nameEl.value = name;
    nameEl.readOnly = locked;
    fillDaySelect(document.getElementById('pmStatementDay'), statementDay);
    fillDaySelect(document.getElementById('pmDueDay'), dueDay);
    document.getElementById('pmLast4').value = last4 || '';
    showPmErrors({});
    updatePmFormType();
}

// Focuses a field once its form has appeared, unless the user got to another one first.
function focusSoon(id) {
    const before = document.activeElement;
    setTimeout(() => { if (document.activeElement === before) document.getElementById(id).focus(); }, 80);
}

function openPaymentMethodForm() {
    _pmEditingCard = null;
    document.getElementById('pmFormTitle').textContent = 'New payment method';
    setPmFormFields();
    document.getElementById('pmForm').style.display = 'block';
    document.getElementById('profileAddPmBtn').style.display = 'none';
    focusSoon('pmName');
}

function editProfileCard(i) {
    const name = getCardNames()[i];
    if (!name) return;
    const d = getCardDetails(name) || {};
    _pmEditingCard = name;
    document.getElementById('pmFormTitle').textContent = 'Edit ' + name;
    setPmFormFields({ type: 'Credit card', name, statementDay: d.statementDay, dueDay: d.dueDay, last4: d.last4, locked: true });
    document.getElementById('pmForm').style.display = 'block';
    document.getElementById('profileAddPmBtn').style.display = 'none';
    focusSoon('pmStatementDay');
}

function closePaymentMethodForm() {
    _pmEditingCard = null;
    const form = document.getElementById('pmForm');
    if (form) form.style.display = 'none';
    const add = document.getElementById('profileAddPmBtn');
    if (add) add.style.display = '';
    showPmErrors({});
}

function updatePmFormType() {
    const isCard = document.getElementById('pmType').value === 'Credit card';
    document.getElementById('pmCardFields').style.display = isCard ? '' : 'none';
    document.getElementById('pmNameLabel').textContent = isCard ? 'Card name' : 'Name';
    document.getElementById('pmName').placeholder = isCard ? 'e.g. HDFC Millennia' : 'e.g. PhonePe UPI';
}

function readPmForm() {
    return {
        type: document.getElementById('pmType').value,
        name: document.getElementById('pmName').value,
        statementDay: document.getElementById('pmStatementDay').value,
        dueDay: document.getElementById('pmDueDay').value,
        last4: document.getElementById('pmLast4').value,
    };
}

const PM_FIELD_IDS = { name: 'pmName', statementDay: 'pmStatementDay', dueDay: 'pmDueDay', last4: 'pmLast4' };
function showFieldErrors(errors, fieldIds, errPrefix) {
    for (const [field, id] of Object.entries(fieldIds)) {
        const msg = (errors && errors[field]) || '';
        const errEl = document.getElementById(errPrefix + field);
        if (errEl) errEl.textContent = msg;
        const input = document.getElementById(id);
        if (input) input.classList.toggle('invalid', !!msg);
    }
}
function showPmErrors(errors) { showFieldErrors(errors, PM_FIELD_IDS, 'pmErr-'); }

// Writes only the payment fields of users/{uid}. Separate function so
// tests can stub the network write.
function persistProfileUpdate(patch) {
    return userDoc(currentUser.uid).update(patch);
}

// Optimistic: update local state + UI now, write in the background
// (offline writes stay queued by Firestore), roll back on a real error.
function commitProfilePatch(patch, successMsg) {
    const { paymentMethods, creditCards, cardDetails } = userProfile;
    const apply = values => {
        Object.assign(userProfile, values);
        applyUserProfile();
        updateBillingInfo();
        updateBillingInfo('edit');
        renderProfileSheet();
    };
    apply(patch);
    toast(successMsg, 'success');
    noteWrite();
    let write;
    try { write = Promise.resolve(persistProfileUpdate(patch)); }
    catch (err) { write = Promise.reject(err); }
    return write.then(() => true, err => {
        apply({ paymentMethods, creditCards, cardDetails });
        toast('Couldn’t save: ' + (err && err.message || err), 'error');
        console.error(err);
        return false;
    });
}

// Returns a promise of true/false once the write settles, or false at
// once if the form doesn't validate.
function saveProfilePaymentMethod() {
    if (!userProfile) return Promise.resolve(false);
    const res = validatePaymentMethodInput(readPmForm(), userProfile, _pmEditingCard);
    showPmErrors(res.errors);
    if (!res.ok) {
        const first = Object.keys(res.errors)[0];
        document.getElementById(PM_FIELD_IDS[first])?.focus();
        return Promise.resolve(false);
    }
    const editing = _pmEditingCard;
    const patch = buildPaymentMethodPatch(userProfile, res.value, editing);
    closePaymentMethodForm();
    return commitProfilePatch(patch, editing ? `${editing} updated` : `${res.value.name} added`);
}

function removeProfilePaymentMethod(kind, i) {
    if (!userProfile) return Promise.resolve(false);
    const name = kind === 'card' ? getCardNames()[i] : getOtherPaymentMethods()[i];
    if (!name) return Promise.resolve(false);
    const patch = buildRemovePaymentPatch(userProfile, kind, name);
    if (patch.error) { toast(patch.error, 'error'); return Promise.resolve(false); }
    if (!confirm(`Remove ${name}? Expenses already logged with it stay as they are.`)) return Promise.resolve(false);
    if (_pmEditingCard && _pmEditingCard.toLowerCase() === name.toLowerCase()) closePaymentMethodForm();
    return commitProfilePatch(patch, `${name} removed`);
}

/* ═══════════════════════════════════════════════════
   ONBOARDING
   ═══════════════════════════════════════════════════ */
let onboardCards = []; // [{ name, statementDay, dueDay, last4 }]
let onboardThemeMap = {};

function initOnboarding() {
    const chips = names => names.map(name => `<span class="chip" onclick="toggleChip(this)">${esc(name)}</span>`).join('');
    document.getElementById('onboardPayments').innerHTML = chips(DEFAULT_PAYMENTS);
    document.getElementById('onboardCategories').innerHTML = chips(DEFAULT_CATEGORIES);
    onboardCards = [];
    resetOnboardCardForm();
    renderOnboardCards();
    onboardThemeMap = structuredClone(DEFAULT_THEMES);
    renderOnboardThemes();
    updateCCVisibility();
}

function toggleChip(chip) {
    chip.classList.toggle('selected');
    updateCCVisibility();
    renderOnboardThemes();
}

const usesCreditCards = payments => payments.some(p => p.toLowerCase().includes('credit card'));

function updateCCVisibility() {
    const show = usesCreditCards(getSelectedChips('onboardPayments'));
    document.getElementById('onboardCCSection').style.display = show ? 'block' : 'none';
}

function addCustomChip(gridId, inputId) {
    const input = document.getElementById(inputId);
    const val = input.value.trim().replace(/\s+/g, ' ');
    if (!val) return;
    if (/[<>"`\\]/.test(val)) { toast('Avoid < > " ` and \\ in names', 'error'); return; }
    const grid = document.getElementById(gridId);
    if ([...grid.querySelectorAll('.chip')].some(c => c.textContent.toLowerCase() === val.toLowerCase())) {
        toast('Already exists', ''); return;
    }
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = val;
    chip.onclick = () => toggleChip(chip);
    grid.appendChild(chip);
    toggleChip(chip); // a name typed in is a name chosen
    input.value = '';
}

// Onboarding card form: same fields and rules as Profile → Add payment method.
const OB_FIELD_IDS = { name: 'customCCInput', statementDay: 'onboardCCStatement', dueDay: 'onboardCCDue', last4: 'onboardCCLast4' };

function resetOnboardCardForm() {
    document.getElementById('customCCInput').value = '';
    fillDaySelect(document.getElementById('onboardCCStatement'), '');
    fillDaySelect(document.getElementById('onboardCCDue'), '');
    document.getElementById('onboardCCLast4').value = '';
    showFieldErrors({}, OB_FIELD_IDS, 'obErr-');
}

function onboardCardFormTouched() {
    return Object.values(OB_FIELD_IDS).some(id => String(document.getElementById(id).value || '').trim() !== '');
}

// Returns true when a card was added.
function addOnboardCard() {
    const res = validatePaymentMethodInput({
        type: 'Credit card',
        name: document.getElementById('customCCInput').value,
        statementDay: document.getElementById('onboardCCStatement').value,
        dueDay: document.getElementById('onboardCCDue').value,
        last4: document.getElementById('onboardCCLast4').value,
    }, { paymentMethods: [], creditCards: onboardCards.map(c => c.name), cardDetails: onboardCards });
    showFieldErrors(res.errors, OB_FIELD_IDS, 'obErr-');
    if (!res.ok) {
        document.getElementById(OB_FIELD_IDS[Object.keys(res.errors)[0]])?.focus();
        return false;
    }
    const { name, statementDay, dueDay, last4 } = res.value;
    onboardCards.push({ name, statementDay, dueDay, last4: last4 || '' });
    resetOnboardCardForm();
    renderOnboardCards();
    return true;
}

function removeOnboardCard(i) {
    if (i < 0 || i >= onboardCards.length) return;
    onboardCards.splice(i, 1);
    renderOnboardCards();
}

function renderOnboardCards() {
    document.getElementById('onboardCCNames').innerHTML = onboardCards.map((c, i) =>
        `<div class="pm-row" data-card="${esc(c.name)}">
            <span aria-hidden="true">💳</span>
            <div class="pm-main"><div class="pm-name">${esc(c.name)}</div><div class="pm-meta">${cardMetaHtml(c)}</div></div>
            <button class="pm-action pm-remove" onclick="removeOnboardCard(${i})" aria-label="Remove ${esc(c.name)}">✕</button>
        </div>`
    ).join('');
}

// Pure: payment fields for a brand-new profile.
function buildOnboardingPaymentFields(payments, cards) {
    const list = usesCreditCards(payments) ? cards : [];
    return {
        paymentMethods: [...payments],
        creditCards: list.map(c => c.name),
        cardDetails: list.map(c => ({ name: c.name, statementDay: c.statementDay, dueDay: c.dueDay, last4: c.last4 || '' })),
    };
}

function renderOnboardThemes() {
    const sel = getSelectedChips('onboardCategories');
    document.getElementById('onboardThemes').innerHTML = Object.entries(onboardThemeMap).map(([theme, cats], i) => {
        const active = cats.filter(c => sel.includes(c));
        return `<div style="margin-bottom:0.8rem;">
        <div style="display:flex;align-items:center;gap:0.4rem;margin-bottom:0.3rem;">
            <strong style="font-size:0.82rem;">${esc(theme)}</strong>
            <button class="suggestion-remove" onclick="removeTheme(${i})">✕</button>
        </div>
        <div style="font-size:0.78rem;color:var(--muted-color);">
            ${active.length > 0 ? esc(active.join(', ')) : '<em>No matching categories</em>'}
        </div>
    </div>`;
    }).join('');
}

function addCustomTheme() {
    const v = document.getElementById('customThemeInput').value.trim();
    if (!v) return;
    if (onboardThemeMap[v]) { toast('Theme exists', ''); return; }
    onboardThemeMap[v] = [];
    renderOnboardThemes();
    document.getElementById('customThemeInput').value = '';
}

function removeTheme(i) {
    delete onboardThemeMap[Object.keys(onboardThemeMap)[i]];
    renderOnboardThemes();
}

function getSelectedChips(gridId) {
    return [...document.getElementById(gridId).querySelectorAll('.chip.selected')].map(c => c.textContent);
}

async function saveOnboarding() {
    const payments = getSelectedChips('onboardPayments');
    const categories = getSelectedChips('onboardCategories');
    if (payments.length === 0) { toast('Select at least one payment method', 'error'); return; }
    if (categories.length === 0) { toast('Select at least one category', 'error'); return; }
    if (usesCreditCards(payments)) {
        // A half-typed card counts: add it, or stop and show what's missing.
        if (onboardCardFormTouched() && !addOnboardCard()) { toast('Finish the card details or clear them', 'error'); return; }
        if (onboardCards.length === 0) { toast('Add at least one credit card', 'error'); return; }
    }

    const themes = {};
    for (const [theme, cats] of Object.entries(onboardThemeMap)) {
        const chosen = cats.filter(c => categories.includes(c));
        if (chosen.length > 0) themes[theme] = chosen;
    }
    const themed = new Set(Object.values(themes).flat());
    const unthemed = categories.filter(c => !themed.has(c));
    if (unthemed.length > 0) themes['Other'] = unthemed;

    const profile = {
        displayName: currentUser.displayName || '',
        email: currentUser.email || '',
        photoURL: currentUser.photoURL || '',
        ...buildOnboardingPaymentFields(payments, onboardCards),
        categories,
        themes,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    const btn = document.getElementById('onboardSaveBtn');
    btn.disabled = true; btn.textContent = 'Saving...';
    try {
        if (await createUserDoc(currentUser.uid, profile, MAX_USERS)) {
            openApp(profile);
            toast('Setup complete!', 'success');
        } else {
            showScreen('capScreen');
        }
    } catch (err) {
        toast('Error: ' + err.message, 'error');
    } finally {
        btn.disabled = false; btn.textContent = 'Save & Start Tracking';
    }
}

/* ═══════════════════════════════════════════════════
   REMEMBERED ON THIS DEVICE — last card, last date
   ═══════════════════════════════════════════════════ */
function getLastSelectedCard() {
    try { return localStorage.getItem('lastSelectedCard') || null; } catch { return null; }
}
function saveLastSelectedCard(cardName) {
    try { localStorage.setItem('lastSelectedCard', cardName); } catch { }
}
function getLastUsedDate() {
    const last = readStored('lastUsedDate');
    return last && Date.now() - last.ts <= 5 * 60 * 1000 ? last.date : null; // older: fall back to today
}
function saveLastUsedDate(dateStr) {
    writeStored('lastUsedDate', { date: dateStr, ts: Date.now() });
}

/* ═══════════════════════════════════════════════════
   PROFILE → form choices
   ═══════════════════════════════════════════════════ */
const optionsHtml = values => values.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');

// Refills a dropdown and keeps what was chosen, if it's still there.
function fillSelect(id, values) {
    const select = document.getElementById(id);
    const chosen = select.value;
    select.innerHTML = optionsHtml(values);
    if (chosen && Array.from(select.options || []).some(o => o.value === chosen)) select.value = chosen;
}

function applyUserProfile() {
    if (!userProfile) return;
    const categories = userProfile.categories || DEFAULT_CATEGORIES;
    const payments = userProfile.paymentMethods || DEFAULT_PAYMENTS;
    const cards = getCardNames();

    fillSelect('expCategory', categories);
    fillSelect('editExpCategory', categories);
    fillSelect('expPayment', payments);
    fillSelect('editExpPayment', [...payments, ...cards.map(c => 'CC - ' + c)]);

    // A remembered card that has since been removed must not leave every radio unchecked.
    const lastCard = getLastSelectedCard();
    const checked = cards.includes(lastCard) ? lastCard : cards[0];
    for (const form of FORMS) {
        formEl(form, 'cardPickerRadios').innerHTML = cards.map(card =>
            `<label style="display:flex;align-items:center;gap:0.35rem;cursor:pointer;font-size:0.88rem;text-transform:none;">
        <input type="radio" name="${cardRadioName(form)}" value="${esc(card)}" style="accent-color:var(--accent-color);" ${card === checked ? 'checked' : ''} onchange="saveLastSelectedCard(this.value); updateBillingInfo('${form}');"> ${esc(card)}
    </label>`).join('');
    }

    document.getElementById('themeLegend').innerHTML = Object.entries(getThemes())
        .map(([theme, cats]) => `<strong>${esc(theme)}:</strong> ${esc(cats.join(', '))}`).join('<br><br>');
}

/* ═══════════════════════════════════════════════════
   EXPENSES — load, change
   ═══════════════════════════════════════════════════ */
function getCollection() {
    return userDoc(currentUser.uid).collection('expenses');
}

const asDate = v => v?.toDate ? v.toDate() : new Date(v);

/* Opening the app reads the expenses kept on this device, then asks the server
   only for the months that another device changed. The user's document counts
   the changes to each month (expenseRevs: { '2026-12': 14 }) and this device
   remembers the counts it has, so an ordinary open costs one read, not one per
   expense. Months are in UTC: the same on every device, wherever it is. */
const RELOAD_ALL_AFTER = 7 * 24 * 60 * 60 * 1000; // in case something was missed
const utcMonth = date => date.toISOString().slice(0, 7);
let _sync = null; // { uid, revs, loadedAt, ready }; ready once everything has been fetched

function rememberSync() {
    if (_sync?.ready) writeStored('expenseSync', { ..._sync, count: allExpenses.length });
}

// The months to fetch again, or null for everything.
function monthsToFetch(kept, uid, revs, cachedDocs) {
    const intact = kept && kept.uid === uid && kept.count === cachedDocs.length
        && Date.now() - kept.loadedAt < RELOAD_ALL_AFTER
        && cachedDocs.every(d => d.data().date?.toDate); // a month query can't find a date kept as text
    if (!intact) return null;
    return Object.keys({ ...kept.revs, ...revs }).filter(month => kept.revs[month] !== revs[month]);
}

function fetchMonth(month) {
    const [year, number] = month.split('-').map(Number);
    return getCollection()
        .where('date', '>=', new Date(Date.UTC(year, number - 1, 1)))
        .where('date', '<', new Date(Date.UTC(year, number, 1)))
        .get();
}

const toExpense = doc => {
    const e = doc.data();
    return { ...e, id: doc.id, date: asDate(e.date), timestamp: e.timestamp ? asDate(e.timestamp) : null };
};

async function loadExpenses() {
    const { uid } = currentUser;
    const revs = userProfile?.expenseRevs || {};
    const sorted = getCollection().orderBy('date', 'desc');
    const isCurrent = () => currentUser?.uid === uid; // not signed out meanwhile
    _sync = null;
    try {
        const cached = await sorted.get({ source: 'cache' });
        if (!isCurrent()) return;
        allExpenses = cached.docs.map(toExpense);
        if (cached.docs.length > 0) expensesChanged();

        if (navigator.onLine) {
            const kept = readStored('expenseSync');
            const months = monthsToFetch(kept, uid, revs, cached.docs);
            _sync = { uid, revs: { ...revs }, loadedAt: months ? kept.loadedAt : Date.now(), ready: false };
            if (months) {
                await Promise.all(months.map(async month => {
                    const { docs } = await fetchMonth(month);
                    if (isCurrent()) allExpenses = [...allExpenses.filter(e => utcMonth(e.date) !== month), ...docs.map(toExpense)];
                }));
            } else {
                const { docs } = await sorted.get();
                if (isCurrent()) allExpenses = docs.map(toExpense);
            }
            if (!isCurrent()) return;
            if (!months || months.length > 0) expensesChanged();
            _sync.ready = true;
            rememberSync();
        } else if (cached.docs.length === 0) {
            expensesChanged();
        }
        // First open of a new month → month-in-review takes precedence over
        // the goal-risk pop-up so only one modal appears at a time.
        if (!maybeShowMonthlySummary()) maybeShowGoalRiskPopups();
    } catch (err) {
        _sync = null; // the next open tries again
        if (!isCurrent()) return;
        toast(allExpenses.length > 0 ? 'Showing the expenses kept on this device' : 'Failed to load expenses', 'error');
        console.error(err);
    }
}

// Stores a change to one expense, and counts it for the months it touches.
// `dates`: when the expense is, and when it was before an edit.
function writeExpense(change, dates, failMsg) {
    const months = [...new Set(dates.filter(date => !isNaN(date)).map(utcMonth))];
    const { increment } = firebase.firestore.FieldValue;
    const batch = db.batch();
    change(batch);
    batch.set(userDoc(currentUser.uid), { expenseRevs: Object.fromEntries(months.map(m => [m, increment(1)])) }, { merge: true });
    if (_sync) {
        months.forEach(m => { _sync.revs[m] = (_sync.revs[m] || 0) + 1; });
        rememberSync();
    }
    syncInBackground(batch.commit(), failMsg);
}

// Call after any change to allExpenses: everything on screen comes from it.
function expensesChanged() {
    allExpenses.sort((a, b) => (b.date - a.date) || ((b.timestamp || 0) - (a.timestamp || 0)));
    buildRagIndex();
    renderRecent();
    renderPeriodFilters();
    if (isAnalyticsOpen()) refreshAnalytics();
    renderGoals();
}

/* ═══════════════════════════════════════════════════
   ACTIVE DAYS — Skip gaps of 3+ consecutive non-
   expense days in daily average calculations.
   ═══════════════════════════════════════════════════ */
function countActiveDays(expenses) {
    if (expenses.length === 0) return 1;

    // Get sorted unique calendar days (midnight-normalised timestamps)
    const uniqueDays = [...new Set(expenses.map(({ date }) =>
        new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
    ))].sort((a, b) => a - b);

    let active = 1; // first expense day always counts
    for (let i = 1; i < uniqueDays.length; i++) {
        const diffDays = (uniqueDays[i] - uniqueDays[i - 1]) / 86400000;
        // Gap of 0-2 blank days between expense days (diffDays ≤ 3):
        //   Normal rhythm — count the full span including gap days.
        // Gap of 3+ blank days (diffDays ≥ 4):
        //   User wasn't tracking — skip the gap, just count
        //   the next expense day itself (+1).
        active += diffDays <= 3 ? diffDays : 1;
    }
    return active;
}

/* ═══════════════════════════════════════════════════
   EXPENSE FORM
   The Add sheet and the Edit dialog have the same fields: expName and
   editExpName, splitCount and editSplitCount… `form` is '' or 'edit'.
   ═══════════════════════════════════════════════════ */
const FORMS = ['', 'edit'];
const formEl = (form, id) => document.getElementById(form ? form + id[0].toUpperCase() + id.slice(1) : id);
const cardRadioName = form => form ? 'editCardType' : 'cardType';
const checkedCard = form => document.querySelector(`input[name="${cardRadioName(form)}"]:checked`)?.value || null;

// Checks the radio for `card`. False if the user has no such card.
function checkCard(form, card) {
    const radio = [...document.querySelectorAll(`input[name="${cardRadioName(form)}"]`)].find(r => r.value === card);
    if (radio) radio.checked = true;
    return !!radio;
}

function toggleShared(form = '') {
    const shared = formEl(form, 'expShared').checked;
    formEl(form, 'splitFields').classList.toggle('show', shared);
    if (shared) updateSplit(form);
}

function updateSplit(form = '') {
    const amount = parseFloat(formEl(form, 'expAmount').value) || 0;
    const people = parseInt(formEl(form, 'splitCount').value) || 2;
    const share = people > 0 ? amount / people : 0;
    formEl(form, 'splitAmount').value = share.toFixed(2);
    formEl(form, 'splitInfo').textContent = amount > 0 ? `₹${amount.toFixed(2)} ÷ ${people} = ₹${share.toFixed(2)}` : '';
}

// The billing cycle line, and the card picker when only "Credit card" is chosen.
function updateBillingInfo(form = '') {
    const payment = formEl(form, 'expPayment').value;
    const day = formEl(form, 'expDate').value;
    const pickCard = payment === 'Credit card';
    const card = pickCard ? checkedCard(form) : cardOf(payment);
    const info = formEl(form, 'billingInfo');
    const show = !!day && (pickCard || !!card);
    if (show) info.textContent = describeBillingCycle(parseYmd(day), card);
    info.style.display = show ? 'block' : 'none';
    formEl(form, 'cardPicker').style.display = show && pickCard ? 'block' : 'none';
}

// The form as an expense, or null and a toast when something is missing.
function readExpenseForm(form) {
    const expenseName = formEl(form, 'expName').value.trim();
    const amount = parseFloat(formEl(form, 'expAmount').value);
    const day = formEl(form, 'expDate').value;
    const missing = !expenseName ? 'Enter an expense name'
        : !(amount > 0) ? 'Enter a valid amount'
        : !day ? 'Select a date' : null;
    if (missing) { toast(missing, 'error'); return null; }

    const payment = formEl(form, 'expPayment').value;
    const card = payment === 'Credit card' ? checkedCard(form) || 'Card' : cardOf(payment);
    const shared = formEl(form, 'expShared').checked;
    const share = parseFloat(formEl(form, 'splitAmount').value);
    const spent = shared && share > 0 ? share : amount;
    const date = parseYmd(day);
    return {
        expenseName, date,
        category: formEl(form, 'expCategory').value,
        amount: spent, originalAmount: amount,
        month: monthName(date.getMonth()),
        year: date.getFullYear(),
        paymentMethod: card ? 'CC - ' + card : payment,
        shared: shared ? 'Yes' : 'No',
        billingCycle: card ? getBillingCycle(date, card) : '',
        ...(shared && { splitBetween: parseInt(formEl(form, 'splitCount').value) || 2, splitAmount: spent }),
    };
}

function addExpense() {
    const expense = readExpenseForm('');
    if (!expense) return;
    const { expenseName, category } = expense;
    saveLastUsedDate(formEl('', 'expDate').value);

    // Choosing another category than the suggested one teaches the suggestions.
    const suggested = autoCategory(expenseName);
    expense.manuallyCategorized = !!suggested && category !== suggested;
    if (expense.manuallyCategorized) logManualCategory(expenseName, category);

    // The ID is made here, so an edit or delete can target the expense before
    // it has reached the server.
    const docRef = getCollection().doc();
    allExpenses.unshift({ ...expense, id: docRef.id, timestamp: new Date() }); // first: the newest wins a tie
    expensesChanged();
    writeExpense(batch => batch.set(docRef, { ...expense, timestamp: firebase.firestore.FieldValue.serverTimestamp() }), [expense.date]);

    resetForm();
    if (_formQueue.length > 0) {
        toast('Saved! Next expense…', 'success');
        fillForm(_formQueue.shift());
        updateQueueUI();
        focusSoon('expName');
    } else {
        toast(_formQueueTotal > 1 ? 'All expenses saved!' : 'Expense added!', 'success');
        closeFormSheet();
        // Pace nudge overrides the "added" toast only when there's a goal signal.
        notifyGoalAfterLog(category);
    }
}

function resetForm() {
    _paymentUserSet = false;
    document.getElementById('expName').value = '';
    document.getElementById('expAmount').value = '';
    document.getElementById('expCategory').selectedIndex = 0;
    document.getElementById('expDate').value = getLastUsedDate() || localYmd();
    document.getElementById('expShared').checked = false;
    checkCard('', getLastSelectedCard());
    toggleShared();
    applyPaymentSuggestion();
    updateBillingInfo();
}

/* ── Edit / delete ── */
// An old expense can have a category or card that has since been removed. Offer
// it anyway, or saving would quietly change it to something else.
function selectOrAdd(select, value) {
    if (value && !Array.from(select.options).some(o => o.value === value)) {
        select.insertAdjacentHTML('beforeend', optionsHtml([value]));
    }
    select.value = value;
}

function openEditModal(expenseId) {
    const expense = allExpenses.find(e => e.id === expenseId);
    if (!expense) return;
    editingExpenseId = expenseId;
    const shared = expense.shared === 'Yes';

    applyUserProfile(); // drops options added for an earlier expense
    document.getElementById('editExpName').value = expense.expenseName || '';
    document.getElementById('editExpAmount').value = shared && expense.originalAmount || expense.amount;
    document.getElementById('editExpDate').value = localYmd(expense.date);
    selectOrAdd(document.getElementById('editExpCategory'), expense.category || '');
    selectOrAdd(document.getElementById('editExpPayment'), expense.paymentMethod || '');

    document.getElementById('editExpShared').checked = shared;
    document.getElementById('editSplitCount').value = expense.splitBetween || 2;
    toggleShared('edit');
    if (shared) document.getElementById('editSplitAmount').value = expense.splitAmount || expense.amount;

    updateBillingInfo('edit');
    document.getElementById('editExpenseModal').classList.add('show');
}

function closeEditModal() {
    document.getElementById('editExpenseModal').classList.remove('show');
    editingExpenseId = null;
}

function saveEditedExpense() {
    const id = editingExpenseId;
    const original = allExpenses.find(e => e.id === id);
    const changes = original && readExpenseForm('edit');
    if (!changes) return;

    if (original.category && changes.category !== original.category) {
        changes.manuallyCategorized = true;
        logManualCategory(changes.expenseName, changes.category);
    }
    const card = cardOf(changes.paymentMethod);
    if (card) saveLastSelectedCard(card);

    allExpenses = allExpenses.map(e => e.id === id ? { ...e, ...changes } : e);
    expensesChanged();
    closeEditModal();
    toast('Expense updated!', 'success');
    writeExpense(batch => batch.update(getCollection().doc(id), changes), [original.date, changes.date]);
}

function deleteExpenseFromModal() {
    const id = editingExpenseId;
    const expense = allExpenses.find(e => e.id === id);
    if (!expense) return;
    allExpenses = allExpenses.filter(e => e.id !== id);
    expensesChanged();
    closeEditModal();
    toast('Expense deleted', 'success');
    writeExpense(batch => batch.delete(getCollection().doc(id)), [expense.date], 'Delete sync failed');
}

/* ── What the form's fields set off ── */
for (const form of FORMS) {
    for (const id of ['expPayment', 'expDate']) formEl(form, id).addEventListener('change', () => updateBillingInfo(form));
}
document.getElementById('expPayment').addEventListener('change', () => { _paymentUserSet = true; });
document.getElementById('expCategory').addEventListener('change', applyPaymentSuggestion);

let _autoCategoryTimer = null;
document.getElementById('expName').addEventListener('input', function () {
    clearTimeout(_autoCategoryTimer);
    _autoCategoryTimer = setTimeout(() => {
        const category = autoCategory(this.value);
        if (!category) return;
        document.getElementById('expCategory').value = category;
        applyPaymentSuggestion();
    }, 150);
});

/* ═══════════════════════════════════════════════════
   SMART CAPTURE — voice / paste / photo / share → form sheet
   ═══════════════════════════════════════════════════ */

// Every way in ends here: read the expenses in `text` or `photo`, fill the form
// and open it for review.
async function captureExpense({ text, photo }) {
    try {
        let parsed;
        if (photo) {
            setCaptureStatus('Compressing image…');
            const image = await shrinkPhoto(photo);
            setCaptureStatus('Parsing image…');
            parsed = await parseExpenseImage(image);
        } else {
            setCaptureStatus('Parsing…');
            parsed = await parseExpenseText(text);
        }
        const items = (Array.isArray(parsed) ? parsed : [parsed]).filter(Boolean);
        if (items.length === 0) throw new Error('no expense found');
        const status = reviewExpenses(items);
        closePasteZone();
        openFormSheet();
        setCaptureStatus(status, 'success');
    } catch (err) {
        setCaptureStatus(`Could not read ${photo ? 'the image' : 'that'}: ${err.message || 'try again'}`, 'error');
        console.error(err);
    }
}

function setCaptureStatus(msg, type) {
    const el = document.getElementById('captureStatus');
    el.textContent = msg;
    el.className = 'capture-status show' + (type ? ' ' + type : '');
}

/* ── Review: one expense, or a queue of them ── */
let _formQueue = [];             // still to review after the one in the form
let _formQueueTotal = 0;

// Puts what was read into the form. Returns the status line to show.
function reviewExpenses(items) {
    resetForm();
    const sameMethod = new Set(items.map(i => (i.paymentMethod || '').toLowerCase())).size === 1;
    _formQueue = sameMethod ? [] : items.slice(1);
    _formQueueTotal = sameMethod ? 1 : items.length;
    updateQueueUI();

    if (_formQueue.length > 0) {
        fillForm(items[0]);
        return queueStatus();
    }
    if (items.length === 1) {
        fillForm(items[0]);
        return 'Form filled — review and submit';
    }
    // Paid the same way: one line item with the total.
    const name = items.map(i => i.name || 'Expense').join(', ');
    const amount = items.reduce((sum, i) => sum + (parseFloat(i.amount) || 0), 0);
    fillForm({ ...items[0], name: name.length > 60 ? name.slice(0, 57) + '…' : name, amount });
    return `${items.length} items consolidated (₹${amount}) — review and submit`;
}

const queueStatus = () => _formQueue.length > 0
    ? `Expense ${_formQueueTotal - _formQueue.length} of ${_formQueueTotal} — review and save`
    : 'Last expense — review and save';

function updateQueueUI() {
    const left = _formQueue.length;
    const several = _formQueueTotal > 1;
    document.getElementById('expenseSheetTitle').textContent =
        several ? `Expense ${_formQueueTotal - left} of ${_formQueueTotal}` : 'Add Expense';
    document.getElementById('submitBtn').textContent =
        !several ? 'Add Expense' : left > 0 ? `Save & Next (${left} left)` : 'Save (last one)';
}

const findOption = (select, value) => Array.from(select.options).find(o => o.value.toLowerCase() === String(value).trim().toLowerCase());

function fillForm({ name, amount, date, category, paymentMethod }) {
    if (name) document.getElementById('expName').value = name;
    if (amount > 0) document.getElementById('expAmount').value = amount;
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) document.getElementById('expDate').value = date;

    const categorySelect = document.getElementById('expCategory');
    const categoryOption = category && findOption(categorySelect, category);
    if (categoryOption) categorySelect.value = categoryOption.value;

    if (paymentMethod) {
        const card = cardOf(paymentMethod);
        const paySelect = document.getElementById('expPayment');
        const payOption = findOption(paySelect, card ? 'Credit card' : paymentMethod);
        if (payOption) paySelect.value = payOption.value;
        if (card) selectCardRadio(card);
        _paymentUserSet = true;
    } else if (category) {
        applyPaymentSuggestion();
    }
    updateBillingInfo();
}

// Checks the card closest to `name`. With no match the last-used card stays.
const CC_GENERIC_WORDS = new Set(['card', 'credit', 'cc', 'creditcard']);
function selectCardRadio(name) {
    const target = name.toLowerCase().trim();
    const cards = getCardNames();
    let match = cards.find(c => c.toLowerCase() === target);
    // Not for "card" or "credit": those are part of too many names.
    if (!match && !CC_GENERIC_WORDS.has(target) && target.length >= 3) {
        match = cards.find(c => c.toLowerCase().includes(target) || target.includes(c.toLowerCase()));
    }
    if (match && checkCard('', match)) saveLastSelectedCard(match);
}

/* ── Form sheet ── */
function openFormSheet() {
    document.getElementById('expenseSheet').classList.add('show');
    document.body.style.overflow = 'hidden';
    focusSoon('expName');
}

// Closing it midway drops the expenses still queued.
function closeFormSheet() {
    document.getElementById('expenseSheet').classList.remove('show');
    document.body.style.overflow = '';
    _formQueue = [];
    _formQueueTotal = 0;
    updateQueueUI();
}

/* ── Voice: tap to start and stop, or hold to talk ── */
const HOLD_THRESHOLD = 400; // ms
let dictation = null;       // while listening
let holdTimer = null;
let holding = false;

function initMicBtn() {
    const btn = document.getElementById('micBtn');

    btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        if (dictation) { stopVoice(); return; }
        startVoice();
        holdTimer = setTimeout(() => {
            if (!dictation) return;
            holding = true;
            setMicStatus('Hold… release to stop');
        }, HOLD_THRESHOLD);
    });
    btn.addEventListener('pointerup', () => {
        clearTimeout(holdTimer);
        if (holding) stopVoice();
    });
    btn.addEventListener('pointercancel', stopVoice);
}

function startVoice() {
    if (!canDictate()) { setCaptureStatus('Voice not supported in this browser', 'error'); return; }
    const btn = document.getElementById('micBtn');
    let heard = false;
    dictation = startDictation({
        lang: VOICE_LANGS[currentVoiceLangIdx].code,
        onStart() {
            btn.classList.add('listening');
            if (!heard && !holding) setMicStatus('Listening…');
        },
        onText(text) {
            heard = true;
            setMicStatus(`"${shorten(text, 80)}"`);
        },
        onEnd(text, error) {
            dictation = null;
            holding = false;
            clearTimeout(holdTimer);
            btn.classList.remove('listening');
            setMicStatus(text || error ? 'Tap to speak' : 'Nothing heard — try again');
            if (error === 'not-allowed') showPermissionModal('mic');
            else if (error) setCaptureStatus('Voice error: ' + error, 'error');
            if (text) captureExpense({ text });
        }
    });
}

function stopVoice() {
    clearTimeout(holdTimer);
    holding = false;
    if (!dictation) return;
    document.getElementById('micBtn').classList.remove('listening');
    setMicStatus('Processing…');
    dictation.stop();
}

const shorten = (text, max) => text.length > max ? text.slice(0, max) + '…' : text;

function setMicStatus(msg) {
    document.getElementById('micStatus').textContent = msg;
}

/* ── Paste sheet ── */
function openPasteZone() {
    document.getElementById('pasteSheet').classList.add('show');
    focusSoon('pasteInput');
}

function closePasteZone() {
    document.getElementById('pasteSheet').classList.remove('show');
    document.getElementById('pasteInput').value = '';
}

async function parsePastedText() {
    const text = document.getElementById('pasteInput').value.trim();
    if (!text) { setCaptureStatus('Paste some text first', 'error'); return; }
    const btn = document.getElementById('parsePasteBtn');
    btn.disabled = true; btn.textContent = 'Parsing…';
    await captureExpense({ text });
    btn.disabled = false; btn.textContent = 'Parse →';
}

function initPasteZone() {
    document.getElementById('pasteInput').addEventListener('paste', e => {
        const photo = Array.from(e.clipboardData?.items || []).find(i => i.type.startsWith('image/'))?.getAsFile();
        if (!photo) return;
        e.preventDefault();
        captureExpense({ photo });
    });
}

/* ── Photo ── */
function handlePhotoCTA() {
    // Click must be synchronous — async/await breaks the iOS user-gesture chain
    document.getElementById('imageCapture').click();
    // Background check: show modal if camera is already denied
    navigator.permissions?.query({ name: 'camera' })
        .then(r => { if (r.state === 'denied') showPermissionModal('camera'); })
        .catch(() => {});
}

async function handleImageCapture(event) {
    const input = event.target;
    if (input.files[0]) await captureExpense({ photo: input.files[0] });
    input.value = ''; // so the same photo can be picked again
}

/* ── Shared from another app: sw.js stored it, then opened the page ── */
async function checkIncomingShare() {
    if (!new URLSearchParams(window.location.search).has('incoming-share')) return;
    history.replaceState({}, '', window.location.pathname);
    const cache = await caches.open('share-incoming-v1');
    const image = await cache.match('shared-image');
    const text = await cache.match('shared-text');
    await Promise.all([cache.delete('shared-image'), cache.delete('shared-text')]);
    if (image) captureExpense({ photo: await image.blob() });
    else if (text) captureExpense({ text: await text.text() });
}

/* ── Permission modal ── */
function showPermissionModal(type) {
    const name = type === 'mic' ? 'Microphone' : 'Camera';
    const body = /iPad|iPhone|iPod/.test(navigator.userAgent)
        ? `Go to Settings → Privacy & Security → ${name} and enable access for this app.`
        : /Android/.test(navigator.userAgent)
            ? `Tap the lock icon in the address bar → Permissions → ${name} → Allow.`
            : `Please allow ${name.toLowerCase()} access in your browser settings and reload.`;
    document.getElementById('permModalTitle').textContent = `${name} access denied`;
    document.getElementById('permModalBody').textContent = body;
    document.getElementById('permModal').style.display = 'flex';
}

function closePermModal() {
    document.getElementById('permModal').style.display = 'none';
}

function openDeviceSettings() {
    closePermModal();
    // iOS only. Android has no URL for this; the steps are in the dialog.
    if (/iPad|iPhone|iPod/.test(navigator.userAgent)) window.location.href = 'app-settings:';
}

/* ═══════════════════════════════════════════════════
   AI — text or image → expense(s), and the advisor's calls
   ═══════════════════════════════════════════════════ */
function buildParseSystemInstruction() {
    const categories = (userProfile?.categories || DEFAULT_CATEGORIES).join(', ');
    const payments = (userProfile?.paymentMethods || DEFAULT_PAYMENTS).join(', ');
    const ccNames = userProfile?.creditCards || [];
    const last4Lines = (userProfile?.cardDetails || [])
        .filter(c => c && /^\d{4}$/.test(c.last4 || '') && ccNames.includes(c.name))
        .map(c => `${c.name} ends in ${c.last4}`);
    const todayStr = localYmd();
    const ccBlock = ccNames.length
        ? `\n\nCREDIT CARD EXTRACTION (CRITICAL):\nThe user has these credit cards: ${ccNames.join(', ')}.\n- If the input mentions a specific card by name (exact, partial, or fuzzy — e.g. "neu", "neucard", "HDFC neu", "sapphiro", "saph", "on the sapphiro"), set paymentMethod to "CC - <CardName>" using the EXACT casing from the list above.\n- If the input mentions a credit card / CC / "card" generally without naming one, set paymentMethod to "Credit card" (the app will default to the last-used card).\n- Do NOT invent a card name that isn't in the list. If unsure, use "Credit card".${last4Lines.length ? `\n- Card numbers: ${last4Lines.join('; ')}. If the input shows masked card digits (e.g. "XX1234", "ending 1234"), use the card with those last 4 digits.` : ''}`
        : '';
    return `You are an expense parser for an Indian expense tracker. Extract expense details and return ONLY raw JSON — no markdown fences, no explanation, no extra text.

OUTPUT FORMAT:
- Return a single JSON object if the input describes exactly ONE expense.
- Return a JSON array if the input describes TWO OR MORE expenses — even if they share the same payment method.

Object schema (all fields required):
{ "name": "<short description, max 40 chars>", "amount": <number in INR, no symbol>, "category": "<one of: ${categories}>", "date": "<YYYY-MM-DD, use ${todayStr} if not found>", "paymentMethod": "<one of: ${payments}, use closest match — OR \"CC - <CardName>\" when a specific credit card is named>" }${ccBlock}

MULTI-EXPENSE DETECTION (CRITICAL):
An input describes multiple expenses when it mentions more than one (amount, item) pair — even WITHOUT conjunctions. Any sequence of distinct amount+item pairs means multiple expenses. Create one array entry per pair.
- Conjunctions are optional hints, not requirements. "200 groceries 500 dinner" is still two expenses.
- Clues: "and/और/আর", "also/भी/ও", commas, or simply listing pairs in sequence.

EXAMPLES:
Input: "I paid 200 for groceries and 500 for dinner on UPI"
Output: [{"name":"Groceries","amount":200,"category":"Groceries","date":"${todayStr}","paymentMethod":"UPI"},{"name":"Dinner","amount":500,"category":"Eating out","date":"${todayStr}","paymentMethod":"UPI"}]

Input: "200 groceries 500 dinner UPI"
Output: [{"name":"Groceries","amount":200,"category":"Groceries","date":"${todayStr}","paymentMethod":"UPI"},{"name":"Dinner","amount":500,"category":"Eating out","date":"${todayStr}","paymentMethod":"UPI"}]

Input: "आज 300 सब्ज़ी 150 ऑटो"
Output: [{"name":"Vegetables","amount":300,"category":"Groceries","date":"${todayStr}","paymentMethod":"UPI"},{"name":"Auto","amount":150,"category":"Auto/Cab","date":"${todayStr}","paymentMethod":"Cash"}]

Input: "আজ ২৫০ টাকার ওষুধ কিনেছি কার্ডে"
Output: {"name":"Medicine","amount":250,"category":"Medical expenses","date":"${todayStr}","paymentMethod":"Credit card"}
${ccNames.length ? `
Input: "1200 dinner on ${ccNames[0]}"
Output: {"name":"Dinner","amount":1200,"category":"Eating out","date":"${todayStr}","paymentMethod":"CC - ${ccNames[0]}"}
${ccNames.length > 1 ? `
Input: "paid 800 groceries via ${ccNames[1].toLowerCase()}"
Output: {"name":"Groceries","amount":800,"category":"Groceries","date":"${todayStr}","paymentMethod":"CC - ${ccNames[1]}"}
` : ''}` : ''}
OTHER RULES:
- "log half as X and half as Y" → split the amount into two entries.
- Resolve arithmetic (e.g. "half of 250" = 125) before filling the amount field.
- Always use the closest matching category and payment method from the allowed lists.
- Convert Indic numerals (০১২৩৪৫৬৭৮৯ / ०१२३४५६७८९) to Arabic numerals in the amount field.
- All field values in English regardless of input language.
- Map Indic expense words to English categories, e.g. খাবার/खाना→Eating out, ভাড়া/किराया→Auto/Cab, সবজি/सब्जी→Groceries, ওষুধ/दवाई→Medical expenses, জামাকাপড়/कपड़े→Clothes, বিদ্যুৎ/बिजली→Electricity, পেট্রোল/पेट्रोल→Bike.`;
}

// Hindi (०-९) and Bengali (০-৯) digits as ASCII.
function indicDigitsToAscii(s) {
    return s
        .replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x0966))
        .replace(/[০-৯]/g, d => String(d.charCodeAt(0) - 0x09E6));
}

// How many amounts the text seems to mention, in any of the three scripts.
function countAmountMentions(text) {
    if (!text) return 0;
    const matches = text.match(/[0-9०-९০-৯]+(?:[.,][0-9०-९০-৯]+)?/g) || [];
    return matches.filter(m => parseInt(indicDigitsToAscii(m).replace(/\D/g, ''), 10) >= 5).length;
}

async function parseExpenseText(text) {
    const system = buildParseSystemInstruction() + ragBuildFewShot(text);
    return applyCardLast4Match(await callExpenseLLM(text, system, true), text);
}

function parseExpenseImage(image) {
    const system = buildParseSystemInstruction() + ragBuildRecentContext();
    return callExpenseLLM('Extract expense details from this image.', system, true, image);
}

const FAST_MODEL = { provider: 'groq', model: 'llama-3.1-8b-instant' };
const STRONG_MODEL = { provider: 'groq', model: 'llama-3.3-70b-versatile' };
const INDIC_MODEL = { provider: 'cerebras', model: 'gpt-oss-120b' };

// The fast model is weak at Hindi and Bengali, and tends to fold several
// expenses into one.
function pickModel(text) {
    if (detectLanguageWithConfidence(text).lang === 'indic') return INDIC_MODEL;
    return countAmountMentions(text) >= 2 ? STRONG_MODEL : FAST_MODEL;
}

// isJson: `prompt` is an expense to read, not a question to answer in words.
async function callExpenseLLM(prompt, system, isJson, image) {
    const request = { prompt, system, isJson, image, maxTokens: 768 };
    if (image) return requestLLM({ ...request, model: VISION_MODEL });

    const choice = isJson ? pickModel(prompt) : FAST_MODEL;
    if (choice === INDIC_MODEL) {
        request.system += '\n\nIMPORTANT: The input is in an Indian language (Hindi/Bengali) or code-mixed with English. Always return JSON field values in English.';
    }
    try {
        return await requestLLM({ ...request, ...choice });
    } catch (err) {
        if (!err.status && !err.badJson) throw err; // no answer at all: offline
        console.warn(`[${choice.model}] failed, trying ${STRONG_MODEL.model}:`, err.message);
        return requestLLM({ ...request, ...STRONG_MODEL });
    }
}

/* ═══════════════════════════════════════════════════
   SECTIONS
   ═══════════════════════════════════════════════════ */
function switchSection(name) {
    document.querySelectorAll('.section-btn').forEach(b => b.classList.toggle('active', b.dataset.section === name));
    document.querySelectorAll('.section-content').forEach(c => c.classList.toggle('active', c.id === 'section-' + name));
    if (name === 'logs') { renderRecent(); return; }
    refreshAnalytics();
    generateAutoInsight();
    if (!window.Chart) loadChartJS().then(refreshAnalytics, () => toast('Failed to load charts', 'error'));
}

const isAnalyticsOpen = () => document.getElementById('section-analytics').classList.contains('active');

function switchSubTab(panel) {
    document.querySelectorAll('.sub-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.panel === panel));
    document.querySelectorAll('.chart-panel').forEach(c => c.classList.toggle('active', c.id === 'panel-' + panel));
}

// Only fetched when Analytics is first opened.
let _chartJs = null;
function loadChartJS() {
    return _chartJs ??= new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js';
        script.onload = resolve;
        script.onerror = () => { _chartJs = null; reject(); };
        document.head.appendChild(script);
    });
}

/* ═══════════════════════════════════════════════════
   LOGS — Render + CSV Export
   ═══════════════════════════════════════════════════ */
function emptyLogFilters() { return { from: '', to: '', payment: '', category: '' }; }
let logFilters = emptyLogFilters(); // from/to are inclusive local YYYY-MM-DD
let _logCalMonth = null;            // first day of the month on show
let _logCalPickingEnd = false;      // the next day picked completes a range

function filterLogs(expenses, f) {
    return expenses.filter(e => {
        if (f.payment && e.paymentMethod !== f.payment) return false;
        if (f.category && e.category !== f.category) return false;
        if (f.from) {
            const day = localYmd(e.date);
            if (day < f.from || day > f.to) return false;
        }
        return true;
    });
}

function logDateLabel(from, to) {
    if (!from) return 'Date';
    const thisYear = String(new Date().getFullYear());
    const sameYear = from.slice(0, 4) === thisYear && to.slice(0, 4) === thisYear;
    const fmt = ymd => (sameYear ? DAY_MONTH : DAY_MONTH_YEAR).format(parseYmd(ymd));
    return from === to ? fmt(from) : `${fmt(from)} – ${fmt(to)}`;
}

function renderLogFilters() {
    document.getElementById('logFilters').hidden = allExpenses.length === 0;
    if (allExpenses.length === 0) closeLogCalendar();

    [['payment', 'paymentMethod', 'logFilterPayment', 'Payment method', 'All payment methods'],
     ['category', 'category', 'logFilterCategory', 'Category', 'All categories']].forEach(([key, field, id, name, all]) => {
        const values = [...new Set(allExpenses.map(e => e[field]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
        // The last expense with this value was edited or deleted.
        if (!values.includes(logFilters[key])) logFilters[key] = '';
        const select = document.getElementById(id);
        select.innerHTML = `<option value="">${all}</option>` + optionsHtml(values);
        select.value = logFilters[key];
        document.getElementById(id + 'Text').textContent = logFilters[key] || name;
        document.getElementById(id + 'Pill').classList.toggle('active', !!logFilters[key]);
    });

    document.getElementById('logFilterDateText').textContent = logDateLabel(logFilters.from, logFilters.to);
    document.getElementById('logFilterDate').classList.toggle('active', !!logFilters.from);
}

function renderLogFilterSummary(shown, filtering) {
    const el = document.getElementById('logFilterSummary');
    el.hidden = !filtering;
    if (!filtering) { el.innerHTML = ''; return; }
    el.innerHTML = `${shown.length} expense${shown.length === 1 ? '' : 's'} · ${rupees(totalOf(shown))} <button type="button" onclick="clearLogFilters()">Clear filters</button>`;
}

function setLogFilter(key, value) {
    logFilters[key] = value;
    renderRecent();
}

function clearLogFilters() {
    logFilters = emptyLogFilters();
    closeLogCalendar();
    renderRecent();
}

function toggleLogCalendar() {
    const cal = document.getElementById('logFilterCal');
    if (!cal.hidden) { closeLogCalendar(); return; }
    const [y, m] = (logFilters.to || localYmd()).split('-').map(Number);
    _logCalMonth = new Date(y, m - 1, 1);
    _logCalPickingEnd = false;
    cal.hidden = false;
    document.getElementById('logFilterDate').setAttribute('aria-expanded', 'true');
    renderLogCalendar();
}

function closeLogCalendar() {
    document.getElementById('logFilterCal').hidden = true;
    document.getElementById('logFilterDate').setAttribute('aria-expanded', 'false');
}

function moveLogCalendar(step) {
    _logCalMonth = new Date(_logCalMonth.getFullYear(), _logCalMonth.getMonth() + step, 1);
    renderLogCalendar();
}

function renderLogCalendar() {
    const y = _logCalMonth.getFullYear(), m = _logCalMonth.getMonth();
    const { from, to } = logFilters;
    const today = localYmd();
    let html = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => `<span class="log-cal-dow">${d}</span>`).join('');
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
        const ymd = localYmd(new Date(y, m, d));
        const picked = !!from && (ymd === from || ymd === to);
        const cls = ['log-cal-day'];
        if (ymd === today) cls.push('today');
        if (picked) cls.push('selected');
        else if (from && ymd > from && ymd < to) cls.push('in-range');
        const offset = d === 1 ? ` style="grid-column-start:${_logCalMonth.getDay() + 1}"` : '';
        const label = new Date(y, m, d).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        html += `<button type="button" class="${cls.join(' ')}" data-day="${ymd}" aria-label="${label}" aria-pressed="${picked}"${offset} onclick="pickLogDay('${ymd}')">${d}</button>`;
    }
    document.getElementById('logCalGrid').innerHTML = html;
    document.getElementById('logCalTitle').textContent = _logCalMonth.toLocaleString('en', { month: 'long', year: 'numeric' });
    document.getElementById('logCalHint').textContent = _logCalPickingEnd ? 'Pick an end day for a range' : 'Pick a day';
}

// First pick filters to that one day; a second pick stretches it to a range.
function pickLogDay(ymd) {
    if (_logCalPickingEnd) {
        const [from, to] = [logFilters.from, ymd].sort();
        logFilters.from = from;
        logFilters.to = to;
        _logCalPickingEnd = false;
        closeLogCalendar();
        document.getElementById('logFilterDate').focus();
    } else {
        logFilters.from = logFilters.to = ymd;
        _logCalPickingEnd = true;
        renderLogCalendar();
        const day = document.querySelector(`#logCalGrid [data-day="${ymd}"]`);
        if (day) day.focus();
    }
    renderRecent();
}

function clearLogDates() {
    logFilters.from = logFilters.to = '';
    closeLogCalendar();
    renderRecent();
}

// composedPath, not contains(): picking a day re-renders the grid, so the
// clicked button has already left the page by the time this runs.
document.addEventListener('click', e => {
    const inside = e.composedPath().some(n => n.id === 'logFilterCal' || n.id === 'logFilterDate');
    if (!inside && !document.getElementById('logFilterCal').hidden) closeLogCalendar();
});

function renderRecent() {
    renderLogFilters();
    renderCSVExport();
    const filtering = !!(logFilters.from || logFilters.payment || logFilters.category);
    const shown = filterLogs(allExpenses, logFilters);
    renderLogFilterSummary(shown, filtering && allExpenses.length > 0);

    const container = document.getElementById('recentList');
    if (shown.length === 0) {
        container.innerHTML = allExpenses.length === 0
            ? '<div class="empty-state"><div class="icon">📭</div><p>No expenses recorded yet</p></div>'
            : '<div class="empty-state"><p>No expenses match these filters</p></div>';
        return;
    }

    const now = new Date();
    const today = localYmd(now);
    const yesterday = localYmd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));

    const days = new Map(); // YYYY-MM-DD → its expenses, newest day first
    for (const e of shown) {
        const day = localYmd(e.date);
        if (!days.has(day)) days.set(day, []);
        days.get(day).push(e);
    }

    container.innerHTML = [...days].map(([day, expenses]) => {
        const date = DAY_MONTH_YEAR.format(expenses[0].date);
        const label = day === today ? 'Today' : day === yesterday ? 'Yesterday' : date;
        return `<div class="recent-date-header">${label} — ${rupees(totalOf(expenses))}</div>` + expenses.map(e => `<div class="recent-item" onclick="openEditModal('${e.id}')">
        <div class="recent-item-left">
            <span class="recent-item-name">${esc(e.expenseName)}</span>
            <div class="recent-item-meta">
                <span class="category-badge">${esc(e.category)}</span>
                <span class="dot"></span><span>${date}</span>
                <span class="dot"></span><span>${esc(e.paymentMethod)}</span>
                ${e.shared === 'Yes' ? '<span class="dot"></span><span>Shared</span>' : ''}
            </div>
        </div>
        <span class="recent-item-amount">${rupees(e.amount)}</span>
    </div>`).join('');
    }).join('');
}

/* ── CSV export, one file per month ── */
function renderCSVExport() {
    const months = new Map(allExpenses.map(e => [monthKey(e.date), MONTH_YEAR.format(e.date)]));
    document.getElementById('csvExportSection').innerHTML = months.size === 0 ? '' :
        `<div class="csv-section-label">Export as CSV</div><div class="csv-grid">${[...months].map(([key, label]) =>
            `<button class="csv-btn" onclick="downloadCSV('${key}')">${label}</button>`).join('')}</div>`;
}

const csvField = value => `"${String(value ?? '').replace(/"/g, '""')}"`;

function buildCSV(expenses) {
    return [
        ['Date', 'Expense', 'Category', 'Amount', 'Original Amount', 'Payment Method', 'Shared', 'Billing Cycle'],
        ...expenses.map(e => [
            localYmd(e.date), e.expenseName, e.category, e.amount, e.originalAmount || e.amount,
            e.paymentMethod, e.shared || 'No', e.billingCycle
        ])
    ].map(row => row.map(csvField).join(',')).join('\n');
}

function downloadCSV(key) {
    const expenses = allExpenses.filter(e => monthKey(e.date) === key);
    const [year, month] = key.split('-').map(Number);
    const name = monthName(month - 1);
    const url = URL.createObjectURL(new Blob([buildCSV(expenses)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `expenses-${name}-${year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast(`Downloaded ${name} ${year}`, 'success');
}

/* ═══════════════════════════════════════════════════
   DELETE ACCOUNT
   ═══════════════════════════════════════════════════ */
function confirmDeleteAccount() {
    return confirmDeletion(async () => {
        await deleteUserData(currentUser.uid, ['expenses']);
        ['expenseSync', 'pinnedSuggestions', 'lastSelectedCard', 'lastUsedDate', 'autoInsightCache', 'goalOffersDismissed', 'goalRiskShown', 'monthlySummaryShown']
            .forEach(key => localStorage.removeItem(key));
    });
}

/* ═══════════════════════════════════════════════════
   ANALYTICS — period, metrics, charts
   ═══════════════════════════════════════════════════ */
// Refills the month and year dropdowns, keeping the choice; at first, this month.
function renderPeriodFilters() {
    const now = new Date();
    const fill = (id, all, values, label, current) => {
        const select = document.getElementById(id);
        const options = [...new Set(values)].sort((a, b) => a - b).map(String);
        const chosen = select.value || String(current);
        select.innerHTML = `<option value="all">${all}</option>` + options.map(v => `<option value="${v}">${label(v)}</option>`).join('');
        select.value = options.includes(chosen) ? chosen : 'all';
    };
    fill('filterMonth', 'All Months', allExpenses.map(e => e.date.getMonth()), monthName, now.getMonth());
    fill('filterYear', 'All Years', allExpenses.map(e => e.date.getFullYear()), v => v, now.getFullYear());
}

function getPeriod() {
    return { month: document.getElementById('filterMonth').value, year: document.getElementById('filterYear').value };
}

function periodLabel() {
    const { month, year } = getPeriod();
    return [month !== 'all' && monthName(month), year !== 'all' && year].filter(Boolean).join(' ') || 'All Time';
}

function getFilteredData() {
    const { month, year } = getPeriod();
    return allExpenses.filter(e =>
        (month === 'all' || e.date.getMonth() === Number(month)) &&
        (year === 'all' || e.date.getFullYear() === Number(year)));
}

function refreshAnalytics() {
    const data = getFilteredData();
    renderMetrics(data);
    renderCategoryTable(data);
    if (!window.Chart) return;
    renderDoughnut('chartPayments', totalsBy(data, byPayment), '55%');
    renderDoughnut('chartThemes', totalsBy(data, byTheme), '45%', THEME_COLORS);
}

function renderMetrics(data) {
    const total = totalOf(data);
    const days = countActiveDays(data);
    // Rent is always on top, which says nothing: show the next one.
    const top = totalsBy(data, byCategory);
    const [topCategory, topAmount] = (top[0]?.[0] === 'Rent/Maintenance' && top[1]) || top[0] || ['N/A', 0];

    document.getElementById('metricsRow').innerHTML = `
    <div class="metric-card"><div class="label">Total Spent</div><div class="value">₹${fmtInt(total)}</div><div class="sub">${periodLabel()}</div></div>
    <div class="metric-card"><div class="label">Avg Daily</div><div class="value">₹${fmtInt(total / days)}</div><div class="sub">${days} active days</div></div>
    <div class="metric-card"><div class="label">Top Category</div><div class="value" style="font-size:0.95rem;">${esc(topCategory)}</div><div class="sub">₹${fmtInt(topAmount)}</div></div>`;
}

function renderCategoryTable(data) {
    const total = totalOf(data) || 1;
    const rows = totalsBy(data, byCategory).map(([category, amount]) => {
        const share = (amount / total * 100).toFixed(1);
        return `<tr><td>${esc(category)}</td><td>${rupees(amount)}</td><td>${share}%<span class="pct-bar" style="width:${share * 0.8}px"></span></td></tr>`;
    });
    document.getElementById('categoryTable').innerHTML = rows.length
        ? `<table class="category-table"><tr><th>Category</th><th>Amount</th><th>Share</th></tr>${rows.join('')}</table>` : '';
}

const CHART_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1'];
const THEME_COLORS = { 'Cost of living': '#7986CB', 'Going out': '#FF8A65', 'Incidentals': '#4DB6AC', 'Other': '#9E9E9E' };
const getCSS = property => getComputedStyle(document.body).getPropertyValue(property).trim();

const _charts = {};
function renderDoughnut(id, totals, cutout, colors = {}) {
    const canvas = document.getElementById(id);
    _charts[id]?.destroy();
    delete _charts[id];
    canvas.parentElement.style.display = totals.length ? '' : 'none';
    if (totals.length === 0) return;

    const sum = totals.reduce((s, [, amount]) => s + amount, 0);
    _charts[id] = new Chart(canvas.getContext('2d'), {
        type: 'doughnut',
        data: {
            labels: totals.map(([name]) => name),
            datasets: [{
                data: totals.map(([, amount]) => amount),
                backgroundColor: totals.map(([name], i) => colors[name] || CHART_COLORS[i % CHART_COLORS.length]),
                borderWidth: 2,
                borderColor: getCSS('--bg-color')
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false, cutout,
            plugins: {
                legend: { position: 'bottom', labels: { font: { family: 'Inconsolata', size: 11 }, color: getCSS('--text-color'), padding: 12 } },
                tooltip: { callbacks: { label: ({ label, parsed }) => `${label}: ${rupees(parsed)} (${(parsed / sum * 100).toFixed(1)}%)` } }
            }
        }
    });
}

/* ═══════════════════════════════════════════════════
   EXPENSE ADVISOR
   ═══════════════════════════════════════════════════ */
const SUMMARY_TOPICS = {
    everything: /\ball\b|everything|full|detail|complete|comprehensive|deep|thorough|entire|whole/,
    themes: /theme|pattern|overview|habit|lifestyle|budget|save|goal|reduce|cut|optimi|frugal|essent|necessit|need|want/,
    payments: /payment|card|upi|credit|debit|cash|sapphiro|neucard|method|cred|gpay/,
    months: /compar|month|trend|increas|decreas|last|previous|change|vs|grow|spike|over time|history/,
    recent: /recent|last|latest|today|yesterday|specific|what did|spent on|transaction|item|entry/
};

// The data the model gets with `query`: always the period's totals, plus what
// the question seems to be about. Averages are worked out here, because the
// model can't be trusted with arithmetic.
function buildExpenseSummary(query) {
    if (allExpenses.length === 0) return 'No expense data available.';

    const q = query.toLowerCase();
    const asksFor = topic => SUMMARY_TOPICS.everything.test(q) || SUMMARY_TOPICS[topic].test(q);
    const list = totals => totals.map(([name, amount]) => `${name} ₹${amount.toFixed(0)}`).join(', ');
    const txnLines = expenses => expenses.map(e =>
        `  ${DAY_MONTH.format(e.date)} ${e.expenseName} | ${e.category} | ₹${e.amount} | ${e.paymentMethod}`);

    const data = getFilteredData();
    const total = totalOf(data);
    const activeDays = countActiveDays(data);
    const perDay = amount => `₹${(amount / activeDays).toFixed(0)}`;
    const categories = totalsBy(data, byCategory);
    const spentOn = new Map(categories);
    const themes = getThemes();
    const themed = new Set(Object.values(themes).flat());
    const unthemed = categories.filter(([c]) => !themed.has(c));

    const lines = [
        `Period: ${periodLabel()} | Total: ₹${total.toFixed(0)} | ${data.length} txns | ${activeDays} active days (gaps of 3+ consecutive non-expense days excluded)`,
        `Daily avg (active): ${perDay(total)}`,
        '\nCategories (total | daily avg | txns):',
        ...categories.map(([c, a]) => `  ${c}: ₹${a.toFixed(0)} total, ${perDay(a)}/day, ${data.filter(e => e.category === c).length} txns`),
        '\nTheme→category mapping:',
        ...Object.entries(themes).map(([theme, cats]) => {
            const spent = cats.filter(c => spentOn.has(c)).map(c => [c, spentOn.get(c)]);
            return `  ${theme}: ${spent.length > 0 ? list(spent) : cats.join(', ') + ' (no spending this period)'}`;
        })
    ];
    if (unthemed.length > 0) lines.push(`  Other: ${list(unthemed)}`);

    const theme = Object.keys(themes).find(name => q.includes(name.toLowerCase()));
    const named = (userProfile?.categories || DEFAULT_CATEGORIES).filter(c => q.includes(c.toLowerCase()));
    let detailed = false;

    if (theme || asksFor('themes')) lines.push(`\nTheme totals: ${list(totalsBy(data, byTheme))}`);
    if (theme) {
        const expenses = data.filter(e => themes[theme].includes(e.category));
        const spent = totalOf(expenses);
        lines.push(
            `\n"${theme}" detailed breakdown (₹${spent.toFixed(0)} total, ${perDay(spent)}/day avg, ${expenses.length} txns over ${activeDays} active days):`,
            ...totalsBy(expenses, byCategory).map(([c, a]) => `  ${c}: ₹${a.toFixed(0)} total, ${perDay(a)}/day`),
            `\nRecent "${theme}" transactions:`,
            ...txnLines(expenses.slice(0, 15)));
        detailed = true;
    } else if (named.length > 0) {
        const expenses = data.filter(e => named.includes(e.category));
        const spent = totalOf(expenses);
        if (expenses.length > 0) {
            lines.push(
                `\nPre-computed stats for "${named.join(', ')}": ₹${spent.toFixed(0)} total across ${expenses.length} txns, daily avg ${perDay(spent)} (over ${activeDays} active days)`,
                'Transactions:',
                ...txnLines(expenses.slice(0, 15)));
            detailed = true;
        }
    }

    if (asksFor('payments')) lines.push(`\nPayments: ${list(totalsBy(data, byPayment))}`);

    if (asksFor('months')) {
        const months = [...new Set(allExpenses.map(e => monthKey(e.date)))].slice(0, 4);
        lines.push('\nMonthly totals:', ...months.map(key => {
            const expenses = allExpenses.filter(e => monthKey(e.date) === key);
            const spent = totalOf(expenses), days = countActiveDays(expenses);
            return `  ${MONTH_YEAR.format(expenses[0].date)}: ₹${spent.toFixed(0)} over ${days} active days, avg ₹${(spent / days).toFixed(0)}/day (top: ${list(totalsBy(expenses, byCategory).slice(0, 10))})`;
        }));
    }

    // Asked for by name, or for everything and none listed yet.
    if (SUMMARY_TOPICS.recent.test(q) || (asksFor('recent') && !detailed)) {
        lines.push('\nRecent 10:', ...txnLines(allExpenses.slice(0, 10)));
    }
    return lines.join('\n') + '\n';
}

// The prompts ask for the advice as a list after a [SUGGESTIONS] line.
function splitSuggestions(reply) {
    const [text, list = ''] = reply.split('[SUGGESTIONS]');
    return { text: text.trim(), suggestions: list.split('\n').map(line => line.trim().replace(/^[•\-*]\s*/, '')).filter(Boolean) };
}

function pinButton(suggestion) {
    const btn = document.createElement('button');
    btn.className = 'pin-suggestion-btn';
    btn.textContent = '📌 Pin: ' + shorten(suggestion, 50);
    btn.onclick = () => {
        pinSuggestion(suggestion);
        btn.textContent = '✓ Pinned';
        btn.disabled = true;
        btn.style.opacity = '0.5';
    };
    return btn;
}

async function askAdvisor(quickPrompt) {
    const input = document.getElementById('chatInput');
    const btn = document.getElementById('chatSendBtn');
    const query = quickPrompt || input.value.trim();
    if (!query || btn.disabled) return;

    appendChat('user', query);
    input.value = '';
    if (!navigator.onLine) {
        appendChat('assistant', "I need an internet connection for chat. Your logs and analytics still work offline — try reconnecting and I'll be here.");
        return;
    }
    btn.disabled = true; btn.textContent = '...';

    const summary = buildExpenseSummary(query);
    // Only this question decides the language: earlier turns and expense names,
    // often Bengali, pull the 8B model towards Bengali otherwise.
    const queryLang = replyLanguage(query);

    const systemPrompt = `You are a concise personal finance advisor analyzing an Indian user's expenses. Currency is INR (₹).
Rules:
- Be specific with numbers from the data, not generic advice.
- The expense data includes pre-computed totals, daily averages, and transaction counts for each category. ALWAYS use these pre-computed numbers directly — never attempt your own arithmetic. If the user asks for an average or total, quote the number from the data as-is.
- Keep responses under 150 words.
- When suggesting changes, be actionable and reference specific categories/amounts. Every recommendation must name a specific category and a concrete, quantified target — never give generic advice like "spend less" or "make a budget".
- Lead with the single biggest savings opportunity (the discretionary category with the most room to cut), then add at most two more.
- Treat fixed/essential categories (Rent/Maintenance, Insurance, Electricity, Internet, Phone, Medical expenses) as non-discretionary — do NOT recommend cutting them; focus cuts on discretionary spending (e.g. Eating out, Party, Liquor, Entertainment, Shopping).
- If suggesting a spending target, frame it as: "Try to keep [category] under ₹X this month"
- Use plain text, no markdown. Use line breaks for readability.
- "Active days" means days where the user was actually tracking expenses (consecutive gaps of 3+ days without any expense are excluded). Always use active days for daily averages, not calendar days.
- The user's expenses are organized into "themes" (groupings of categories). The theme→category mapping is provided in the data. When the user asks about a theme (e.g. "Incidentals"), answer using the categories that belong to that theme.
- If a follow-up question references a previous answer, use the conversation history to maintain context.
- LANGUAGE: You MUST write your entire reply in ${queryLang}. The user's current question is in ${queryLang}. Ignore the language of expense names in the data and the language of any previous turns — only the CURRENT question's language determines your reply language. Do not mix languages. Do not transliterate. ${queryLang === 'English' ? 'Reply ONLY in English using the Latin alphabet — no Bengali or Devanagari script anywhere in the response.' : ''}
- End responses that contain actionable suggestions with the exact line: [SUGGESTIONS] followed by each suggestion on its own line, prefixed with bullet "• ". These will be extractable by the app.`;

    let prompt = `Here is my expense data:\n\n${summary}\n\nUser question (in ${queryLang}): ${query}\n\nReminder: write your entire reply in ${queryLang}.`;
    if (chatHistory.length > 0) {
        const recent = chatHistory.slice(-8);
        prompt = `Previous conversation (for context only — do NOT match its language):\n${recent.map(h => `${h.role}: ${h.text}`).join('\n')}\n\n${prompt}`;
    }

    try {
        const reply = await callExpenseLLM(prompt, systemPrompt, false);
        chatHistory.push({ role: 'user', text: query }, { role: 'assistant', text: reply });
        const { text, suggestions } = splitSuggestions(reply);
        appendChat('assistant', text, suggestions);
    } catch (err) {
        appendChat('assistant', 'Advisor error: ' + (err.message || 'Failed to reach advisor. Try again.'));
        console.error(err);
    } finally {
        btn.disabled = false; btn.textContent = 'Send';
    }
}

function appendChat(role, text, suggestions = []) {
    const container = document.getElementById('chatMessages');
    const msg = document.createElement('div');
    msg.className = `chat-msg ${role}`;
    msg.textContent = text;
    suggestions.forEach(s => msg.appendChild(pinButton(s)));
    container.appendChild(msg);
    container.scrollTop = container.scrollHeight;
}

/* ═══════════════════════════════════════════════════
   AUTO INSIGHTS — proactive digest on Analytics open
   ═══════════════════════════════════════════════════ */
const AUTO_INSIGHT_MIN_TXNS = 5;
let autoInsightInFlight = false;

function insightLangName() { return (VOICE_LANGS[currentVoiceLangIdx] || VOICE_LANGS[0]).name; }

// Signature changes only when something material changes (period, txn
// count, total) so we don't burn an LLM call every time the tab toggles.
function autoInsightSignature() {
    const data = getFilteredData();
    const { month, year } = getPeriod();
    return `${month}-${year}|${data.length}|${Math.round(totalOf(data))}`;
}

function getAutoInsightCache() { return readStored('autoInsightCache'); }

function isSameCalendarDay(ts) {
    return !!ts && localYmd(new Date(ts)) === localYmd();
}

function renderAutoInsight(text, suggestions = []) {
    const body = document.getElementById('autoInsightBody');
    body.textContent = text;
    if (suggestions.length === 0) return;
    const recs = document.createElement('div');
    recs.className = 'insight-recs';
    suggestions.forEach(s => recs.appendChild(pinButton(s)));
    body.appendChild(recs);
}

async function generateAutoInsight(force = false) {
    const card = document.getElementById('autoInsightCard');
    const body = document.getElementById('autoInsightBody');

    // Too little data to say anything meaningful — keep the card hidden.
    if (getFilteredData().length < AUTO_INSIGHT_MIN_TXNS) { card.style.display = 'none'; return; }
    card.style.display = 'block';

    const lang = insightLangName();
    const cacheKey = autoInsightSignature() + '|' + lang;
    const cache = getAutoInsightCache();

    // Serve cached digest instantly when nothing material changed today.
    if (!force && cache?.key === cacheKey && isSameCalendarDay(cache.ts)) {
        renderAutoInsight(cache.text, cache.suggestions);
        return;
    }

    if (autoInsightInFlight) return;

    if (!navigator.onLine) {
        if (cache?.text) renderAutoInsight(cache.text, cache.suggestions);
        else body.innerHTML = '<div class="insight-muted">Connect to the internet to see fresh insights.</div>';
        return;
    }

    autoInsightInFlight = true;
    const refreshBtn = document.getElementById('insightRefresh');
    refreshBtn.classList.add('spinning');
    body.innerHTML = '<div class="insight-loading"><span class="spinner" style="border:2px solid var(--border-color);border-top-color:var(--accent-color);margin-right:0;"></span>Analyzing your spending…</div>';

    try {
        const summary = buildExpenseSummary('full overview comparing this month vs last month with spending trends, themes and recent transactions');
        const systemPrompt = `You are a proactive personal finance advisor for an Indian user. Currency is INR (₹).
Produce a brief, glanceable spending digest:
- 2 to 4 short insight lines about what stands out THIS period — the largest categories, the most notable change vs the previous period, and the spending pace/projection. Prefix each line with "• ".
- Use specific numbers from the provided data; never do your own arithmetic — quote the pre-computed totals, daily averages and transaction counts as-is.
- Treat fixed/essential categories (Rent/Maintenance, Insurance, Electricity, Internet, Phone) as non-discretionary; never recommend cutting them.
Rules:
- Plain text, no markdown headers. Keep the whole reply under 130 words.
- Write your entire reply in ${lang}.${lang === 'English' ? ' Use only the Latin alphabet — no Bengali or Devanagari script.' : ''}
- End with the exact line [SUGGESTIONS] followed by 2-3 specific, quantified, actionable recommendations, each on its own line prefixed with "• ". Each must name a category and a concrete target, e.g. "Try to keep Eating out under ₹4,000 this month".`;

        const prompt = `Here is my expense data:\n\n${summary}\n\nGive me my proactive spending digest now.`;
        const { text, suggestions } = splitSuggestions(await callExpenseLLM(prompt, systemPrompt, false));
        renderAutoInsight(text, suggestions);
        writeStored('autoInsightCache', { key: cacheKey, text, suggestions, ts: Date.now() });
    } catch (err) {
        console.error('[AutoInsight]', err);
        if (cache?.text) renderAutoInsight(cache.text, cache.suggestions);
        else body.innerHTML = '<div class="insight-muted">Couldn\'t generate insights right now. Tap ↻ to retry.</div>';
    } finally {
        autoInsightInFlight = false;
        refreshBtn.classList.remove('spinning');
    }
    // The period changed while waiting: this digest isn't about what's on screen.
    if (autoInsightSignature() + '|' + insightLangName() !== cacheKey) generateAutoInsight();
}

/* ═══════════════════════════════════════════════════
   CATEGORY GOALS
   Per-category monthly spend targets. Baseline = the
   MINIMUM month total across the 3 completed months
   before this one; target = a chosen % of that (80%
   default). A goal is only OFFERED after a rise: last
   month's spend must be ≥ GOAL.minRisePct above the
   month before (₹1,000 → ₹1,100+). Without that gate,
   every month you held a goal became the next baseline
   and targets ratcheted down forever (1,000 → 800 → 640).
   Goals surface as an offer in the Logs view
   while still achievable, then drive two in-app nudges:
   (1) an at-risk pop-up on open, and (2) pace alerts
   after logging in the goal's category.
   Goals sync via userProfile.categoryGoals; offer
   snoozes / risk-shown flags stay device-local.
   ═══════════════════════════════════════════════════ */
const GOAL = {
    defaultPct: 80,
    lookbackMonths: 3,        // completed prior months forming the baseline
    minRisePct: 10,           // offer only if last month rose ≥ this % over the month before
    achieveFloor: 0.80,       // remaining/day may dip to 20% below daily pace and still count as reachable
    riskLevels: [0.90, 0.75, 0.50], // escalating at-risk pop-up thresholds (share of target), high→low
    approachBufferFrac: 0.5,  // warn when within this × daily pace of the pace line
    excluded: ['Rent/Maintenance'] // fixed / non-discretionary — never offered
};

const monthKey = date => localYmd(date).slice(0, 7); // YYYY-MM
const currentMonthKey = () => monthKey(new Date());

// First day of the month `ago` months before this one.
function monthStart(ago = 0) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() - ago, 1);
}

function expensesInMonth(ago) {
    const start = monthStart(ago), end = monthStart(ago - 1);
    return allExpenses.filter(e => e.date >= start && e.date < end);
}

const categorySpend = (category, monthsAgo = 0) => totalOf(expensesInMonth(monthsAgo).filter(e => e.category === category));

function dayOfThisMonth() {
    const dim = new Date(monthStart(-1) - 1).getDate();
    const dayOfMonth = new Date().getDate();
    return { dim, dayOfMonth, daysLeft: dim - dayOfMonth };
}

// Minimum month total across the N completed months before the current one.
// Returns null unless every one of those months has spend, so the min is a
// real recurring floor and not an accidental zero from a tracking gap.
function categoryBaselineMin(category) {
    const totals = Array.from({ length: GOAL.lookbackMonths }, (_, i) => categorySpend(category, i + 1));
    return totals.some(t => t <= 0) ? null : Math.min(...totals);
}

// Last completed month vs the month before it, for one category.
function categoryRecentTrend(category) {
    const lastTotal = categorySpend(category, 1);
    const prevTotal = categorySpend(category, 2);
    return {
        lastTotal, prevTotal,
        lastName: MONTH.format(monthStart(1)),
        prevName: MONTH.format(monthStart(2)),
        rosePct: prevTotal > 0 ? (lastTotal - prevTotal) / prevTotal * 100 : null,
    };
}

// Did spend rise by at least minRisePct %? Compared in whole paise so
// the boundary is exact (₹1,000 → ₹1,100 counts as a 10% rise).
function spendRoseEnough(prevTotal, lastTotal, minRisePct = GOAL.minRisePct) {
    if (!(prevTotal > 0) || !(lastTotal > 0)) return false;
    const prevP = Math.round(prevTotal * 100), lastP = Math.round(lastTotal * 100);
    return lastP * 100 >= prevP * (100 + minRisePct);
}

/* ── storage ── */
const getCategoryGoals = () => userProfile?.categoryGoals || {};

// Active goal for a category, only if it targets the current month.
function activeGoalFor(category) {
    const g = getCategoryGoals()[category];
    return (g && g.month === currentMonthKey()) ? g : null;
}
function activeGoals() {
    return Object.values(getCategoryGoals()).filter(g => g.month === currentMonthKey());
}

// Offer snoozes ("Not now") — device-local, scoped to the month.
const isOfferDismissed = category => !!readStored('goalOffersDismissed', {})[`${category}__${currentMonthKey()}`];
function dismissOffer(category) {
    writeStored('goalOffersDismissed', { ...readStored('goalOffersDismissed', {}), [`${category}__${currentMonthKey()}`]: true });
}

/* ── progress math ── */
function goalProgress(goal) {
    const { dim, dayOfMonth, daysLeft } = dayOfThisMonth();
    const mtd = categorySpend(goal.category);
    const dailyAvg = goal.target / dim;               // budgeted spend per day
    const paceLine = dailyAvg * dayOfMonth;           // where MTD "should" be by today
    const headroom = paceLine - mtd;                  // +ve ⇒ under pace, −ve ⇒ over
    const pctOfTarget = goal.target > 0 ? mtd / goal.target : 0;
    const projected = mtd / dayOfMonth * dim;

    let status;                                       // on-track | warn | danger
    if (mtd >= goal.target) status = 'danger';        // cap already blown
    else if (mtd > paceLine) status = 'warn';         // ahead of pace
    else status = 'on-track';

    // Escalating at-risk level: highest crossed threshold, but only while still
    // under the cap AND ahead of pace (so hitting 90% on-pace late doesn't alarm).
    const riskLevel = (status === 'warn' && GOAL.riskLevels.find(level => pctOfTarget >= level)) || null;
    return { dim, dayOfMonth, daysLeft, mtd, dailyAvg, paceLine, headroom, pctOfTarget, projected, status, riskLevel };
}

// Can a fresh goal at `target` still be met given this month's spend so far?
function isGoalAchievable(category, target) {
    const { dim, daysLeft } = dayOfThisMonth();
    const mtd = categorySpend(category);
    if (mtd >= target) return false;                  // already spent the whole target
    if (daysLeft <= 0) return false;                  // month is over
    const dailyAvg = target / dim;                    // initial daily pace = target ÷ days in month
    const remainingPerDay = (target - mtd) / daysLeft; // what's left to spend, per remaining day
    return remainingPerDay > dailyAvg * GOAL.achieveFloor; // reachable if that stays above 80% of pace
}

// Best category to offer a goal for right now (biggest recurring one), or null.
function getGoalOfferCandidate() {
    if (!userProfile) return null;
    const cats = userProfile.categories || DEFAULT_CATEGORIES;
    let best = null;
    for (const category of cats) {
        if (GOAL.excluded.includes(category)) continue;
        if (activeGoalFor(category)) continue;        // already has a goal this month
        if (isOfferDismissed(category)) continue;     // user said "not now"
        const trend = categoryRecentTrend(category);
        if (!spendRoseEnough(trend.prevTotal, trend.lastTotal)) continue; // no rise ⇒ nothing to cut back
        const baseMin = categoryBaselineMin(category);
        if (!baseMin) continue;                       // < 3 recurring months of history
        const target = Math.round(baseMin * GOAL.defaultPct / 100);
        if (target <= 0) continue;
        if (!best || baseMin > best.baseMin) best = { category, baseMin, target, ...trend };
    }
    return best;
}

/* ── render ── */
// A category name as an argument of an inline handler, whatever is in it.
const inlineArg = name => encodeURIComponent(name).replace(/'/g, '%27');

function renderGoals() {
    const area = document.getElementById('goalsArea');
    if (!userProfile) { area.innerHTML = ''; return; }

    let html = '';

    // 1) Active goals ordered by impact — biggest potential saving vs. last
    //    month first, so the goal that matters most is noticed first.
    const active = activeGoals().map(g => ({ g, p: goalProgress(g), saving: goalSaving(g) }));
    active.sort((a, b) => (b.saving - a.saving) || (b.p.pctOfTarget - a.p.pctOfTarget));
    const n = active.length;

    if (n > 0) {
        if (n <= 3) {
            // Full-width stack.
            html += `<div class="goals-list">${active.map(({ g, p }) => goalCardHTML(g, p)).join('')}</div>`;
        } else {
            // 4–6: two columns; >6: horizontal-scroll track. Both chunk into
            // condensed columns of 3, filled top-to-bottom by impact.
            let cols = '';
            for (let i = 0; i < n; i += 3)
                cols += `<div class="goals-col">${active.slice(i, i + 3).map(({ g, p }) => goalCardHTML(g, p, true)).join('')}</div>`;
            if (n <= 6) {
                html += `<div class="goals-grid">${cols}</div>`;
            } else {
                html += `<div class="goals-scroll-wrap">
                    <button class="goals-scroll-chevron left" onclick="scrollGoals(-1)" aria-label="Scroll goals left">‹</button>
                    <div class="goals-track">${cols}</div>
                    <button class="goals-scroll-chevron right" onclick="scrollGoals(1)" aria-label="Scroll goals right">›</button>
                    <div class="goals-scroll-hint">← swipe · ${n} goals →</div>
                </div>`;
            }
        }
    }

    // 2) One offer (or an unreachable note) for the best candidate.
    const cand = getGoalOfferCandidate();
    if (cand) {
        const enc = inlineArg(cand.category);
        if (isGoalAchievable(cand.category, cand.target)) {
            html += goalOfferHTML(cand, enc);
        } else {
            html += `<div class="goal-unreachable">
                <span>A goal for <strong>${esc(cand.category)}</strong> isn't reachable this month — you've already spent close to the target. Try next month.</span>
                <button class="goal-btn goal-btn-ghost" onclick="snoozeGoalOffer('${enc}')">Dismiss</button>
            </div>`;
        }
    }

    area.innerHTML = html;

    // Wire up horizontal-scroll markers (>6 goals).
    const wrap = area.querySelector('.goals-scroll-wrap');
    if (wrap) {
        const track = wrap.querySelector('.goals-track');
        track.addEventListener('scroll', () => updateGoalScrollMarkers(wrap), { passive: true });
        requestAnimationFrame(() => updateGoalScrollMarkers(wrap));
    }
}

function updateGoalScrollMarkers(wrap) {
    const track = wrap.querySelector('.goals-track');
    if (!track) return;
    const maxScroll = track.scrollWidth - track.clientWidth;
    wrap.classList.toggle('can-left', track.scrollLeft > 4);
    wrap.classList.toggle('can-right', track.scrollLeft < maxScroll - 4);
}

function scrollGoals(dir) {
    const track = document.querySelector('#goalsArea .goals-track');
    if (track) track.scrollBy({ left: dir * track.clientWidth * 0.85, behavior: 'smooth' });
}

function goalCardHTML(g, p, condensed = false) {
    const fillPct = Math.min(100, p.pctOfTarget * 100);
    const pacePct = Math.min(100, (p.dayOfMonth / p.dim) * 100);
    const fillClass = p.status === 'danger' ? 'over' : (p.status === 'warn' ? 'warn' : 'ok');
    const daysWord = `${p.daysLeft} day${p.daysLeft === 1 ? '' : 's'}`;

    let statusLabel, statusClass;
    if (p.mtd >= g.target) { statusLabel = 'Over budget'; statusClass = 'danger'; }
    else if (p.riskLevel) { statusLabel = 'At risk'; statusClass = 'danger'; }
    else if (p.status === 'warn') { statusLabel = 'Above pace'; statusClass = 'warn'; }
    else { statusLabel = 'On track'; statusClass = 'on-track'; }

    let hint, hintClass = '';
    if (p.mtd >= g.target) {
        hint = condensed ? `₹${fmtInt(p.mtd - g.target)} over budget`
                         : `Full ₹${fmtInt(g.target)} budget used — ₹${fmtInt(p.mtd - g.target)} over.`;
        hintClass = 'danger';
    } else if (p.headroom < 0) {
        hint = condensed ? `₹${fmtInt(-p.headroom)} over pace · ${daysWord} left`
                         : `₹${fmtInt(-p.headroom)} ahead of pace — at this rate you'll finish near ₹${fmtInt(p.projected)}.`;
        hintClass = 'warn';
    } else {
        hint = condensed ? `₹${fmtInt(g.target - p.mtd)} left · ${daysWord}`
                         : `₹${fmtInt(p.headroom)} under today's pace · ₹${fmtInt(g.target - p.mtd)} left for ${daysWord}.`;
    }

    return `<div class="goal-card">
        <div class="goal-card-head">
            <span class="goal-card-name">${esc(g.category)}${condensed ? '' : ' goal'}</span>
            <span class="goal-status ${statusClass}">${statusLabel}</span>
            <button class="goal-remove" title="Remove goal" onclick="removeGoal('${inlineArg(g.category)}')">✕</button>
        </div>
        <div class="goal-numbers">
            <span><span class="spent">₹${fmtInt(p.mtd)}</span> <span class="target">/ ₹${fmtInt(g.target)}</span></span>
            <span class="days">${daysWord} left</span>
        </div>
        <div class="goal-bar">
            <div class="goal-bar-fill ${fillClass}" style="width:${fillPct}%"></div>
            <div class="goal-bar-pace" style="left:${pacePct}%" title="On-pace marker for today"></div>
        </div>
        <div class="goal-hint ${hintClass}">${hint}</div>
    </div>`;
}

function goalOfferHTML(cand, enc) {
    return `<div class="goal-offer">
        <div class="goal-offer-title">Set a goal for ${esc(cand.category)}?</div>
        <div class="goal-offer-sub">Up ${Math.round(cand.rosePct)}% last month: ₹${fmtInt(cand.prevTotal)} in ${cand.prevName} → ₹${fmtInt(cand.lastTotal)} in ${cand.lastName}. Your lowest in the last 3 months was ₹${fmtInt(cand.baseMin)}. Set a target below that and I'll help you hold it.</div>
        <div class="goal-offer-controls">
            <label>Target</label>
            <input type="number" class="goal-pct-input" id="goalPct-${enc}" min="10" max="100" step="5" value="${GOAL.defaultPct}" oninput="updateOfferTarget('${enc}', ${cand.baseMin})">
            <label>% of ₹${fmtInt(cand.baseMin)}</label>
            <span class="goal-offer-target">= <span class="amt" id="goalTargetPreview-${enc}">₹${fmtInt(cand.target)}</span></span>
        </div>
        <div class="goal-offer-actions">
            <button class="goal-btn goal-btn-primary" onclick="setGoalFromOffer('${enc}', ${cand.baseMin})">Set goal</button>
            <button class="goal-btn goal-btn-ghost" onclick="snoozeGoalOffer('${enc}')">Not now</button>
        </div>
    </div>`;
}

function clampPct(v) {
    let pct = parseFloat(v);
    if (!(pct > 0)) pct = GOAL.defaultPct;
    return Math.min(100, Math.max(1, pct));
}

function updateOfferTarget(enc, baseMin) {
    const pct = clampPct(document.getElementById(`goalPct-${enc}`).value);
    document.getElementById(`goalTargetPreview-${enc}`).textContent = '₹' + fmtInt(baseMin * pct / 100);
}

function setGoalFromOffer(enc, baseMin) {
    const category = decodeURIComponent(enc);
    const input = document.getElementById(`goalPct-${enc}`);
    const pct = clampPct(input ? input.value : GOAL.defaultPct);
    const target = Math.round(baseMin * pct / 100);

    if (!isGoalAchievable(category, target)) {
        toast('Already spent too much this month — try next month', 'error');
        return;
    }
    (userProfile.categoryGoals ??= {})[category] = {
        category, month: currentMonthKey(), target, pct,
        baselineMin: baseMin, setOn: localYmd()
    };
    saveProfileFieldSoon('categoryGoals');
    renderGoals();
    toast(`Goal set — keep ${category} under ₹${fmtInt(target)}`, 'success');
}

function snoozeGoalOffer(enc) {
    dismissOffer(decodeURIComponent(enc));
    renderGoals();
}

function removeGoal(enc) {
    const category = decodeURIComponent(enc);
    if (!userProfile || !userProfile.categoryGoals) return;
    delete userProfile.categoryGoals[category];
    saveProfileFieldSoon('categoryGoals');
    dismissOffer(category);      // don't immediately re-offer the same category
    renderGoals();
    toast('Goal removed', '');
}

/* ── notification 1: at-risk pop-up on app open ──
   Escalating thresholds (50% → 75% → 90%). Each level shows once per goal
   per month (we remember the highest level already shown), and at most ONE
   pop-up fires per app open — the single highest-priority goal, ranked by
   importance (potential saving = baseline − target) then achievability
   (budget still left, from MTD). */
const riskLevelShown = category => readStored('goalRiskShown', {})[`${category}__${currentMonthKey()}`] || 0;
function markRiskShown(category, level) {
    writeStored('goalRiskShown', { ...readStored('goalRiskShown', {}), [`${category}__${currentMonthKey()}`]: level });
}
// Potential monthly saving from a goal = last calendar month's total in that
// category minus the target (what you'd keep vs. how you spent most recently).
const goalSaving = g => Math.max(0, categorySpend(g.category, 1) - g.target);

function maybeShowGoalRiskPopups() {
    // Candidates: goals that crossed a new (higher) risk level not yet shown.
    const pool = [];
    for (const g of activeGoals()) {
        const p = goalProgress(g);
        if (p.riskLevel && p.riskLevel > riskLevelShown(g.category)) pool.push({ g, p });
    }
    if (pool.length === 0) return;

    // Prioritise: bigger potential saving first, then more budget still left
    // (more achievable). Pick exactly one so opens are never spammed.
    pool.sort((a, b) =>
        (goalSaving(b.g) - goalSaving(a.g)) ||
        ((b.g.target - b.p.mtd) - (a.g.target - a.p.mtd))
    );
    const { g, p } = pool[0];
    markRiskShown(g.category, p.riskLevel);

    document.getElementById('goalRiskBody').innerHTML =
        `You've spent <strong>₹${fmtInt(p.mtd)}</strong> of your <strong>₹${fmtInt(g.target)}</strong> ${esc(g.category)} goal — that's <strong>${Math.round(p.pctOfTarget * 100)}%</strong> with ${p.daysLeft} day${p.daysLeft === 1 ? '' : 's'} left, ahead of pace. Ease up to stay on track.`;
    document.getElementById('goalRiskModal').classList.add('show');
}
function closeGoalRiskModal() {
    document.getElementById('goalRiskModal').classList.remove('show');
}

/* ── notification 2: pace alerts after logging in a goal category ── */
function notifyGoalAfterLog(category) {
    const g = activeGoalFor(category);
    if (!g) return;
    const p = goalProgress(g);
    if (p.mtd >= g.target) {
        toast(`⚠️ ${category}: hit your ₹${fmtInt(g.target)} cap (₹${fmtInt(p.mtd)} spent)`, 'error');
    } else if (p.headroom < 0) {
        toast(`⚠️ ${category}: above pace — on track for ~₹${fmtInt(p.projected)} vs ₹${fmtInt(g.target)} goal`, 'error');
    } else if (p.headroom <= p.dailyAvg * GOAL.approachBufferFrac) {
        toast(`${category}: only ₹${fmtInt(p.headroom)} left before you pass today's pace`, '');
    }
}

/* ═══════════════════════════════════════════════════
   MONTHLY SUMMARY — a once-per-month "month in review"
   pop-up on the first open of a new month, comparing the
   month that just ended against the one before it. Brief
   by default (overall change + headline movers), with an
   expandable details section.
   ═══════════════════════════════════════════════════ */
// Per-category totals for the last complete month vs. the month before it.
function monthlyReviewData() {
    const review = expensesInMonth(1), base = expensesInMonth(2);
    const reviewed = new Map(totalsBy(review, byCategory)), before = new Map(totalsBy(base, byCategory));
    return {
        reviewName: MONTH.format(monthStart(1)), baseName: MONTH.format(monthStart(2)),
        revTotal: totalOf(review), baseTotal: totalOf(base),
        rows: [...new Set([...reviewed.keys(), ...before.keys()])].map(category => {
            const base = before.get(category) || 0;
            return { category, base, delta: (reviewed.get(category) || 0) - base };
        })
    };
}

function pctLabel(delta, base) {
    if (base <= 0) return '';
    return `<span class="pct">${delta > 0 ? '+' : ''}${Math.round(delta / base * 100)}%</span>`;
}

// Shows the summary once per calendar month. Returns true if a modal was shown.
function maybeShowMonthlySummary() {
    if (localStorage.getItem('monthlySummaryShown') === currentMonthKey()) return false;
    // Mark seen regardless — the trigger is "first open of the month".
    localStorage.setItem('monthlySummaryShown', currentMonthKey());

    const data = monthlyReviewData();
    // Need real data in both months for a meaningful comparison.
    if (data.baseTotal <= 0 || data.revTotal <= 0) return false;

    const increases = data.rows.filter(r => r.delta > 0).sort((a, b) => b.delta - a.delta);
    const decreases = data.rows.filter(r => r.delta < 0).sort((a, b) => a.delta - b.delta);
    const topIncreases = increases.slice(0, 3);
    const overall = data.revTotal - data.baseTotal;

    document.getElementById('summaryTitle').textContent = `📊 ${data.reviewName} in review`;

    // ── Brief ──
    const overallDir = overall <= 0 ? 'down' : 'up';
    const overallWord = overall <= 0 ? 'less' : 'more';
    let brief = `<div class="summary-headline">You spent <span class="amt">₹${fmtInt(data.revTotal)}</span> in ${data.reviewName} — <span class="summary-delta ${overallDir}">₹${fmtInt(Math.abs(overall))} ${overallWord}</span> than ${data.baseName}.</div>`;
    brief += `<div class="summary-teasers">`;
    if (decreases.length) {
        brief += `<div class="summary-teaser down"><span class="tag">↓</span><span>${decreases.length} categor${decreases.length === 1 ? 'y' : 'ies'} lower than ${data.baseName}</span></div>`;
    }
    if (topIncreases.length) {
        const t = topIncreases[0];
        brief += `<div class="summary-teaser up"><span class="tag">↑</span><span>Biggest rise: ${esc(t.category)} +₹${fmtInt(t.delta)}</span></div>`;
    }
    brief += `</div>`;
    document.getElementById('summaryBrief').innerHTML = brief;

    // ── Details ──
    let details = `<div class="summary-section-label">Top increases vs ${data.baseName}</div>`;
    details += topIncreases.length
        ? topIncreases.map(r => `<div class="summary-row up"><span class="cat">${esc(r.category)}</span><span class="val">+₹${fmtInt(r.delta)}${pctLabel(r.delta, r.base)}</span></div>`).join('')
        : `<div class="summary-empty">Nothing went up — nice.</div>`;
    details += `<div class="summary-section-label">Where you spent less</div>`;
    details += decreases.length
        ? decreases.map(r => `<div class="summary-row down"><span class="cat">${esc(r.category)}</span><span class="val">−₹${fmtInt(-r.delta)}${pctLabel(r.delta, r.base)}</span></div>`).join('')
        : `<div class="summary-empty">No categories came down this time.</div>`;
    document.getElementById('summaryDetails').innerHTML = details;

    // Reset to collapsed each time it opens.
    const det = document.getElementById('summaryDetails');
    det.style.display = 'none';
    document.getElementById('summaryToggle').textContent = 'See details ▾';

    document.getElementById('monthlySummaryModal').classList.add('show');
    return true;
}

function toggleSummaryDetails() {
    const det = document.getElementById('summaryDetails');
    const open = det.style.display !== 'none';
    det.style.display = open ? 'none' : 'block';
    document.getElementById('summaryToggle').textContent = open ? 'See details ▾' : 'Hide details ▴';
}

function closeMonthlySummary() {
    document.getElementById('monthlySummaryModal').classList.remove('show');
}

/* ═══════════════════════════════════════════════════
   PINNED SUGGESTIONS (localStorage → Add tab)
   ═══════════════════════════════════════════════════ */
function getPinnedSuggestions() { return readStored('pinnedSuggestions', []); }
function savePinnedSuggestions(list) { writeStored('pinnedSuggestions', list); }

function pinSuggestion(text) {
    const p = getPinnedSuggestions();
    if (p.includes(text)) { toast('Already pinned', ''); return; }
    p.unshift(text);
    savePinnedSuggestions(p);
    renderSuggestionsBanner();
    toast('Suggestion pinned!', 'success');
}

function removeSuggestion(i) {
    const p = getPinnedSuggestions();
    p.splice(i, 1);
    savePinnedSuggestions(p);
    renderSuggestionsBanner();
}

function renderSuggestionsBanner() {
    const banner = document.getElementById('suggestionsBanner');
    const pinned = getPinnedSuggestions();
    if (pinned.length === 0) { banner.style.display = 'none'; return; }
    banner.style.display = 'block';
    banner.innerHTML = `<div class="suggestions-banner-label">📌 Spending Reminders</div>` +
        pinned.map((s, i) =>
            `<div class="suggestion-item"><span class="suggestion-text">${esc(s)}</span><button class="suggestion-remove" onclick="removeSuggestion(${i})">✕</button></div>`
        ).join('');
}

/* ═══════════════════════════════════════════════════
   START
   ═══════════════════════════════════════════════════ */
// Charts take their colours from the theme when they are drawn.
useTheme({ key: 'theme', dark: 'colorful', light: 'original', onChange: () => { if (isAnalyticsOpen()) refreshAnalytics(); } });

initMicBtn();
initPasteZone();

closeOnBackdrop('expenseSheet', closeFormSheet);
closeOnBackdrop('pasteSheet', closePasteZone);
closeOnBackdrop('profileSheet', closeProfileSheet);
closeOnBackdrop('editExpenseModal', closeEditModal);
closeOnBackdrop('deleteModal', closeDeleteModal);
closeOnBackdrop('goalRiskModal', closeGoalRiskModal);
closeOnBackdrop('monthlySummaryModal', closeMonthlySummary);
closeOnBackdrop('permModal', closePermModal);

document.addEventListener('keydown', e => {
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.key === 'a' && !e.metaKey && !e.ctrlKey && document.getElementById('mainApp').style.display !== 'none') {
        e.preventDefault();
        openFormSheet();
    }
    if (e.key === 'Escape') {
        closeLogCalendar();
        closeProfileSheet();
        closeEditModal();
        closeGoalRiskModal();
        closeMonthlySummary();
    }
});

navigator.serviceWorker?.register('./sw.js').catch(() => { });
