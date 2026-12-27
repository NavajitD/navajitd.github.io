/* ═══════════════════════════════════════════════════
   CONFIG
   ═══════════════════════════════════════════════════ */
const firebaseConfig = {
    apiKey: "AIzaSyDWK-pRnYW1uYS2IfqfW-H9lNNzB-UZlFc",
    authDomain: "expense-tracker-navajitd.firebaseapp.com",
    projectId: "expense-tracker-navajitd",
    storageBucket: "expense-tracker-navajitd.firebasestorage.app",
    messagingSenderId: "417980148545",
    appId: "1:417980148545:web:b8a7a0bdb59905a8098fc0"
};

const EXPENSES_LLM_URL = "https://us-central1-numo-3984a.cloudfunctions.net/healtheeLLM";

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// Offline support: cached reads + queued writes that replay on reconnect.
// Must be called before any Firestore op. synchronizeTabs lets multiple
// open tabs share the same offline cache.
db.enablePersistence({ synchronizeTabs: true }).catch(err => {
    // 'failed-precondition' = multiple tabs without sync support;
    // 'unimplemented' = browser doesn't support IndexedDB (e.g. private Firefox).
    console.warn('[Offline] Firestore persistence disabled:', err && err.code);
});

// Track writes initiated while offline so we can report a meaningful
// count when the tab reconnects.
let _offlineWriteCount = 0;
function noteWrite() {
    if (!navigator.onLine) _offlineWriteCount++;
}

window.addEventListener('offline', () => {
    toast("You're offline — changes will save and sync later", '');
});

window.addEventListener('online', async () => {
    if (_offlineWriteCount === 0) return;
    const n = _offlineWriteCount;
    toast(`Back online — syncing ${n} change${n === 1 ? '' : 's'}`, 'success');
    try {
        await db.waitForPendingWrites();
        toast('All changes synced', 'success');
    } catch { /* ignore */ }
    _offlineWriteCount = 0;
});

/* ═══════════════════════════════════════════════════
   STATE
   ═══════════════════════════════════════════════════ */
let currentUser = null;
let userProfile = null;
let allExpenses = [];
let chartInstances = {};
let currentTrendView = 'weekly';
let chartjsLoaded = false;
let chartjsLoading = false;
let chatHistory = [];
let editingExpenseId = null;
let authRedirectPending = false;

const LEARN_THRESHOLD = 2;
let effectiveCategoryKeywords = {};
let lastAutoSuggestedCategory = null;
let saveLearnedKeywordsTimer = null;

/* ═══════════════════════════════════════════════════
   VERNACULAR — Bengali / Hindi support
   ═══════════════════════════════════════════════════ */

const VOICE_LANGS = [
    { code: 'en-IN', label: 'EN' },
    { code: 'hi-IN', label: 'हि' },
    { code: 'bn-IN', label: 'বা' }
];
let currentVoiceLangIdx = 0;

function cycleLang() {
    currentVoiceLangIdx = (currentVoiceLangIdx + 1) % VOICE_LANGS.length;
    document.getElementById('langToggle').textContent = VOICE_LANGS[currentVoiceLangIdx].label;
}

function detectLanguageWithConfidence(text) {
    const bengaliChars = (text.match(/[\u0980-\u09FF]/g) || []).length;
    const hindiChars = (text.match(/[\u0900-\u097F]/g) || []).length;
    const englishChars = (text.match(/[a-zA-Z]/g) || []).length;
    const indicChars = bengaliChars + hindiChars;
    const totalLangChars = indicChars + englishChars;
    if (totalLangChars === 0) return { lang: 'english', confidence: 0.5 };
    const indicRatio = indicChars / totalLangChars;
    return {
        lang: indicRatio >= 0.3 ? 'indic' : 'english',
        confidence: Math.max(indicRatio, 1 - indicRatio),
        details: { bengali: bengaliChars, hindi: hindiChars, english: englishChars }
    };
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

function esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
// For values inside double-quoted attributes (esc() leaves quotes alone).
function escAttr(s) { return esc(s).replace(/"/g, '&quot;'); }

function getTheme(category) {
    const themes = window._profileThemes || DEFAULT_THEMES;
    for (const [theme, cats] of Object.entries(themes)) {
        if (cats.includes(category)) return theme;
    }
    return 'Other';
}

/* ═══════════════════════════════════════════════════
   CREDIT CARDS — per-card statement day, due day, last 4 digits
   Profile shape: creditCards: ['Sapphiro', …] (names, unchanged)
                  cardDetails: [{ name, statementDay, dueDay, last4 }]
   A card without details keeps the legacy 25th-to-25th cycle.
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
    const day = dateObj.getDate();
    let s, e;
    if (day < 16) {
        s = new Date(dateObj.getFullYear(), dateObj.getMonth() - 1, 25);
        e = new Date(dateObj.getFullYear(), dateObj.getMonth(), 25);
    } else {
        s = new Date(dateObj.getFullYear(), dateObj.getMonth(), 25);
        e = new Date(dateObj.getFullYear(), dateObj.getMonth() + 1, 25);
    }
    const fmt = d => d.toLocaleString('en', { month: 'short' });
    return `${fmt(s)} 25 - ${fmt(e)} 25`;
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

function autoCategory(name) {
    const lower = name.toLowerCase();
    for (const [cat, kws] of Object.entries(effectiveCategoryKeywords)) {
        if (kws.some(kw => keywordRegex(kw).test(lower))) return cat;
    }
    return ragCategoryVote(name);
}

function rebuildEffectiveKeywords() {
    effectiveCategoryKeywords = {};
    for (const [cat, kws] of Object.entries(CATEGORY_KEYWORDS)) {
        effectiveCategoryKeywords[cat] = [...kws];
    }
    if (!userProfile?.learnedKeywords) return;
    for (const [word, catCounts] of Object.entries(userProfile.learnedKeywords)) {
        for (const [cat, count] of Object.entries(catCounts)) {
            if (count >= LEARN_THRESHOLD) {
                if (!effectiveCategoryKeywords[cat]) effectiveCategoryKeywords[cat] = [];
                if (!effectiveCategoryKeywords[cat].includes(word))
                    effectiveCategoryKeywords[cat].push(word);
            }
        }
    }
}

function extractKeywords(name) {
    const STOP_WORDS = new Set(['at', 'for', 'the', 'a', 'an', 'in', 'on', 'of', 'to', 'and', 'or', 'from', 'with', 'by', 'my', 'is', 'was', 'it']);
    return name.toLowerCase().split(/\s+/)
        .filter(w => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
}

function logManualCategory(expenseName, chosenCategory) {
    if (!userProfile || !chosenCategory) return;
    if (!userProfile.learnedKeywords) userProfile.learnedKeywords = {};
    const learned = userProfile.learnedKeywords;
    const words = extractKeywords(expenseName);
    if (words.length === 0) return;
    for (const word of words) {
        if (!learned[word]) learned[word] = {};
        learned[word][chosenCategory] = (learned[word][chosenCategory] || 0) + 1;
    }
    rebuildEffectiveKeywords();
    saveLearnedKeywords();
}

function saveLearnedKeywords() {
    clearTimeout(saveLearnedKeywordsTimer);
    saveLearnedKeywordsTimer = setTimeout(async () => {
        if (!currentUser || !userProfile) return;
        try {
            noteWrite();
            await db.collection('users').doc(currentUser.uid).update({
                learnedKeywords: userProfile.learnedKeywords || {}
            });
        } catch (err) {
            console.warn('[LearnedKeywords] Firestore save failed:', err.message);
        }
    }, 500);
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
    const halfLife = RAG_CONFIG.recencyHalfLifeDays;
    for (const e of allExpenses) {
        if (!e.expenseName || !e.category) continue;
        const tokens = ragTokenize(e.expenseName);
        if (tokens.length === 0) continue;
        const tf = new Map();
        tokens.forEach(t => tf.set(t, (tf.get(t) || 0) + 1));
        new Set(tokens).forEach(t => df.set(t, (df.get(t) || 0) + 1));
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
            let w = 1;
            if (e.date) {
                const dt = e.date instanceof Date ? e.date : new Date(e.date);
                const ageDays = Math.max(0, (now - dt.getTime()) / 86400000);
                w = Math.exp(-ageDays / halfLife);
            }
            if (e.manuallyCategorized) w *= RAG_CONFIG.correctionBoost;
            let bucket = payStats[e.category];
            if (!bucket) {
                bucket = { methods: new Map(), topMethod: null, topWeight: 0 };
                payStats[e.category] = bucket;
            }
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
    if (!category || !_categoryPaymentStats) return null;
    const bucket = _categoryPaymentStats[category];
    if (!bucket || !bucket.topMethod) return null;
    const top = bucket.topMethod;
    const m = /^cc\s*-\s*(.+)$/i.exec(top);
    if (m) return { method: 'Credit card', card: m[1].trim() };
    return { method: top, card: null };
}

// Tracks whether the user has manually touched the payment field in this
// form session. If true, category-driven suggestions stop overriding it.
let _paymentUserSet = false;

function applyPaymentSuggestion(opts) {
    const force = !!(opts && opts.force);
    if (!force && _paymentUserSet) return;
    const paySelect = document.getElementById('expPayment');
    const catSelect = document.getElementById('expCategory');
    if (!paySelect || !catSelect) return;
    const sug = suggestPaymentForCategory(catSelect.value);
    if (!sug) return;
    const opt = Array.from(paySelect.options).find(o => o.value === sug.method);
    if (!opt) return;
    paySelect.value = sug.method;
    if (sug.card) {
        const radio = document.querySelector(`input[name="cardType"][value="${sug.card}"]`);
        if (radio) {
            radio.checked = true;
            saveLastSelectedCard(sug.card);
        }
    }
    updateBillingInfo();
}

function ragRetrieve(query, k) {
    if (!_ragIndex || _ragIndex.docs.length === 0) return [];
    const N = _ragIndex.docs.length;
    const qTokens = ragTokenize(query);
    if (qTokens.length === 0) return [];
    const qtf = new Map();
    qTokens.forEach(t => qtf.set(t, (qtf.get(t) || 0) + 1));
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
        let score = dot / (qnorm * d.norm + 1e-6);
        if (d.date) {
            const dt = d.date instanceof Date ? d.date : new Date(d.date);
            const ageDays = Math.max(0, (now - dt.getTime()) / 86400000);
            score *= Math.exp(-ageDays / RAG_CONFIG.recencyHalfLifeDays);
        }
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

function ragBuildFewShot(query) {
    const hits = ragRetrieve(query, RAG_CONFIG.topK);
    if (hits.length === 0) return '';
    const seen = new Set();
    const uniq = [];
    for (const { doc } of hits) {
        const key = doc.name.toLowerCase() + '|' + doc.category;
        if (seen.has(key)) continue;
        seen.add(key);
        uniq.push(doc);
        if (uniq.length >= RAG_CONFIG.topK) break;
    }
    const examples = uniq.map(d =>
        `- "${d.name}" → category: ${d.category}, payment: ${d.paymentMethod || 'Cash'}`
    ).join('\n');
    return `\n\nPREVIOUS SIMILAR EXPENSES FROM THIS USER (follow the same category and payment conventions when the new expense looks similar):\n${examples}`;
}

function ragBuildRecentContext(limit = 10) {
    if (!_ragIndex || _ragIndex.docs.length === 0) return '';
    const recent = [..._ragIndex.docs]
        .sort((a, b) => {
            const da = a.date instanceof Date ? a.date.getTime() : 0;
            const db = b.date instanceof Date ? b.date.getTime() : 0;
            return db - da;
        })
        .slice(0, limit);
    const examples = recent.map(d =>
        `- "${d.name}" → category: ${d.category}, payment: ${d.paymentMethod || 'Cash'}`
    ).join('\n');
    return `\n\nUSER'S RECENT EXPENSE PATTERNS (for context — match category/payment style):\n${examples}`;
}

/* ═══════════════════════════════════════════════════
   AUTH + ROUTING
   — Popup everywhere a popup can open: browser tabs AND
     home-screen apps (iOS opens it in an in-app browser,
     Android in a Custom Tab).
   — Redirect only for in-app browsers or when the popup
     is blocked. signInWithRedirect relies on storage in a
     third-party iframe on authDomain (firebaseapp.com ≠
     navajitd.github.io), which Safari 16.1+, Firefox 109+
     and Chrome 115+ block: the user comes back from
     Google to the login screen. Firebase docs:
     /docs/auth/web/redirect-best-practices
   ═══════════════════════════════════════════════════ */

/* Environments where a popup can't work at all */
function shouldUseRedirect() {
    // In-app browsers (Instagram, Facebook, etc.) — popups often fail
    const ua = navigator.userAgent || '';
    return /FBAN|FBAV|Instagram|Line\/|Twitter|MicroMessenger/i.test(ua);
}

/* Fallback: if Firebase auth doesn't resolve within 5s, show the login screen.
   (auth.getRedirectResult() is deliberately not called — it can block
   onAuthStateChanged indefinitely in cookie-restricted environments.) */
let authResolved = false;
const authFallbackTimer = setTimeout(() => {
    if (!authResolved) {
        console.warn('[Auth] Timeout — showing login screen as fallback');
        document.getElementById('authLoading').style.display = 'none';
        document.getElementById('loginScreen').style.display = 'flex';
    }
}, 5000);

auth.onAuthStateChanged(async user => {
    authResolved = true;
    clearTimeout(authFallbackTimer);
    // Hide auth loading regardless
    document.getElementById('authLoading').style.display = 'none';
    authRedirectPending = false;

    if (user) {
        currentUser = user;
        document.getElementById('loginScreen').style.display = 'none';
        document.getElementById('userMenu').style.display = 'flex';
        document.getElementById('userAvatar').src = user.photoURL || '';

        try {
            // Offline boot: skip the network round-trip and serve from
            // IndexedDB cache instantly. Online: normal server fetch.
            const readOpts = navigator.onLine ? {} : { source: 'cache' };
            const profileDoc = await db.collection('users').doc(user.uid).get(readOpts);
            if (profileDoc.exists) {
                userProfile = profileDoc.data();
                if (!userProfile.learnedKeywords) userProfile.learnedKeywords = {};
                rebuildEffectiveKeywords();
                applyUserProfile();
                document.getElementById('mainApp').style.display = 'block';
                initApp();
            } else {
                const statsDoc = await db.collection('metadata').doc('stats').get();
                const userCount = statsDoc.exists ? (statsDoc.data().userCount || 0) : 0;
                if (userCount >= 15) {
                    document.getElementById('capScreen').style.display = 'flex';
                    return;
                }
                initOnboarding();
                document.getElementById('onboardingScreen').style.display = 'block';
                document.getElementById('onboardingScreen').classList.add('active');
            }
        } catch (err) {
            toast('Error loading profile: ' + err.message, 'error');
            console.error(err);
        }
        return;
    }

    // No user
    currentUser = null; userProfile = null;
    logFilters = emptyLogFilters();
    document.getElementById('loginScreen').style.display = 'flex';
    document.getElementById('mainApp').style.display = 'none';
    document.getElementById('onboardingScreen').style.display = 'none';
    document.getElementById('capScreen').style.display = 'none';
    document.getElementById('userMenu').style.display = 'none';
});

function signInWithGoogle() {
    const provider = new firebase.auth.GoogleAuthProvider();
    const loginBtn = document.querySelector('.login-btn');
    if (loginBtn) { loginBtn.disabled = true; loginBtn.style.opacity = '0.6'; }

    if (shouldUseRedirect()) {
        // In-app browser: popups don't work there
        document.getElementById('loginScreen').style.display = 'none';
        document.getElementById('authLoading').style.display = 'flex';
        authRedirectPending = true;
        auth.signInWithRedirect(provider);
        return;
    }

    // Default (browser tabs and home-screen apps): popup, opened
    // synchronously from the tap so it isn't blocked
    auth.signInWithPopup(provider).then(() => {
        // onAuthStateChanged handles the rest
    }).catch(e => {
        const code = e.code || '';

        // Popup blocked or unsupported → fall back to redirect
        if (code === 'auth/popup-blocked' ||
            code === 'auth/operation-not-supported-in-this-environment' ||
            code === 'auth/internal-error') {
            console.log('[Auth] Popup failed (' + code + '), falling back to redirect');
            document.getElementById('loginScreen').style.display = 'none';
            document.getElementById('authLoading').style.display = 'flex';
            authRedirectPending = true;
            auth.signInWithRedirect(provider);
            return;
        }

        // User closed popup — just re-enable button
        if (code === 'auth/popup-closed-by-user' || code === 'auth/popup-closed-by-browser' || code === 'auth/cancelled-popup-request') {
            if (loginBtn) { loginBtn.disabled = false; loginBtn.style.opacity = '1'; }
            return;
        }

        if (code === 'auth/network-request-failed') {
            toast('Network error — check your connection', 'error');
        } else {
            toast('Sign-in failed: ' + e.message, 'error');
        }
        if (loginBtn) { loginBtn.disabled = false; loginBtn.style.opacity = '1'; }
    });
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

function handleProfileSheetClick(e) {
    if (e.target === document.getElementById('profileSheet')) closeProfileSheet();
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
        return `<div class="pm-row" data-card="${escAttr(c)}">
            <span aria-hidden="true">💳</span>
            <div class="pm-main"><div class="pm-name">${esc(c)}</div><div class="pm-meta">${meta}</div></div>
            <button class="pm-action" onclick="editProfileCard(${i})" aria-label="Edit ${escAttr(c)}">Edit</button>
            <button class="pm-action pm-remove" onclick="removeProfilePaymentMethod('card', ${i})" aria-label="Remove ${escAttr(c)}">✕</button>
        </div>`;
    }).join('');
    const otherRows = others.map((m, i) => `<div class="pm-row" data-method="${escAttr(m)}">
            <div class="pm-main"><div class="pm-name">${esc(m)}</div></div>
            <button class="pm-action pm-remove" onclick="removeProfilePaymentMethod('method', ${i})" aria-label="Remove ${escAttr(m)}">✕</button>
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

function openPaymentMethodForm() {
    _pmEditingCard = null;
    document.getElementById('pmFormTitle').textContent = 'New payment method';
    setPmFormFields();
    document.getElementById('pmForm').style.display = 'block';
    document.getElementById('profileAddPmBtn').style.display = 'none';
    setTimeout(() => document.getElementById('pmName').focus(), 50);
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
    setTimeout(() => document.getElementById('pmStatementDay').focus(), 50);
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
    return db.collection('users').doc(currentUser.uid).update(patch);
}

// Optimistic: update local state + UI now, write in the background
// (offline writes stay queued by Firestore), roll back on a real error.
function commitProfilePatch(patch, successMsg) {
    const prev = {
        paymentMethods: userProfile.paymentMethods,
        creditCards: userProfile.creditCards,
        cardDetails: userProfile.cardDetails,
    };
    Object.assign(userProfile, patch);
    applyUserProfile();
    updateBillingInfo();
    updateEditBillingInfo();
    renderProfileSheet();
    toast(successMsg, 'success');
    noteWrite();
    let write;
    try { write = Promise.resolve(persistProfileUpdate(patch)); }
    catch (err) { write = Promise.reject(err); }
    return write.then(() => true, err => {
        Object.assign(userProfile, prev);
        applyUserProfile();
        updateBillingInfo();
        updateEditBillingInfo();
        renderProfileSheet();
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
        const el = document.getElementById(PM_FIELD_IDS[first]);
        if (el) el.focus();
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
    document.getElementById('onboardPayments').innerHTML =
        DEFAULT_PAYMENTS.map(p => `<span class="chip" onclick="this.classList.toggle('selected'); updateCCVisibility();">${p}</span>`).join('');
    document.getElementById('onboardCategories').innerHTML =
        DEFAULT_CATEGORIES.map(c => `<span class="chip" onclick="this.classList.toggle('selected'); renderOnboardThemes();">${c}</span>`).join('');
    onboardCards = [];
    resetOnboardCardForm();
    renderOnboardCards();
    onboardThemeMap = JSON.parse(JSON.stringify(DEFAULT_THEMES));
    renderOnboardThemes();
    updateCCVisibility();
}

function updateCCVisibility() {
    const payments = getSelectedChips('onboardPayments');
    const hasCC = payments.some(p => p.toLowerCase().includes('credit card'));
    document.getElementById('onboardCCSection').style.display = hasCC ? 'block' : 'none';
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
    chip.className = 'chip selected';
    chip.textContent = val;
    chip.onclick = () => { chip.classList.toggle('selected'); if (gridId === 'onboardPayments') updateCCVisibility(); if (gridId === 'onboardCategories') renderOnboardThemes(); };
    grid.appendChild(chip);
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
        const el = document.getElementById(OB_FIELD_IDS[Object.keys(res.errors)[0]]);
        if (el) el.focus();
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
        `<div class="pm-row" data-card="${escAttr(c.name)}">
            <span aria-hidden="true">💳</span>
            <div class="pm-main"><div class="pm-name">${esc(c.name)}</div><div class="pm-meta">${cardMetaHtml(c)}</div></div>
            <button class="pm-action pm-remove" onclick="removeOnboardCard(${i})" aria-label="Remove ${escAttr(c.name)}">✕</button>
        </div>`
    ).join('');
}

// Pure: payment fields for a brand-new profile.
function buildOnboardingPaymentFields(payments, cards) {
    const hasCC = payments.some(p => p.toLowerCase().includes('credit card'));
    const list = hasCC ? cards : [];
    return {
        paymentMethods: [...payments],
        creditCards: list.map(c => c.name),
        cardDetails: list.map(c => ({ name: c.name, statementDay: c.statementDay, dueDay: c.dueDay, last4: c.last4 || '' })),
    };
}

function renderOnboardThemes() {
    const sel = getSelectedChips('onboardCategories');
    document.getElementById('onboardThemes').innerHTML = Object.entries(onboardThemeMap).map(([theme, cats]) => {
        const active = cats.filter(c => sel.includes(c));
        return `<div style="margin-bottom:0.8rem;">
        <div style="display:flex;align-items:center;gap:0.4rem;margin-bottom:0.3rem;">
            <strong style="font-size:0.82rem;">${esc(theme)}</strong>
            <button class="suggestion-remove" onclick="removeTheme('${esc(theme)}')">✕</button>
        </div>
        <div style="font-size:0.78rem;color:var(--muted-color);">
            ${active.length > 0 ? active.join(', ') : '<em>No matching categories</em>'}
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
function removeTheme(n) { delete onboardThemeMap[n]; renderOnboardThemes(); }
function getSelectedChips(gridId) {
    return [...document.getElementById(gridId).querySelectorAll('.chip.selected')].map(c => c.textContent);
}

async function saveOnboarding() {
    const btn = document.getElementById('onboardSaveBtn');
    btn.disabled = true; btn.textContent = 'Saving...';
    const payments = getSelectedChips('onboardPayments');
    const categories = getSelectedChips('onboardCategories');

    if (payments.length === 0) { toast('Select at least one payment method', 'error'); btn.disabled = false; btn.textContent = 'Save & Start Tracking'; return; }
    if (categories.length === 0) { toast('Select at least one category', 'error'); btn.disabled = false; btn.textContent = 'Save & Start Tracking'; return; }

    const hasCC = payments.some(p => p.toLowerCase().includes('credit card'));
    // A half-typed card counts: add it, or stop and show what's missing.
    if (hasCC && onboardCardFormTouched() && !addOnboardCard()) { toast('Finish the card details or clear them', 'error'); btn.disabled = false; btn.textContent = 'Save & Start Tracking'; return; }
    if (hasCC && onboardCards.length === 0) { toast('Add at least one credit card', 'error'); btn.disabled = false; btn.textContent = 'Save & Start Tracking'; return; }

    const themes = {};
    for (const [t, cats] of Object.entries(onboardThemeMap)) {
        const f = cats.filter(c => categories.includes(c));
        if (f.length > 0) themes[t] = f;
    }
    const themed = new Set(Object.values(themes).flat());
    const unthemed = categories.filter(c => !themed.has(c));
    if (unthemed.length > 0) themes['Other'] = unthemed;

    const profile = {
        displayName: currentUser.displayName || '',
        email: currentUser.email || '',
        photoURL: currentUser.photoURL || '',
        ...buildOnboardingPaymentFields(payments, onboardCards),
        categories: categories,
        themes: themes,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    try {
        const statsRef = db.collection('metadata').doc('stats');
        await db.runTransaction(async (tx) => {
            const statsDoc = await tx.get(statsRef);
            const userCount = statsDoc.exists ? (statsDoc.data().userCount || 0) : 0;
            if (userCount >= 15) {
                throw new Error('USER_CAP_REACHED');
            }
            tx.set(db.collection('users').doc(currentUser.uid), profile);
            tx.set(statsRef, { userCount: userCount + 1 }, { merge: true });
        });
        userProfile = profile;
        if (!userProfile.learnedKeywords) userProfile.learnedKeywords = {};
        rebuildEffectiveKeywords();
        applyUserProfile();
        document.getElementById('onboardingScreen').style.display = 'none';
        document.getElementById('mainApp').style.display = 'block';
        toast('Setup complete!', 'success');
        initApp();
    } catch (err) {
        if (err.message === 'USER_CAP_REACHED') {
            document.getElementById('onboardingScreen').style.display = 'none';
            document.getElementById('capScreen').style.display = 'flex';
            return;
        }
        toast('Error: ' + err.message, 'error');
    } finally {
        btn.disabled = false; btn.textContent = 'Save & Start Tracking';
    }
}

/* ═══════════════════════════════════════════════════
   Credit card selection persistence (localStorage)
   ═══════════════════════════════════════════════════ */
function getLastSelectedCard() {
    try { return localStorage.getItem('lastSelectedCard') || null; } catch { return null; }
}
function saveLastSelectedCard(cardName) {
    try { localStorage.setItem('lastSelectedCard', cardName); } catch { }
}
function getLastUsedDate() {
    try {
        const raw = localStorage.getItem('lastUsedDate');
        if (!raw) return null;
        const { date, ts } = JSON.parse(raw);
        if (Date.now() - ts > 5 * 60 * 1000) return null; // stale — fall back to today
        return date;
    } catch { return null; }
}
function saveLastUsedDate(dateStr) {
    try { localStorage.setItem('lastUsedDate', JSON.stringify({ date: dateStr, ts: Date.now() })); } catch { }
}

function applyUserProfile() {
    if (!userProfile) return;

    const catSelect = document.getElementById('expCategory');
    catSelect.innerHTML = (userProfile.categories || DEFAULT_CATEGORIES).map(c => `<option value="${escAttr(c)}">${esc(c)}</option>`).join('');

    const paySelect = document.getElementById('expPayment');
    const prevPay = paySelect.value;
    paySelect.innerHTML = (userProfile.paymentMethods || DEFAULT_PAYMENTS).map(p => `<option value="${escAttr(p)}">${esc(p)}</option>`).join('');
    if (prevPay && Array.from(paySelect.options || []).some(o => o.value === prevPay)) paySelect.value = prevPay;

    const ccNames = getCardNames();
    const storedCard = getLastSelectedCard();
    // A remembered card that has since been removed must not leave every radio unchecked.
    const lastCard = storedCard && ccNames.includes(storedCard) ? storedCard : null;
    document.getElementById('cardPickerRadios').innerHTML = ccNames.map((n, i) => {
        const isChecked = lastCard ? (n === lastCard) : (i === 0);
        return `<label style="display:flex;align-items:center;gap:0.35rem;cursor:pointer;font-size:0.88rem;text-transform:none;">
        <input type="radio" name="cardType" value="${escAttr(n)}" style="accent-color:var(--accent-color);" ${isChecked ? 'checked' : ''} onchange="saveLastSelectedCard(this.value); updateBillingInfo();"> ${esc(n)}
    </label>`;
    }).join('');

    const editCatSelect = document.getElementById('editExpCategory');
    editCatSelect.innerHTML = (userProfile.categories || DEFAULT_CATEGORIES).map(c => `<option value="${escAttr(c)}">${esc(c)}</option>`).join('');

    const editPaySelect = document.getElementById('editExpPayment');
    const prevEditPay = editPaySelect.value;
    const payments = userProfile.paymentMethods || DEFAULT_PAYMENTS;
    let editPayOptions = payments.map(p => `<option value="${escAttr(p)}">${esc(p)}</option>`).join('');
    if (ccNames.length > 0) {
        ccNames.forEach(n => {
            editPayOptions += `<option value="CC - ${escAttr(n)}">CC - ${esc(n)}</option>`;
        });
    }
    editPaySelect.innerHTML = editPayOptions;
    if (prevEditPay && Array.from(editPaySelect.options || []).some(o => o.value === prevEditPay)) editPaySelect.value = prevEditPay;

    document.getElementById('editCardPickerRadios').innerHTML = ccNames.map((n, i) => {
        const isChecked = lastCard ? (n === lastCard) : (i === 0);
        return `<label style="display:flex;align-items:center;gap:0.35rem;cursor:pointer;font-size:0.88rem;text-transform:none;">
        <input type="radio" name="editCardType" value="${escAttr(n)}" style="accent-color:var(--accent-color);" ${isChecked ? 'checked' : ''} onchange="saveLastSelectedCard(this.value); updateEditBillingInfo();"> ${esc(n)}
    </label>`;
    }).join('');

    if (userProfile.themes) {
        window._profileThemes = userProfile.themes;
        const legend = document.getElementById('themeLegend');
        if (legend) {
            legend.innerHTML = Object.entries(userProfile.themes)
                .map(([t, cats]) => `<strong>${t}:</strong> ${cats.join(', ')}`).join('<br><br>');
        }
    }
}

/* ═══════════════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════════════ */
function initApp() {
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    document.getElementById('expDate').value = getLastUsedDate() || todayStr;

    document.getElementById('expPayment').addEventListener('change', updateBillingInfo);
    document.getElementById('expPayment').addEventListener('change', () => { _paymentUserSet = true; });
    document.getElementById('expDate').addEventListener('change', updateBillingInfo);
    document.getElementById('expCategory').addEventListener('change', () => applyPaymentSuggestion());
    updateBillingInfo();

    document.getElementById('editExpPayment').addEventListener('change', updateEditBillingInfo);
    document.getElementById('editExpDate').addEventListener('change', updateEditBillingInfo);

    let autoTimer = null;
    document.getElementById('expName').addEventListener('input', function () {
        clearTimeout(autoTimer);
        autoTimer = setTimeout(() => {
            const m = autoCategory(this.value);
            lastAutoSuggestedCategory = m;
            if (m) {
                document.getElementById('expCategory').value = m;
                applyPaymentSuggestion();
            }
        }, 150);
    });

    renderSuggestionsBanner();
    loadExpenses();
    checkIncomingShare();
    initMicBtn();
    initPasteZone();
    startFloatAnimation();
}

/* ═══════════════════════════════════════════════════
   FIRESTORE
   ═══════════════════════════════════════════════════ */
function getCollection() {
    return db.collection('users').doc(currentUser.uid).collection('expenses');
}

async function loadExpenses() {
    try {
        const readOpts = navigator.onLine ? {} : { source: 'cache' };
        const snap = await getCollection().orderBy('date', 'desc').get(readOpts);
        allExpenses = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        allExpenses.forEach(e => {
            if (e.date && e.date.toDate) e.date = e.date.toDate();
            else if (typeof e.date === 'string') e.date = new Date(e.date);
            if (e.timestamp && e.timestamp.toDate) e.timestamp = e.timestamp.toDate();
        });
        sortExpenses();
        buildRagIndex();
        renderRecent();
        initFilters();
        refreshAnalytics();
        renderGoals();
        // First open of a new month → month-in-review takes precedence over
        // the goal-risk pop-up so only one modal appears at a time.
        if (!maybeShowMonthlySummary()) maybeShowGoalRiskPopups();
    } catch (err) {
        toast('Failed to load expenses', 'error');
        console.error(err);
    }
}

function sortExpenses() {
    allExpenses.sort((a, b) => {
        const da = a.date.getTime(), db2 = b.date.getTime();
        if (db2 !== da) return db2 - da;
        const ta = a.timestamp ? a.timestamp.getTime() : 0;
        const tb = b.timestamp ? b.timestamp.getTime() : 0;
        return tb - ta;
    });
}

/* ═══════════════════════════════════════════════════
   ACTIVE DAYS — Skip gaps of 3+ consecutive non-
   expense days in daily average calculations.
   ═══════════════════════════════════════════════════ */
function countActiveDays(expenses) {
    if (expenses.length === 0) return 1;

    // Get sorted unique calendar days (midnight-normalised timestamps)
    const uniqueDays = [...new Set(expenses.map(e => {
        const d = e.date instanceof Date ? e.date : new Date(e.date);
        return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    }))].sort((a, b) => a - b);

    if (uniqueDays.length === 0) return 1;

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
    return Math.max(1, active);
}

/* ═══════════════════════════════════════════════════
   ADD EXPENSE (Optimistic UI)
   ═══════════════════════════════════════════════════ */
async function addExpense() {
    const name = document.getElementById('expName').value.trim();
    const category = document.getElementById('expCategory').value;
    const payment = document.getElementById('expPayment').value;
    const amount = parseFloat(document.getElementById('expAmount').value);
    const dateStr = document.getElementById('expDate').value;
    const shared = document.getElementById('expShared').checked;

    if (!name) { toast('Enter an expense name', 'error'); return; }
    if (!amount || amount <= 0) { toast('Enter a valid amount', 'error'); return; }
    if (!dateStr) { toast('Select a date', 'error'); return; }

    saveLastUsedDate(dateStr);

    const suggestedAtSubmit = autoCategory(name);
    const userOverrode = suggestedAtSubmit && category !== suggestedAtSubmit;
    if (userOverrode) {
        logManualCategory(name, category);
    }
    lastAutoSuggestedCategory = null;

    const dateObj = new Date(dateStr + 'T00:00:00');
    let finalAmount = amount, originalAmount = amount;
    if (shared) {
        const s = parseFloat(document.getElementById('splitAmount').value);
        if (s > 0) finalAmount = s;
    }

    const selectedCard = payment === 'Credit card'
        ? (document.querySelector('input[name="cardType"]:checked')?.value || 'Card')
        : null;
    const resolvedPayment = selectedCard ? 'CC - ' + selectedCard : payment;

    const docData = {
        expenseName: name, category, amount: finalAmount, originalAmount,
        date: dateObj,
        month: dateObj.toLocaleString('en', { month: 'long' }),
        year: dateObj.getFullYear(),
        paymentMethod: resolvedPayment,
        shared: shared ? 'Yes' : 'No',
        billingCycle: selectedCard ? getBillingCycle(dateObj, selectedCard) : '',
        manuallyCategorized: userOverrode,
        timestamp: new Date()
    };
    if (shared) {
        docData.splitBetween = parseInt(document.getElementById('splitCount').value) || 2;
        docData.splitAmount = finalAmount;
    }

    // Generate the Firestore ID locally so subsequent edits/deletes
    // (including offline ones) can target the same doc by ID. Firestore's
    // IndexedDB persistence queues the .set() and replays it on reconnect.
    const docRef = getCollection().doc();
    allExpenses.unshift({ id: docRef.id, ...docData });
    sortExpenses();
    buildRagIndex();
    renderRecent();
    renderGoals();

    noteWrite();
    docRef.set({
        ...docData,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    }).catch(err => {
        // Note: while offline, this promise stays pending (does NOT reject)
        // because Firestore queues the write. It only rejects on real errors
        // like permission denied.
        toast('Sync failed: ' + err.message, 'error');
        console.error(err);
    });

    // If there are queued items, advance to the next one
    if (_formQueue.length > 0) {
        const next = _formQueue.shift();
        toast('Saved! Next expense…', 'success');
        resetForm();
        populateFormFromParsed(next);
        updateQueueUI();
        setTimeout(() => document.getElementById('expName').focus(), 80);
    } else {
        const wasQueue = _formQueueTotal > 1;
        toast(wasQueue ? 'All expenses saved!' : 'Expense added!', 'success');
        resetForm();
        resetQueueUI();
        closeFormSheet();
        // Pace nudge overrides the "added" toast only when there's a goal signal.
        notifyGoalAfterLog(category);
    }
}

/* ═══════════════════════════════════════════════════
   FORM HELPERS
   ═══════════════════════════════════════════════════ */
function resetForm() {
    document.getElementById('expName').value = '';
    lastAutoSuggestedCategory = null;
    _paymentUserSet = false;
    document.getElementById('expAmount').value = '';
    document.getElementById('expCategory').selectedIndex = 0;
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    document.getElementById('expDate').value = getLastUsedDate() || todayStr;
    document.getElementById('expShared').checked = false;
    const lastCard = getLastSelectedCard();
    if (lastCard) {
        const radio = document.querySelector(`input[name="cardType"][value="${lastCard}"]`);
        if (radio) radio.checked = true;
    } else {
        const first = document.querySelector('input[name="cardType"]');
        if (first) first.checked = true;
    }
    toggleShared();
    applyPaymentSuggestion();
    updateBillingInfo();
}
function toggleShared() {
    const s = document.getElementById('expShared').checked;
    document.getElementById('splitFields').classList.toggle('show', s);
    if (s) updateSplit();
}
function updateSplit() {
    const a = parseFloat(document.getElementById('expAmount').value) || 0;
    const c = parseInt(document.getElementById('splitCount').value) || 2;
    const sp = c > 0 ? (a / c) : 0;
    document.getElementById('splitAmount').value = sp.toFixed(2);
    document.getElementById('splitInfo').textContent = a > 0 ? `₹${a.toFixed(2)} ÷ ${c} = ₹${sp.toFixed(2)}` : '';
}
function updateBillingInfo() {
    const p = document.getElementById('expPayment').value;
    const d = document.getElementById('expDate').value;
    const el = document.getElementById('billingInfo');
    const cp = document.getElementById('cardPicker');
    if (p === 'Credit card' && d) {
        const card = document.querySelector('input[name="cardType"]:checked')?.value || null;
        el.textContent = describeBillingCycle(new Date(d + 'T00:00:00'), card);
        el.style.display = 'block';
        cp.style.display = 'block';
    } else {
        el.style.display = 'none';
        cp.style.display = 'none';
    }
}

function toggleEditShared() {
    const s = document.getElementById('editExpShared').checked;
    document.getElementById('editSplitFields').classList.toggle('show', s);
    if (s) updateEditSplit();
}
function updateEditSplit() {
    const a = parseFloat(document.getElementById('editExpAmount').value) || 0;
    const c = parseInt(document.getElementById('editSplitCount').value) || 2;
    const sp = c > 0 ? (a / c) : 0;
    document.getElementById('editSplitAmount').value = sp.toFixed(2);
    document.getElementById('editSplitInfo').textContent = a > 0 ? `₹${a.toFixed(2)} ÷ ${c} = ₹${sp.toFixed(2)}` : '';
}
function updateEditBillingInfo() {
    const p = document.getElementById('editExpPayment').value;
    const d = document.getElementById('editExpDate').value;
    const el = document.getElementById('editBillingInfo');
    const cp = document.getElementById('editCardPicker');
    if (p === 'Credit card' && d) {
        const card = document.querySelector('input[name="editCardType"]:checked')?.value || null;
        el.textContent = describeBillingCycle(new Date(d + 'T00:00:00'), card);
        el.style.display = 'block';
        cp.style.display = 'block';
    } else {
        el.style.display = 'none';
        cp.style.display = 'none';
    }
}

/* ═══════════════════════════════════════════════════
   SMART CAPTURE — voice / paste / image → form sheet
   ═══════════════════════════════════════════════════ */

let voiceRecognition = null;
let voiceActive = false;
let holdMode = false;
let holdTimer = null;
let _lastTranscript = '';
let _userStopped = false;        // true only when user explicitly taps stop
let _pendingFinalize = false;    // guards against double-finalize (onend + safety timeout)
let _finalizeTimer = null;       // safety timeout for browsers that never fire onend
let _formQueue = [];             // sequential review queue for multi-payment expenses
let _formQueueTotal = 0;         // total items in current queue batch

const HOLD_THRESHOLD = 400; // ms — longer press = hold-to-talk

/* ── Permission modal ── */
function showPermissionModal(type) {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isAndroid = /Android/.test(navigator.userAgent);
    const titles = { mic: 'Microphone access denied', camera: 'Camera access denied' };
    let body = '';
    if (type === 'mic') {
        if (isIOS) body = 'Go to Settings → Privacy & Security → Microphone and enable access for this app.';
        else if (isAndroid) body = 'Tap the lock icon in the address bar → Permissions → Microphone → Allow.';
        else body = 'Please allow microphone access in your browser settings and reload.';
    } else {
        if (isIOS) body = 'Go to Settings → Privacy & Security → Camera and enable access for this app.';
        else if (isAndroid) body = 'Tap the lock icon in the address bar → Permissions → Camera → Allow.';
        else body = 'Please allow camera access in your browser settings and reload.';
    }
    document.getElementById('permModalTitle').textContent = titles[type] || 'Permission required';
    document.getElementById('permModalBody').textContent = body;
    document.getElementById('permModal').style.display = 'flex';
}

function closePermModal() {
    document.getElementById('permModal').style.display = 'none';
}

function openDeviceSettings() {
    closePermModal();
    // iOS Safari/PWA: app-settings: opens the Settings app
    if (/iPad|iPhone|iPod/.test(navigator.userAgent)) {
        window.location.href = 'app-settings:';
    }
    // Android: no reliable URL scheme — instructions already shown in modal
}

/* ── Photo CTA with permission check ── */
function handlePhotoCTA() {
    // Click must be synchronous — async/await breaks the iOS user-gesture chain
    document.getElementById('imageCapture').click();
    // Background check: show modal if camera is already denied
    if (navigator.permissions) {
        navigator.permissions.query({ name: 'camera' })
            .then(r => { if (r.state === 'denied') showPermissionModal('camera'); })
            .catch(() => {});
    }
}

/* ── Float animation ── */
function startFloatAnimation() {
    const items = [
        { id: 'micFloat', phase: 0 },
        { id: 'arcPhoto', phase: Math.PI * 0.5 },
        { id: 'arcPaste', phase: Math.PI },
        { id: 'arcForm', phase: Math.PI * 1.5 },
    ];
    const baseFreq = 0.10; // Hz
    const ampY = 9, ampX = 5;

    function tick(t) {
        const s = t / 1000;
        items.forEach(({ id, phase }) => {
            const el = document.getElementById(id);
            if (!el) return;
            const fy = ampY * Math.sin(2 * Math.PI * baseFreq * s + phase)
                + ampY * 0.28 * Math.sin(2 * Math.PI * baseFreq * 2.3 * s + phase * 1.2);
            const fx = ampX * Math.sin(2 * Math.PI * baseFreq * 1.4 * s + phase + 0.9);
            el.style.setProperty('--fx', fx.toFixed(2) + 'px');
            el.style.setProperty('--fy', fy.toFixed(2) + 'px');
        });
        requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
}

function initMicBtn() {
    const btn = document.getElementById('micBtn');

    btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);

        if (voiceActive && !holdMode) {
            // Toggle mode: second tap stops
            stopVoiceAndProcess();
            return;
        }

        if (!voiceActive) {
            holdMode = false;
            startVoiceRecognition();
            holdTimer = setTimeout(() => {
                holdMode = true;
                setMicStatus('Hold… release to stop');
            }, HOLD_THRESHOLD);
        }
    });

    btn.addEventListener('pointerup', () => {
        clearTimeout(holdTimer);
        if (holdMode && voiceActive) {
            holdMode = false;
            stopVoiceAndProcess();
        }
        // else: toggle mode — keep recording until next tap
    });

    btn.addEventListener('pointercancel', () => {
        clearTimeout(holdTimer);
        holdMode = false;
        if (voiceActive) stopVoiceAndProcess();
    });
}

// Accumulated transcript fragments across auto-restarts
let _accumulatedTranscript = '';

function setupVoiceHandlers(rec) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

    rec.onstart = () => {
        voiceActive = true;
        document.getElementById('micBtn').classList.add('listening');
        setMicStatus('Listening…');
    };

    rec.onresult = e => {
        const finalParts = Array.from(e.results).filter(r => r.isFinal).map(r => r[0].transcript);
        const interimParts = Array.from(e.results).filter(r => !r.isFinal).map(r => r[0].transcript);
        const sessionTranscript = [...finalParts, ...interimParts].join(' ').trim();
        const combined = (_accumulatedTranscript + ' ' + sessionTranscript).trim();
        if (combined) _lastTranscript = combined;
        if (_lastTranscript) {
            const short = _lastTranscript.length > 80 ? _lastTranscript.substring(0, 80) + '…' : _lastTranscript;
            setMicStatus('"' + short + '"');
        }
    };

    rec.onerror = e => {
        // Recoverable glitches: let onend decide (auto-restart if not user-stopped,
        // otherwise finalize with whatever transcript we have).
        if (e.error === 'no-speech' || e.error === 'audio-capture' || e.error === 'aborted') {
            return;
        }
        // Terminal errors: prevent auto-restart and surface error.
        _userStopped = true;
        clearTimeout(holdTimer);
        holdMode = false;
        if (e.error === 'not-allowed') {
            showPermissionModal('mic');
        } else {
            setCaptureStatus('Voice error: ' + e.error, 'error');
        }
    };

    rec.onend = () => {
        // Auto-restart path: browsers (especially mobile) fire onend prematurely
        // even with continuous=true. Only restart if the user has NOT tapped stop.
        if (voiceActive && !_userStopped) {
            _accumulatedTranscript = _lastTranscript;
            try {
                voiceRecognition = new SR();
                voiceRecognition.lang = VOICE_LANGS[currentVoiceLangIdx].code;
                voiceRecognition.interimResults = true;
                voiceRecognition.maxAlternatives = 1;
                voiceRecognition.continuous = true;
                setupVoiceHandlers(voiceRecognition);
                voiceRecognition.start();
                return;
            } catch (err) {
                // Restart failed — fall through to finalize.
            }
        }
        // Terminal end: finalize with whatever transcript was accumulated.
        // onend fires AFTER any final onresult, so _lastTranscript is populated
        // by now even for engines that only emit results on stop (e.g. bn-IN).
        finalizeVoiceCapture();
    };
}

function startVoiceRecognition() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
        setCaptureStatus('Voice not supported in this browser', 'error');
        return;
    }
    if (voiceRecognition) return; // already running — ignore duplicate taps
    _lastTranscript = '';
    _accumulatedTranscript = '';
    _userStopped = false;
    _pendingFinalize = false;
    clearTimeout(_finalizeTimer);
    _finalizeTimer = null;
    voiceRecognition = new SR();
    voiceRecognition.lang = VOICE_LANGS[currentVoiceLangIdx].code;
    voiceRecognition.interimResults = true;
    voiceRecognition.maxAlternatives = 1;
    voiceRecognition.continuous = true;
    setupVoiceHandlers(voiceRecognition);
    try {
        voiceRecognition.start();
    } catch (err) {
        voiceRecognition = null;
        voiceActive = false;
        setCaptureStatus('Voice error: ' + (err.message || err), 'error');
        setMicStatus('Tap to speak');
    }
}

function stopVoiceAndProcess() {
    if (_userStopped) return; // already stopping — ignore repeat taps
    _userStopped = true;
    clearTimeout(holdTimer);
    holdMode = false;
    document.getElementById('micBtn').classList.remove('listening');
    // Keep the current mic status (which may be showing an interim transcript).
    // Only swap to "Processing…" if we have nothing yet, so the user knows we're
    // waiting for the engine's final result (critical for bn-IN / hi-IN).
    if (!_lastTranscript) setMicStatus('Processing…');
    if (voiceRecognition) {
        try { voiceRecognition.stop(); } catch (e) { }
        // Do NOT null voiceRecognition here — onend will fire and finalize.
    } else {
        finalizeVoiceCapture();
        return;
    }
    // Safety net: if the engine never fires onend (seen on some iOS Safari
    // versions), finalize after 2.5s so the UI never hangs on "Processing…".
    clearTimeout(_finalizeTimer);
    _finalizeTimer = setTimeout(() => {
        if (!_pendingFinalize) finalizeVoiceCapture();
    }, 2500);
}

function finalizeVoiceCapture() {
    if (_pendingFinalize) return;
    _pendingFinalize = true;
    clearTimeout(_finalizeTimer);
    _finalizeTimer = null;
    voiceActive = false;
    voiceRecognition = null;
    document.getElementById('micBtn').classList.remove('listening');
    const transcript = (_lastTranscript || '').trim();
    if (transcript) {
        processVoiceTranscript(transcript);
    } else {
        setMicStatus('Nothing heard — try again');
    }
}

async function processVoiceTranscript(transcript) {
    _lastTranscript = '';
    _accumulatedTranscript = '';
    const short = transcript.length > 50 ? transcript.substring(0, 50) + '…' : transcript;
    setMicStatus('"' + short + '"');
    setCaptureStatus('Parsing…');
    try {
        const parsed = await callGeminiParseText(transcript);
        const direct = await handleParsedExpenses(parsed);
        if (!direct) {
            openFormSheet();
            // Don't override status if queue UI already set it
            if (_formQueueTotal <= 1) {
                setCaptureStatus('Form filled — review and submit', 'success');
            }
        }
        setMicStatus('Tap to speak');
    } catch (err) {
        console.error(err);
        setCaptureStatus('Could not parse: ' + (err.message || 'try again'), 'error');
        setMicStatus('Tap to speak');
    } finally {
        _pendingFinalize = false;
    }
}

function setMicStatus(msg) {
    const el = document.getElementById('micStatus');
    if (el) el.textContent = msg;
}

/* ── Paste sheet ── */
function openPasteZone() {
    document.getElementById('pasteSheet').classList.add('show');
    setTimeout(() => document.getElementById('pasteInput').focus(), 100);
}

function closePasteZone() {
    document.getElementById('pasteSheet').classList.remove('show');
    document.getElementById('pasteInput').value = '';
}

function handlePasteSheetClick(event) {
    if (event.target.id === 'pasteSheet') closePasteZone();
}

function initPasteZone() {
    document.getElementById('pasteInput').addEventListener('paste', async e => {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (const item of items) {
            if (item.type.startsWith('image/')) {
                e.preventDefault();
                const file = item.getAsFile();
                if (!file) continue;
                setCaptureStatus('Compressing image…');
                try {
                    const { base64, mimeType } = await compressImageFile(file);
                    setCaptureStatus('Parsing image…');
                    const parsed = await callGeminiParseImage(base64, mimeType);
                    populateFormFromParsed(parsed);
                    closePasteZone();
                    openFormSheet();
                    setCaptureStatus('Form filled from image — review and submit', 'success');
                } catch (err) {
                    console.error(err);
                    setCaptureStatus('Image error: ' + (err.message || 'try again'), 'error');
                }
                return;
            }
        }
    });
}

async function parsePastedText() {
    const text = document.getElementById('pasteInput').value.trim();
    if (!text) { setCaptureStatus('Paste some text first', 'error'); return; }
    const btn = document.getElementById('parsePasteBtn');
    btn.disabled = true; btn.textContent = 'Parsing…';
    try {
        const parsed = await callGeminiParseText(text);
        await handleParsedExpenses(parsed);
        closePasteZone();
        openFormSheet();
        if (_formQueueTotal <= 1) {
            setCaptureStatus('Form filled — review and submit', 'success');
        }
    } catch (e) {
        console.error('Parse error:', e);
        setCaptureStatus('Could not parse: ' + (e.message || 'unknown error'), 'error');
    } finally {
        btn.disabled = false; btn.textContent = 'Parse →';
    }
}

/* ── Image capture ── */
async function handleImageCapture(event) {
    const file = event.target.files[0];
    if (!file) return;
    setCaptureStatus('Compressing image…');
    try {
        const { base64, mimeType } = await compressImageFile(file);
        setCaptureStatus('Parsing image…');
        const parsed = await callGeminiParseImage(base64, mimeType);
        populateFormFromParsed(parsed);
        openFormSheet();
        setCaptureStatus('Form filled from image — review and submit', 'success');
    } catch (e) {
        console.error('Image parse error:', e);
        setCaptureStatus('Image error: ' + (e.message || 'unknown'), 'error');
    } finally {
        event.target.value = '';
    }
}

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function compressImageFile(file, maxDim = 1024, quality = 0.8) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(img.src);
            let w = img.width, h = img.height;
            if (w > maxDim || h > maxDim) {
                const s = maxDim / Math.max(w, h);
                w = Math.round(w * s);
                h = Math.round(h * s);
            }
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            resolve({ base64: c.toDataURL('image/jpeg', quality).split(',')[1], mimeType: 'image/jpeg' });
        };
        img.onerror = reject;
        img.src = URL.createObjectURL(file);
    });
}

function buildParseSystemInstruction() {
    const categories = (userProfile?.categories || DEFAULT_CATEGORIES).join(', ');
    const payments = (userProfile?.paymentMethods || userProfile?.payments || DEFAULT_PAYMENTS).join(', ');
    const ccNames = userProfile?.creditCards || [];
    const last4Lines = ((userProfile && userProfile.cardDetails) || [])
        .filter(c => c && /^\d{4}$/.test(c.last4 || '') && ccNames.includes(c.name))
        .map(c => `${c.name} ends in ${c.last4}`);
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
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

// Counts distinct amount-like tokens (Arabic + Devanagari + Bengali numerals)
// Used to route multi-expense inputs to the stronger 70B model on first try.
// Map Devanagari (०-९) and Bengali (০-৯) digits to ASCII so amount
// parsing works for vernacular input.
function indicDigitsToAscii(s) {
    return s
        .replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x0966))
        .replace(/[০-৯]/g, d => String(d.charCodeAt(0) - 0x09E6));
}

function countAmountMentions(text) {
    if (!text) return 0;
    const matches = text.match(/[0-9०-९০-৯]+(?:[.,][0-9०-९০-৯]+)?/g) || [];
    return matches.filter(m => parseInt(indicDigitsToAscii(m).replace(/\D/g, ''), 10) >= 5).length;
}

async function callGeminiParseText(text) {
    const system = buildParseSystemInstruction() + ragBuildFewShot(text);
    return applyCardLast4Match(await callExpenseLLM(text, system, true), text);
}

async function callGeminiParseImage(base64Data, mimeType) {
    const system = buildParseSystemInstruction() + ragBuildRecentContext();
    const dataUrl = `data:${mimeType || 'image/jpeg'};base64,${base64Data}`;
    return callExpenseLLM('Extract expense details from this image.', system, true, dataUrl);
}

async function callExpenseLLM(prompt, system, isJson, base64Image, retry = true) {
    // Routing: use the strong 70B model on first try for
    //   (a) Indic / code-mixed input (8B is weak at Hindi/Bengali), and
    //   (b) multi-expense utterances (8B tends to collapse to one item).
    // Everyone else starts on fast Groq 8B (llama-3.1-8b-instant) and falls back to 70B on failure.
    let useStrongFirst = false;
    let useIndic = false;
    let effectiveSystem = system;
    if (!base64Image && isJson) {
        const langInfo = detectLanguageWithConfidence(prompt);
        const amountCount = countAmountMentions(prompt);
        if (langInfo.lang === 'indic') {
            useIndic = true;
            effectiveSystem = system + '\n\nIMPORTANT: The input is in an Indian language (Hindi/Bengali) or code-mixed with English. Always return JSON field values in English.';
        } else if (amountCount >= 2) {
            useStrongFirst = true;
        }
    }

    let provider, model;
    if (base64Image) {
        provider = 'groq';
        model = 'meta-llama/llama-4-scout-17b-16e-instruct';
    } else if (useIndic) {
        // Indic/code-mixed → Cerebras GPT-OSS-120B: large, fast, free-tier, and a
        // currently-live Cerebras model (their qwen-3-32b was deprecated 2026-02).
        // Falls over to Groq 70B automatically if Cerebras is unavailable.
        provider = 'cerebras';
        model = 'gpt-oss-120b';
    } else if (useStrongFirst || !retry) {
        provider = 'groq';
        model = 'llama-3.3-70b-versatile';
    } else {
        provider = 'groq';
        model = 'llama-3.1-8b-instant';
    }

    const res = await fetch(EXPENSES_LLM_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, system: effectiveSystem, isJson, provider, model, max_tokens: 768, ...(base64Image && { base64Image }) })
    });
    let content;
    if (!res.ok) {
        let data; try { data = await res.json(); } catch { data = { error: `HTTP ${res.status}` }; }
        const msg = data.error || '';
        // Any non-image first-try failure → retry with strong Groq model.
        if (retry && !base64Image) {
            console.warn(`[${provider}] HTTP ${res.status} — falling back to Groq 70B:`, msg);
            return callExpenseLLM(prompt, system, isJson, null, false);
        }
        throw new Error(msg || `HTTP ${res.status}`);
    }
    content = (await res.json()).content;

    if (!isJson) return content;
    const parsed = tryParseJson(content);
    if (parsed !== undefined) return parsed;

    // JSON parse failed. Retry once on Groq 70B before giving up.
    if (retry && !base64Image) {
        console.warn(`[${provider}] Non-JSON response — falling back to Groq 70B`);
        return callExpenseLLM(prompt, system, isJson, null, false);
    }
    throw new Error('Model did not return valid JSON: ' + String(content).substring(0, 120));
}

function tryParseJson(content) {
    if (content == null) return undefined;
    if (typeof content === 'object') return content;
    try { return JSON.parse(content); } catch {}
    const clean = content.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
    const match = clean.match(/(\[[\s\S]*\]|\{[\s\S]*\})/);
    if (match) {
        try { return JSON.parse(match[1]); } catch {}
    }
    return undefined;
}

function populateFormFromParsed(parsed) {
    if (!parsed) return;
    if (parsed.name) document.getElementById('expName').value = parsed.name;
    if (parsed.amount && parsed.amount > 0) document.getElementById('expAmount').value = parsed.amount;
    if (parsed.date) document.getElementById('expDate').value = parsed.date;
    // Category
    if (parsed.category) {
        const sel = document.getElementById('expCategory');
        const opt = Array.from(sel.options).find(o => o.value.toLowerCase() === parsed.category.toLowerCase());
        if (opt) sel.value = opt.value;
    }
    // Payment method — handle "CC - <CardName>" by routing to Credit card + selecting the matching radio
    if (parsed.paymentMethod) {
        const raw = String(parsed.paymentMethod).trim();
        const sel = document.getElementById('expPayment');
        const isCC = /^cc\s*-\s*/i.test(raw);
        if (isCC) {
            const ccOpt = Array.from(sel.options).find(o => o.value.toLowerCase() === 'credit card');
            if (ccOpt) sel.value = ccOpt.value;
            const cardName = raw.replace(/^cc\s*-\s*/i, '').trim();
            selectCardRadio(cardName);
        } else {
            const opt = Array.from(sel.options).find(o => o.value.toLowerCase() === raw.toLowerCase());
            if (opt) sel.value = opt.value;
        }
        _paymentUserSet = true;
    } else if (parsed.category) {
        applyPaymentSuggestion();
    }
    updateBillingInfo();
}

// Select the credit-card radio matching `cardName` (case-insensitive, fuzzy contains).
// Falls back to last-used card (already set by resetForm) if no match — no-op in that case.
const CC_GENERIC_WORDS = new Set(['card', 'credit', 'cc', 'creditcard']);
function selectCardRadio(cardName) {
    if (!cardName) return;
    const radios = document.querySelectorAll('input[name="cardType"]');
    if (!radios.length) return;
    const target = cardName.toLowerCase().trim();
    if (!target) return;
    let match = Array.from(radios).find(r => r.value.toLowerCase() === target);
    // Skip fuzzy matching for generic words ("card", "credit") that match too aggressively
    if (!match && !CC_GENERIC_WORDS.has(target) && target.length >= 3) {
        match = Array.from(radios).find(r => {
            const v = r.value.toLowerCase();
            return v.includes(target) || (target.length > v.length && target.includes(v));
        });
    }
    if (match) {
        match.checked = true;
        saveLastSelectedCard(match.value);
    }
}

/* ── Direct-add (multi-expense from parsed array) ── */
function addExpenseDirect(item) {
    const dateStr = item.date || (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; })();
    const dateObj = new Date(dateStr + 'T00:00:00');
    const docData = {
        expenseName: item.name || 'Expense',
        category: item.category || (userProfile?.categories?.[0] || 'Other'),
        amount: item.amount || 0,
        originalAmount: item.amount || 0,
        date: dateObj,
        month: dateObj.toLocaleString('en', { month: 'long' }),
        year: dateObj.getFullYear(),
        paymentMethod: item.paymentMethod || (userProfile?.payments?.[0] || 'UPI'),
        shared: 'No',
        billingCycle: '',
        timestamp: new Date()
    };
    const docRef = getCollection().doc();
    allExpenses.unshift({ id: docRef.id, ...docData });
    renderGoals();
    notifyGoalAfterLog(docData.category);
    noteWrite();
    docRef.set({
        ...docData,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    }).catch(err => console.error('Sync failed:', err));
}

// Returns true if it handled the result directly (no form sheet needed)
async function handleParsedExpenses(parsed) {
    const items = Array.isArray(parsed) ? parsed : [parsed];
    if (items.length === 1) {
        populateFormFromParsed(items[0]);
        return false; // caller should open form sheet
    }

    // Check if all items share the same payment method
    const methods = new Set(items.map(i => (i.paymentMethod || '').toLowerCase()));
    if (methods.size <= 1) {
        // Same payment method → consolidate into a single line item
        const consolidated = {
            name: items.map(i => i.name || 'Expense').join(', '),
            amount: items.reduce((sum, i) => sum + (parseFloat(i.amount) || 0), 0),
            category: items[0].category,
            date: items[0].date,
            paymentMethod: items[0].paymentMethod
        };
        // Truncate name if too long
        if (consolidated.name.length > 60) {
            consolidated.name = consolidated.name.substring(0, 57) + '…';
        }
        populateFormFromParsed(consolidated);
        setCaptureStatus(`${items.length} items consolidated (₹${consolidated.amount}) — review and submit`, 'success');
        return false; // caller opens form sheet
    }

    // Different payment methods → sequential form review
    _formQueue = items.slice(1); // remaining items after the first
    _formQueueTotal = items.length;
    populateFormFromParsed(items[0]);
    updateQueueUI();
    return false; // caller opens form sheet
}

/* ── Queue UI for sequential multi-expense review ── */
function updateQueueUI() {
    const btn = document.getElementById('submitBtn');
    const header = document.querySelector('#expenseSheetPanel .sheet-header h3');
    if (_formQueue.length > 0) {
        const current = _formQueueTotal - _formQueue.length;
        header.textContent = `Expense ${current} of ${_formQueueTotal}`;
        btn.textContent = `Save & Next (${_formQueue.length} left)`;
        setCaptureStatus(`Expense ${current} of ${_formQueueTotal} — review and save`, 'success');
    } else if (_formQueueTotal > 1) {
        // Last item in queue
        const current = _formQueueTotal;
        header.textContent = `Expense ${current} of ${_formQueueTotal}`;
        btn.textContent = 'Save (last one)';
        setCaptureStatus(`Last expense — review and save`, 'success');
    } else {
        header.textContent = 'Add Expense';
        btn.textContent = 'Add Expense';
    }
}

function resetQueueUI() {
    _formQueue = [];
    _formQueueTotal = 0;
    const btn = document.getElementById('submitBtn');
    const header = document.querySelector('#expenseSheetPanel .sheet-header h3');
    header.textContent = 'Add Expense';
    btn.textContent = 'Add Expense';
}

/* ── Form sheet ── */
function openFormSheet() {
    document.getElementById('expenseSheet').classList.add('show');
    document.body.style.overflow = 'hidden';
    setTimeout(() => document.getElementById('expName').focus(), 80);
}

function closeFormSheet() {
    document.getElementById('expenseSheet').classList.remove('show');
    document.body.style.overflow = '';
    // If user closes mid-queue, discard remaining queued items
    if (_formQueue.length > 0) {
        resetQueueUI();
    }
}

function handleSheetOverlayClick(e) {
    if (e.target === document.getElementById('expenseSheet')) closeFormSheet();
}

function setCaptureStatus(msg, type) {
    const el = document.getElementById('captureStatus');
    el.textContent = msg;
    el.className = 'capture-status show' + (type ? ' ' + type : '');
}

async function checkIncomingShare() {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('incoming-share')) return;
    history.replaceState({}, '', window.location.pathname);

    // Switch to Add tab so user sees the form
    switchTab('add');

    try {
        const cache = await caches.open('share-incoming-v1');

        const imgRes = await cache.match('shared-image');
        if (imgRes) {
            await cache.delete('shared-image');
            const blob = await imgRes.blob();
            setCaptureStatus('Compressing image…');
            const file = new File([blob], 'shared.jpg', { type: blob.type || 'image/jpeg' });
            const { base64, mimeType } = await compressImageFile(file);
            setCaptureStatus('Parsing image…');
            const parsed = await callGeminiParseImage(base64, mimeType);
            populateFormFromParsed(parsed);
            openFormSheet();
            setCaptureStatus('Form filled from shared image — review and submit', 'success');
            return;
        }

        const txtRes = await cache.match('shared-text');
        if (txtRes) {
            await cache.delete('shared-text');
            const text = await txtRes.text();
            if (text) {
                setCaptureStatus('Processing shared text…');
                const parsed = await callGeminiParseText(text);
                populateFormFromParsed(parsed);
                openFormSheet();
                setCaptureStatus('Form filled — review and submit', 'success');
            }
        }
    } catch (err) {
        setCaptureStatus('Share error: ' + (err.message || 'try the manual inputs above'), 'error');
        console.error('Share handling error:', err);
    }
}

function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

/* ═══════════════════════════════════════════════════
   EDIT / DELETE EXPENSE
   ═══════════════════════════════════════════════════ */
function openEditModal(expenseId) {
    const expense = allExpenses.find(e => e.id === expenseId);
    if (!expense) return;
    editingExpenseId = expenseId;

    document.getElementById('editExpName').value = expense.expenseName || '';
    document.getElementById('editExpCategory').value = expense.category || '';
    const editDate = expense.date instanceof Date ? expense.date : new Date(expense.date);
    document.getElementById('editExpDate').value = `${editDate.getFullYear()}-${String(editDate.getMonth() + 1).padStart(2, '0')}-${String(editDate.getDate()).padStart(2, '0')}`;

    const editPaySelect = document.getElementById('editExpPayment');
    const payVal = expense.paymentMethod || '';
    editPaySelect.value = payVal;
    if (editPaySelect.value !== payVal && payVal.startsWith('CC - ')) {
        editPaySelect.value = 'Credit card';
    }

    const isShared = expense.shared === 'Yes';
    if (isShared && expense.originalAmount) {
        document.getElementById('editExpAmount').value = expense.originalAmount;
    } else {
        document.getElementById('editExpAmount').value = expense.amount;
    }

    document.getElementById('editExpShared').checked = isShared;
    if (isShared) {
        document.getElementById('editSplitFields').classList.add('show');
        document.getElementById('editSplitCount').value = expense.splitBetween || 2;
        document.getElementById('editSplitAmount').value = expense.splitAmount || expense.amount;
        updateEditSplit();
    } else {
        document.getElementById('editSplitFields').classList.remove('show');
    }

    if (payVal.startsWith('CC - ')) {
        const cardName = payVal.replace('CC - ', '');
        const radio = document.querySelector(`input[name="editCardType"][value="${cardName}"]`);
        if (radio) radio.checked = true;
    }

    updateEditBillingInfo();

    document.getElementById('editExpenseModal').classList.add('show');
}

function closeEditModal() {
    document.getElementById('editExpenseModal').classList.remove('show');
    editingExpenseId = null;
}

async function saveEditedExpense() {
    if (!editingExpenseId) return;

    const name = document.getElementById('editExpName').value.trim();
    const category = document.getElementById('editExpCategory').value;
    const payment = document.getElementById('editExpPayment').value;
    const amount = parseFloat(document.getElementById('editExpAmount').value);
    const dateStr = document.getElementById('editExpDate').value;
    const shared = document.getElementById('editExpShared').checked;

    if (!name) { toast('Enter an expense name', 'error'); return; }
    if (!amount || amount <= 0) { toast('Enter a valid amount', 'error'); return; }
    if (!dateStr) { toast('Select a date', 'error'); return; }

    const originalExpense = allExpenses.find(e => e.id === editingExpenseId);
    const originalCategory = originalExpense ? originalExpense.category : null;
    const categoryChanged = originalCategory && category !== originalCategory;
    if (categoryChanged) {
        logManualCategory(name, category);
    }

    const dateObj = new Date(dateStr + 'T00:00:00');
    let finalAmount = amount, originalAmount = amount;
    if (shared) {
        const s = parseFloat(document.getElementById('editSplitAmount').value);
        if (s > 0) finalAmount = s;
    }

    let resolvedPayment = payment;
    let selectedCard = null;
    if (payment === 'Credit card') {
        selectedCard = document.querySelector('input[name="editCardType"]:checked')?.value || 'Card';
        resolvedPayment = 'CC - ' + selectedCard;
        saveLastSelectedCard(selectedCard);
    }

    const btn = document.getElementById('editSaveBtn');
    btn.disabled = true; btn.textContent = 'Saving...';

    const updateData = {
        expenseName: name, category, amount: finalAmount, originalAmount,
        date: dateObj,
        month: dateObj.toLocaleString('en', { month: 'long' }),
        year: dateObj.getFullYear(),
        paymentMethod: resolvedPayment,
        shared: shared ? 'Yes' : 'No',
        billingCycle: selectedCard ? getBillingCycle(dateObj, selectedCard) : '',
    };
    if (categoryChanged) updateData.manuallyCategorized = true;
    if (shared) {
        updateData.splitBetween = parseInt(document.getElementById('editSplitCount').value) || 2;
        updateData.splitAmount = finalAmount;
    }

    const idToSave = editingExpenseId;
    const idx = allExpenses.findIndex(e => e.id === idToSave);
    if (idx !== -1) {
        allExpenses[idx] = { ...allExpenses[idx], ...updateData };
    }
    sortExpenses();
    buildRagIndex();
    renderRecent();
    refreshAnalytics();
    renderGoals();
    closeEditModal();
    toast('Expense updated!', 'success');

    try {
        if (!idToSave.startsWith('pending-')) {
            noteWrite();
            // Offline: this awaits the local cache write (which is instant);
            // server commit is queued and replayed on reconnect.
            await getCollection().doc(idToSave).update(updateData);
        }
    } catch (err) {
        toast('Sync failed: ' + err.message, 'error');
        console.error(err);
    } finally {
        btn.disabled = false; btn.textContent = 'Save';
    }
}

async function deleteExpenseFromModal() {
    if (!editingExpenseId) return;

    const btn = document.getElementById('editDeleteBtn');
    btn.disabled = true; btn.textContent = 'Deleting...';

    const id = editingExpenseId;
    allExpenses = allExpenses.filter(e => e.id !== id);
    buildRagIndex();
    renderRecent();
    refreshAnalytics();
    renderGoals();
    closeEditModal();
    toast('Expense deleted', 'success');

    try {
        if (!id.startsWith('pending-')) {
            noteWrite();
            await getCollection().doc(id).delete();
        }
    } catch (err) {
        toast('Delete sync failed: ' + err.message, 'error');
        console.error(err);
    } finally {
        btn.disabled = false; btn.textContent = 'Delete';
    }
}

document.getElementById('editExpenseModal').addEventListener('click', function (e) {
    if (e.target === this) closeEditModal();
});

document.getElementById('goalRiskModal').addEventListener('click', function (e) {
    if (e.target === this) closeGoalRiskModal();
});

document.getElementById('monthlySummaryModal').addEventListener('click', function (e) {
    if (e.target === this) closeMonthlySummary();
});

/* ═══════════════════════════════════════════════════
   SECTION SWITCHING
   ═══════════════════════════════════════════════════ */
function switchSection(name) {
    document.querySelectorAll('.section-btn').forEach(b => {
        b.classList.toggle('active',
            (name === 'logs' && b.textContent.toLowerCase().includes('log')) ||
            (name === 'analytics' && b.textContent.toLowerCase().includes('analytic'))
        );
    });
    document.querySelectorAll('.section-content').forEach(c => c.classList.remove('active'));
    const el = document.getElementById('section-' + name);
    if (el) el.classList.add('active');
    if (name === 'analytics') {
        if (chartjsLoaded) refreshAnalytics();
        else loadChartJS().then(() => refreshAnalytics());
        generateAutoInsight();
    }
    if (name === 'logs') renderRecent();
}

// Legacy compat — called from incoming share & chat quick actions
function switchTab(tab) {
    if (tab === 'recent') switchSection('logs');
    else if (tab === 'analytics') switchSection('analytics');
    // 'add': capture area is always visible, nothing to switch
}

function loadChartJS() {
    if (chartjsLoaded) return Promise.resolve();
    if (chartjsLoading) return chartjsLoading;
    document.getElementById('metricsRow').innerHTML = '<div class="page-spinner" style="grid-column:1/-1;min-height:6rem;"><div class="dot-pulse"><span></span><span></span><span></span></div><span>Loading charts...</span></div>';
    chartjsLoading = new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js';
        s.onload = () => { chartjsLoaded = true; chartjsLoading = false; res(); };
        s.onerror = () => { chartjsLoading = false; toast('Failed to load charts', 'error'); rej(); };
        document.head.appendChild(s);
    });
    return chartjsLoading;
}

function switchSubTab(panel) {
    document.querySelectorAll('.sub-tab-btn').forEach(b =>
        b.classList.toggle('active', b.textContent.toLowerCase().includes(panel.substring(0, 4)))
    );
    document.querySelectorAll('.chart-panel').forEach(c => c.classList.remove('active'));
    document.getElementById('panel-' + panel).classList.add('active');
}

/* ═══════════════════════════════════════════════════
   LOGS — Render + CSV Export
   ═══════════════════════════════════════════════════ */
function emptyLogFilters() { return { from: '', to: '', payment: '', category: '' }; }
let logFilters = emptyLogFilters(); // from/to are inclusive local YYYY-MM-DD
let _logCalMonth = null;            // first day of the month on show
let _logCalPickingEnd = false;      // the next day picked completes a range

function localYmd(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function filterLogs(expenses, f) {
    return expenses.filter(e => {
        if (f.payment && e.paymentMethod !== f.payment) return false;
        if (f.category && e.category !== f.category) return false;
        if (f.from) {
            const day = localYmd(e.date instanceof Date ? e.date : new Date(e.date));
            if (day < f.from || day > f.to) return false;
        }
        return true;
    });
}

function logDateLabel(from, to) {
    if (!from) return 'Date';
    const thisYear = String(new Date().getFullYear());
    const sameYear = from.slice(0, 4) === thisYear && to.slice(0, 4) === thisYear;
    const fmt = ymd => {
        const [y, m, d] = ymd.split('-').map(Number);
        const month = new Date(y, m - 1, 1).toLocaleString('en', { month: 'short' });
        return `${d} ${month}${sameYear ? '' : ' ' + y}`;
    };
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
        select.innerHTML = `<option value="">${all}</option>` + values.map(v => `<option value="${escAttr(v)}">${esc(v)}</option>`).join('');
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
    const total = shown.reduce((s, e) => s + e.amount, 0);
    el.innerHTML = `${shown.length} expense${shown.length === 1 ? '' : 's'} · ₹${total.toLocaleString('en-IN', { minimumFractionDigits: 2 })} <button type="button" onclick="clearLogFilters()">Clear filters</button>`;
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
    const [y, m] = (logFilters.to || localYmd(new Date())).split('-').map(Number);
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
    const today = localYmd(new Date());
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
    const container = document.getElementById('recentList');
    renderLogFilters();
    const filtering = !!(logFilters.from || logFilters.payment || logFilters.category);
    const shown = filterLogs(allExpenses, logFilters);
    renderLogFilterSummary(shown, filtering && allExpenses.length > 0);

    if (allExpenses.length === 0) {
        container.innerHTML = '<div class="empty-state"><div class="icon">📭</div><p>No expenses recorded yet</p></div>';
        renderCSVExport();
        return;
    }

    const now = new Date();
    const todayStr = now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yesterdayStr = yesterday.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

    const dateGroups = {};
    const dateOrder = [];
    shown.forEach(e => {
        const d = e.date instanceof Date ? e.date : new Date(e.date);
        const key = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
        if (!dateGroups[key]) {
            dateGroups[key] = { expenses: [], total: 0 };
            dateOrder.push(key);
        }
        dateGroups[key].expenses.push(e);
        dateGroups[key].total += e.amount;
    });

    let html = '';

    const renderItem = (e) => {
        const d = e.date instanceof Date ? e.date : new Date(e.date);
        const ds = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
        return `<div class="recent-item" onclick="openEditModal('${e.id}')">
        <div class="recent-item-left">
            <span class="recent-item-name">${esc(e.expenseName)}</span>
            <div class="recent-item-meta">
                <span class="category-badge">${esc(e.category)}</span>
                <span class="dot"></span><span>${ds}</span>
                <span class="dot"></span><span>${esc(e.paymentMethod)}</span>
                ${e.shared === 'Yes' ? '<span class="dot"></span><span>Shared</span>' : ''}
            </div>
        </div>
        <span class="recent-item-amount">₹${e.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
    </div>`;
    };

    for (const dateLabel of dateOrder) {
        const group = dateGroups[dateLabel];
        let label = dateLabel;
        if (dateLabel === todayStr) label = 'Today';
        else if (dateLabel === yesterdayStr) label = 'Yesterday';

        html += `<div class="recent-date-header">${label} — ₹${group.total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>`;
        group.expenses.forEach(e => { html += renderItem(e); });
    }

    container.innerHTML = html || '<div class="empty-state"><p>No expenses match these filters</p></div>';
    renderCSVExport();
}

function renderCSVExport() {
    const container = document.getElementById('csvExportSection');
    if (allExpenses.length === 0) { container.innerHTML = ''; return; }
    const my = {};
    allExpenses.forEach(e => {
        const d = e.date instanceof Date ? e.date : new Date(e.date);
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        my[k] = d.toLocaleString('en', { month: 'short', year: 'numeric' });
    });
    const sorted = Object.entries(my).sort((a, b) => b[0].localeCompare(a[0]));
    container.innerHTML = `<div class="csv-section-label">Export as CSV</div><div class="csv-grid">${sorted.map(([k, l]) =>
        `<button class="csv-btn" onclick="downloadCSV('${k}')">${l}</button>`
    ).join('')}</div>`;
}

function downloadCSV(mk) {
    const [y, m] = mk.split('-').map(Number);
    const f = allExpenses.filter(e => {
        const d = e.date instanceof Date ? e.date : new Date(e.date);
        return d.getFullYear() === y && d.getMonth() + 1 === m;
    });
    if (f.length === 0) { toast('No data', 'error'); return; }
    const h = ['Date', 'Expense', 'Category', 'Amount', 'Original Amount', 'Payment Method', 'Shared', 'Billing Cycle'];
    const rows = f.map(e => {
        const d = e.date instanceof Date ? e.date : new Date(e.date);
        return [
            d.toISOString().split('T')[0],
            `"${(e.expenseName || '').replace(/"/g, '""')}"`,
            e.category, e.amount, e.originalAmount || e.amount,
            e.paymentMethod, e.shared || 'No', e.billingCycle || ''
        ].join(',');
    });
    const csv = [h.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const mn = new Date(y, m - 1).toLocaleString('en', { month: 'long' });
    a.download = `expenses-${mn}-${y}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast(`Downloaded ${mn} ${y}`, 'success');
}

/* ═══════════════════════════════════════════════════
   DELETE ACCOUNT
   ═══════════════════════════════════════════════════ */
function openDeleteModal() {
    document.getElementById('deleteConfirmInput').value = '';
    document.getElementById('deleteConfirmBtn').disabled = true;
    document.getElementById('deleteModal').classList.add('show');
    document.getElementById('deleteConfirmInput').oninput = function () {
        document.getElementById('deleteConfirmBtn').disabled = this.value.trim() !== 'DELETE';
    };
}
function closeDeleteModal() { document.getElementById('deleteModal').classList.remove('show'); }

async function confirmDeleteAccount() {
    if (document.getElementById('deleteConfirmInput').value.trim() !== 'DELETE') return;
    const btn = document.getElementById('deleteConfirmBtn');
    btn.disabled = true; btn.textContent = 'Deleting...';
    try {
        const snap = await getCollection().get();
        const batch = db.batch();
        snap.docs.forEach(d => batch.delete(d.ref));
        batch.delete(db.collection('users').doc(currentUser.uid));
        await batch.commit();
        const statsRef = db.collection('metadata').doc('stats');
        await db.runTransaction(async (tx) => {
            const statsDoc = await tx.get(statsRef);
            const count = statsDoc.exists ? (statsDoc.data().userCount || 0) : 0;
            tx.set(statsRef, { userCount: Math.max(0, count - 1) }, { merge: true });
        });
        closeDeleteModal();
        localStorage.removeItem('pinnedSuggestions');
        localStorage.removeItem('lastSelectedCard');
        toast('Account deleted', 'success');
        await auth.signOut();
    } catch (err) {
        toast('Delete failed: ' + err.message, 'error');
        btn.disabled = false; btn.textContent = 'Delete Everything';
    }
}

document.getElementById('deleteModal').addEventListener('click', function (e) {
    if (e.target === this) closeDeleteModal();
});

/* ═══════════════════════════════════════════════════
   ANALYTICS — FILTERS + METRICS
   ═══════════════════════════════════════════════════ */
function initFilters() {
    const months = [...new Set(allExpenses.map(e => e.date.getMonth()))].sort((a, b) => a - b);
    const years = [...new Set(allExpenses.map(e => e.date.getFullYear()))].sort();
    const mn = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    document.getElementById('filterMonth').innerHTML = '<option value="all">All Months</option>' +
        months.map(m => `<option value="${m}" ${m === new Date().getMonth() ? 'selected' : ''}>${mn[m]}</option>`).join('');
    document.getElementById('filterYear').innerHTML = '<option value="all">All Years</option>' +
        years.map(y => `<option value="${y}" ${y === new Date().getFullYear() ? 'selected' : ''}>${y}</option>`).join('');
}

function getFilteredData() {
    const m = document.getElementById('filterMonth').value;
    const y = document.getElementById('filterYear').value;
    return allExpenses.filter(e => {
        if (m !== 'all' && e.date.getMonth() !== parseInt(m)) return false;
        if (y !== 'all' && e.date.getFullYear() !== parseInt(y)) return false;
        return true;
    });
}

function refreshAnalytics() {
    const data = getFilteredData();
    renderMetrics(data);
    if (!chartjsLoaded) return;
    renderCategoryTable(data);
    renderPaymentChart(data);
    renderThemeChart(data);
}

function renderMetrics(data) {
    const total = data.reduce((s, e) => s + e.amount, 0);
    const mVal = document.getElementById('filterMonth').value;
    const yVal = document.getElementById('filterYear').value;
    const mn = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    let pl = 'All Time';
    if (mVal !== 'all' && yVal !== 'all') pl = `${mn[parseInt(mVal)]} ${yVal}`;
    else if (mVal !== 'all') pl = mn[parseInt(mVal)];
    else if (yVal !== 'all') pl = yVal;

    /* ── Active days (skip 3+ day gaps) ── */
    const days = countActiveDays(data);

    const catMap = {};
    data.forEach(e => { catMap[e.category] = (catMap[e.category] || 0) + e.amount; });
    const sorted = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
    let topCat = 'N/A', topAmt = 0, cn = '';
    if (sorted.length > 0) {
        if (sorted[0][0] === 'Rent/Maintenance' && sorted.length > 1) {
            topCat = sorted[1][0]; topAmt = sorted[1][1];
        } else {
            topCat = sorted[0][0]; topAmt = sorted[0][1];
        }
    }

    document.getElementById('metricsRow').innerHTML = `
    <div class="metric-card"><div class="label">Total Spent</div><div class="value">₹${total.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div><div class="sub">${pl}</div></div>
    <div class="metric-card"><div class="label">Avg Daily</div><div class="value">₹${(total / days).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div><div class="sub">${days} active days</div></div>
    <div class="metric-card"><div class="label">Top Category</div><div class="value" style="font-size:0.95rem;">${esc(topCat)}</div><div class="sub">₹${topAmt.toLocaleString('en-IN', { maximumFractionDigits: 0 })} ${cn}</div></div>`;
}

/* ═══════════════════════════════════════════════════
   CHARTS
   ═══════════════════════════════════════════════════ */
function destroyChart(id) { if (chartInstances[id]) { chartInstances[id].destroy(); delete chartInstances[id]; } }
function getCSS(p) { return getComputedStyle(document.body).getPropertyValue(p).trim(); }
const CHART_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1'];

function renderCategoryTable(data) {
    const cm = {};
    data.forEach(e => { cm[e.category] = (cm[e.category] || 0) + e.amount; });
    const sorted = Object.entries(cm).sort((a, b) => b[1] - a[1]);
    const total = sorted.reduce((s, [, a]) => s + a, 0) || 1;

    document.getElementById('categoryTable').innerHTML = sorted.length ? `<table class="category-table"><tr><th>Category</th><th>Amount</th><th>Share</th></tr>${sorted.map(([c, a]) => {
        const p = ((a / total) * 100).toFixed(1);
        return `<tr><td>${esc(c)}</td><td>₹${a.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td><td>${p}%<span class="pct-bar" style="width:${p * 0.8}px"></span></td></tr>`;
    }).join('')}</table>` : '';
}

function renderPaymentChart(data) {
    const pm = {};
    data.forEach(e => { pm[e.paymentMethod] = (pm[e.paymentMethod] || 0) + e.amount; });
    const labels = Object.keys(pm); const values = Object.values(pm);

    const chartContainer = document.getElementById('chartPayments').parentElement;
    if (labels.length === 0) {
        destroyChart('chartPayments');
        chartContainer.style.display = 'none';
        return;
    }
    chartContainer.style.display = '';

    destroyChart('chartPayments');
    chartInstances['chartPayments'] = new Chart(document.getElementById('chartPayments').getContext('2d'), {
        type: 'doughnut',
        data: { labels, datasets: [{ data: values, backgroundColor: CHART_COLORS.slice(0, labels.length), borderWidth: 2, borderColor: getCSS('--bg-color') }] },
        options: {
            responsive: true, maintainAspectRatio: false, cutout: '55%',
            plugins: {
                legend: { position: 'bottom', labels: { font: { family: 'Inconsolata', size: 11 }, color: getCSS('--text-color'), padding: 12 } },
                tooltip: { callbacks: { label: ctx => `${ctx.label}: ₹${ctx.parsed.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${((ctx.parsed / ctx.dataset.data.reduce((a, b) => a + b, 0)) * 100).toFixed(1)}%)` } }
            }
        }
    });
}

function renderThemeChart(data) {
    const tm = {};
    data.forEach(e => { const t = getTheme(e.category); tm[t] = (tm[t] || 0) + e.amount; });
    const labels = Object.keys(tm); const values = Object.values(tm);

    const chartContainer = document.getElementById('chartThemes').parentElement;
    if (labels.length === 0) {
        destroyChart('chartThemes');
        chartContainer.style.display = 'none';
        return;
    }
    chartContainer.style.display = '';

    const tc = { 'Cost of living': '#7986CB', 'Going out': '#FF8A65', 'Incidentals': '#4DB6AC', 'Other': '#9E9E9E' };
    const bgc = labels.map(l => tc[l] || CHART_COLORS[labels.indexOf(l) % CHART_COLORS.length]);

    destroyChart('chartThemes');
    chartInstances['chartThemes'] = new Chart(document.getElementById('chartThemes').getContext('2d'), {
        type: 'doughnut',
        data: { labels, datasets: [{ data: values, backgroundColor: bgc, borderWidth: 2, borderColor: getCSS('--bg-color') }] },
        options: {
            responsive: true, maintainAspectRatio: false, cutout: '45%',
            plugins: {
                legend: { position: 'bottom', labels: { font: { family: 'Inconsolata', size: 11 }, color: getCSS('--text-color'), padding: 12 } },
                tooltip: { callbacks: { label: ctx => `${ctx.label}: ₹${ctx.parsed.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${((ctx.parsed / ctx.dataset.data.reduce((a, b) => a + b, 0)) * 100).toFixed(1)}%)` } }
            }
        }
    });
}

/* ═══════════════════════════════════════════════════
   EXPENSE ADVISOR (Gemini 2.0 Flash)
   — Smart context summarization based on query
   ═══════════════════════════════════════════════════ */
function buildExpenseSummary(query) {
    if (allExpenses.length === 0) return 'No expense data available.';

    const q = query.toLowerCase();
    const data = getFilteredData();
    const total = data.reduce((s, e) => s + e.amount, 0);

    const mVal = document.getElementById('filterMonth').value;
    const yVal = document.getElementById('filterYear').value;
    const mn = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    let fl = 'All Time';
    if (mVal !== 'all' && yVal !== 'all') fl = `${mn[parseInt(mVal)]} ${yVal}`;
    else if (mVal !== 'all') fl = mn[parseInt(mVal)];
    else if (yVal !== 'all') fl = yVal;

    /* ── Active days for accurate daily avg ── */
    const activeDays = countActiveDays(data);

    let summary = `Period: ${fl} | Total: ₹${total.toFixed(0)} | ${data.length} txns | ${activeDays} active days (gaps of 3+ consecutive non-expense days excluded)\nDaily avg (active): ₹${(total / activeDays).toFixed(0)}\n`;

    const catMap = {};
    const catTxnCount = {};
    data.forEach(e => {
        catMap[e.category] = (catMap[e.category] || 0) + e.amount;
        catTxnCount[e.category] = (catTxnCount[e.category] || 0) + 1;
    });
    const catSorted = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
    summary += `\nCategories (total | daily avg | txns):\n`;
    catSorted.forEach(([c, a]) => {
        summary += `  ${c}: ₹${a.toFixed(0)} total, ₹${(a / activeDays).toFixed(0)}/day, ${catTxnCount[c]} txns\n`;
    });

    // Always include theme→category mapping so the model understands the structure
    const themes = window._profileThemes || DEFAULT_THEMES;
    summary += `\nTheme→category mapping:\n`;
    for (const [themeName, cats] of Object.entries(themes)) {
        const themeCats = cats.filter(c => catMap[c]); // only categories with spending
        if (themeCats.length > 0) {
            summary += `  ${themeName}: ${themeCats.map(c => `${c} ₹${(catMap[c] || 0).toFixed(0)}`).join(', ')}\n`;
        } else {
            summary += `  ${themeName}: ${cats.join(', ')} (no spending this period)\n`;
        }
    }
    // Show categories that don't belong to any named theme
    const allThemed = new Set(Object.values(themes).flat());
    const unthemed = catSorted.filter(([c]) => !allThemed.has(c));
    if (unthemed.length > 0) {
        summary += `  Other: ${unthemed.map(([c, a]) => `${c} ₹${a.toFixed(0)}`).join(', ')}\n`;
    }

    let hasThemes = false, hasPayments = false, hasMonthly = false, hasRecent = false;

    // Detect actual theme names dynamically from the user's profile
    const themeNamesLower = Object.keys(themes).map(t => t.toLowerCase());
    const mentionsThemeName = themeNamesLower.some(tn => q.includes(tn));

    // Also detect specific category names mentioned in the query
    const allCategoryNames = (userProfile?.categories || DEFAULT_CATEGORIES).map(c => c.toLowerCase());
    const mentionedCategories = allCategoryNames.filter(c => q.includes(c));

    const wantsThemes = mentionsThemeName || /theme|pattern|overview|habit|lifestyle|budget|save|goal|reduce|cut|optimi|frugal|essent|necessit|need|want/i.test(q);
    if (wantsThemes) {
        const themeMap = {};
        data.forEach(e => { const t = getTheme(e.category); themeMap[t] = (themeMap[t] || 0) + e.amount; });
        summary += `\nTheme totals: ${Object.entries(themeMap).sort((a, b) => b[1] - a[1]).map(([t, a]) => `${t} ₹${a.toFixed(0)}`).join(', ')}\n`;
        hasThemes = true;

        // If a specific theme name is mentioned, include its per-category breakdown + transactions
        const mentionedTheme = Object.keys(themes).find(tn => q.includes(tn.toLowerCase()));
        if (mentionedTheme) {
            const themeCats = new Set(themes[mentionedTheme] || []);
            const themeExpenses = data.filter(e => themeCats.has(e.category));
            const themeCatMap = {};
            themeExpenses.forEach(e => { themeCatMap[e.category] = (themeCatMap[e.category] || 0) + e.amount; });
            const themeCatSorted = Object.entries(themeCatMap).sort((a, b) => b[1] - a[1]);
            const themeTotal = themeExpenses.reduce((s, e) => s + e.amount, 0);
            const themeDailyAvg = themeTotal / activeDays;
            summary += `\n"${mentionedTheme}" detailed breakdown (₹${themeTotal.toFixed(0)} total, ₹${themeDailyAvg.toFixed(0)}/day avg, ${themeExpenses.length} txns over ${activeDays} active days):\n`;
            themeCatSorted.forEach(([c, a]) => { summary += `  ${c}: ₹${a.toFixed(0)} total, ₹${(a / activeDays).toFixed(0)}/day\n`; });
            summary += `\nRecent "${mentionedTheme}" transactions:\n`;
            themeExpenses.slice(0, 15).forEach(e => {
                const d = e.date instanceof Date ? e.date : new Date(e.date);
                summary += `  ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} ${e.expenseName} | ${e.category} | ₹${e.amount} | ${e.paymentMethod}\n`;
            });
            hasRecent = true;
        }
    }

    // If a specific category name is mentioned, include pre-computed stats + transactions
    if (mentionedCategories.length > 0 && !hasRecent) {
        const catExpenses = data.filter(e => mentionedCategories.includes(e.category.toLowerCase()));
        if (catExpenses.length > 0) {
            const catTotal = catExpenses.reduce((s, e) => s + e.amount, 0);
            const catDailyAvg = catTotal / activeDays;
            summary += `\nPre-computed stats for "${mentionedCategories.join(', ')}": ₹${catTotal.toFixed(0)} total across ${catExpenses.length} txns, daily avg ₹${catDailyAvg.toFixed(0)} (over ${activeDays} active days)\n`;
            summary += `Transactions:\n`;
            catExpenses.slice(0, 15).forEach(e => {
                const d = e.date instanceof Date ? e.date : new Date(e.date);
                summary += `  ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} ${e.expenseName} | ${e.category} | ₹${e.amount} | ${e.paymentMethod}\n`;
            });
            hasRecent = true;
        }
    }

    const wantsPayments = /payment|card|upi|credit|debit|cash|sapphiro|neucard|method|cred|gpay/i.test(q);
    if (wantsPayments) {
        const payMap = {};
        data.forEach(e => { payMap[e.paymentMethod] = (payMap[e.paymentMethod] || 0) + e.amount; });
        summary += `\nPayments: ${Object.entries(payMap).sort((a, b) => b[1] - a[1]).map(([p, a]) => `${p} ₹${a.toFixed(0)}`).join(', ')}\n`;
        hasPayments = true;
    }

    const wantsMonthly = /compar|month|trend|increas|decreas|last|previous|change|vs|grow|spike|over time|history/i.test(q);
    if (wantsMonthly) {
        const monthMap = {};
        allExpenses.forEach(e => {
            const d = e.date instanceof Date ? e.date : new Date(e.date);
            const key = d.toLocaleString('en', { month: 'short', year: 'numeric' });
            if (!monthMap[key]) monthMap[key] = { total: 0, cats: {}, expenses: [] };
            monthMap[key].total += e.amount;
            monthMap[key].cats[e.category] = (monthMap[key].cats[e.category] || 0) + e.amount;
            monthMap[key].expenses.push(e);
        });
        summary += `\nMonthly totals:\n`;
        Object.entries(monthMap).slice(0, 4).forEach(([m, d]) => {
            const mActiveDays = countActiveDays(d.expenses);
            const top = Object.entries(d.cats).sort((a, b) => b[1] - a[1]).slice(0, 10);
            summary += `  ${m}: ₹${d.total.toFixed(0)} over ${mActiveDays} active days, avg ₹${(d.total / mActiveDays).toFixed(0)}/day (top: ${top.map(([c, a]) => `${c} ₹${a.toFixed(0)}`).join(', ')})\n`;
        });
        hasMonthly = true;
    }

    const wantsRecent = /recent|last|latest|today|yesterday|specific|what did|spent on|transaction|item|entry/i.test(q);
    if (wantsRecent) {
        summary += `\nRecent 10:\n`;
        allExpenses.slice(0, 10).forEach(e => {
            const d = e.date instanceof Date ? e.date : new Date(e.date);
            summary += `  ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} ${e.expenseName} | ${e.category} | ₹${e.amount} | ${e.paymentMethod}\n`;
        });
        hasRecent = true;
    }

    const wantsFull = /\ball\b|everything|full|detail|complete|comprehensive|deep|thorough|entire|whole/i.test(q);
    if (wantsFull) {
        if (!hasThemes) {
            const themeMap = {};
            data.forEach(e => { const t = getTheme(e.category); themeMap[t] = (themeMap[t] || 0) + e.amount; });
            summary += `\nThemes: ${Object.entries(themeMap).sort((a, b) => b[1] - a[1]).map(([t, a]) => `${t} ₹${a.toFixed(0)}`).join(', ')}\n`;
        }
        if (!hasPayments) {
            const payMap = {};
            data.forEach(e => { payMap[e.paymentMethod] = (payMap[e.paymentMethod] || 0) + e.amount; });
            summary += `\nPayments: ${Object.entries(payMap).sort((a, b) => b[1] - a[1]).map(([p, a]) => `${p} ₹${a.toFixed(0)}`).join(', ')}\n`;
        }
        if (!hasMonthly) {
            const monthMap = {};
            allExpenses.forEach(e => {
                const d = e.date instanceof Date ? e.date : new Date(e.date);
                const key = d.toLocaleString('en', { month: 'short', year: 'numeric' });
                if (!monthMap[key]) monthMap[key] = { total: 0, cats: {}, expenses: [] };
                monthMap[key].total += e.amount;
                monthMap[key].cats[e.category] = (monthMap[key].cats[e.category] || 0) + e.amount;
                monthMap[key].expenses.push(e);
            });
            summary += `\nMonthly totals:\n`;
            Object.entries(monthMap).slice(0, 4).forEach(([m, d]) => {
                const mActiveDays = countActiveDays(d.expenses);
                const top = Object.entries(d.cats).sort((a, b) => b[1] - a[1]).slice(0, 10);
                summary += `  ${m}: ₹${d.total.toFixed(0)} over ${mActiveDays} active days, avg ₹${(d.total / mActiveDays).toFixed(0)}/day (top: ${top.map(([c, a]) => `${c} ₹${a.toFixed(0)}`).join(', ')})\n`;
            });
        }
        if (!hasRecent) {
            summary += `\nRecent 10:\n`;
            allExpenses.slice(0, 10).forEach(e => {
                const d = e.date instanceof Date ? e.date : new Date(e.date);
                summary += `  ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} ${e.expenseName} | ${e.category} | ₹${e.amount} | ${e.paymentMethod}\n`;
            });
        }
    }

    return summary;
}

async function askAdvisor(quickPrompt) {
    const input = document.getElementById('chatInput');
    const query = quickPrompt || input.value.trim();
    if (!query) return;

    appendChat('user', query);
    input.value = '';

    const btn = document.getElementById('chatSendBtn');
    btn.disabled = true; btn.textContent = '...';

    if (!navigator.onLine) {
        appendChat('assistant', "I need an internet connection for chat. Your logs and analytics still work offline — try reconnecting and I'll be here.");
        btn.disabled = false; btn.textContent = 'Send';
        return;
    }

    const summary = buildExpenseSummary(query);

    // Detect language of CURRENT query only — chat history & expense names
    // (often Bengali) otherwise bias the 8B model toward Bengali replies
    // even when the user just typed English.
    const queryLang = (() => {
        const bn = (query.match(/[ঀ-৿]/g) || []).length;
        const hi = (query.match(/[ऀ-ॿ]/g) || []).length;
        const en = (query.match(/[a-zA-Z]/g) || []).length;
        if (bn > 0 && bn >= hi && bn >= en * 0.3) return 'Bengali';
        if (hi > 0 && hi >= en * 0.3) return 'Hindi';
        return 'English';
    })();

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

        chatHistory.push({ role: 'user', text: query });
        chatHistory.push({ role: 'assistant', text: reply });

        const parts = reply.split('[SUGGESTIONS]');
        const displayText = parts[0].trim();
        let suggestions = [];
        if (parts.length > 1) {
            suggestions = parts[1].trim().split('\n')
                .map(s => s.replace(/^[•\-\*]\s*/, '').trim())
                .filter(s => s.length > 0);
        }

        appendChat('assistant', displayText, suggestions);

    } catch (err) {
        appendChat('assistant', 'Advisor error: ' + (err.message || 'Failed to reach advisor. Try again.'));
        console.error(err);
    } finally {
        btn.disabled = false; btn.textContent = 'Send';
    }
}

function appendChat(role, text, suggestions) {
    const container = document.getElementById('chatMessages');
    const msg = document.createElement('div');
    msg.className = `chat-msg ${role}`;
    msg.textContent = text;

    if (role === 'assistant' && suggestions && suggestions.length > 0) {
        suggestions.forEach(s => {
            const btn = document.createElement('button');
            btn.className = 'pin-suggestion-btn';
            btn.textContent = '📌 Pin: ' + (s.length > 50 ? s.substring(0, 50) + '...' : s);
            btn.onclick = () => {
                pinSuggestion(s);
                btn.textContent = '✓ Pinned';
                btn.disabled = true;
                btn.style.opacity = '0.5';
            };
            msg.appendChild(btn);
        });
    }

    container.appendChild(msg);
    container.scrollTop = container.scrollHeight;
}

/* ═══════════════════════════════════════════════════
   AUTO INSIGHTS — proactive digest on Analytics open
   ═══════════════════════════════════════════════════ */
const AUTO_INSIGHT_MIN_TXNS = 5;
let autoInsightInFlight = false;

function insightLangName() {
    const code = (VOICE_LANGS[currentVoiceLangIdx] || {}).code || 'en-IN';
    if (code.startsWith('hi')) return 'Hindi';
    if (code.startsWith('bn')) return 'Bengali';
    return 'English';
}

// Signature changes only when something material changes (period, txn
// count, total) so we don't burn an LLM call every time the tab toggles.
function autoInsightSignature() {
    const data = getFilteredData();
    const total = data.reduce((s, e) => s + e.amount, 0);
    const period = document.getElementById('filterMonth').value + '-' + document.getElementById('filterYear').value;
    return `${period}|${data.length}|${Math.round(total)}`;
}

function getAutoInsightCache() {
    try { return JSON.parse(localStorage.getItem('autoInsightCache') || 'null'); } catch { return null; }
}

function isSameCalendarDay(ts) {
    if (!ts) return false;
    const a = new Date(ts), b = new Date();
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function renderAutoInsight(text, suggestions) {
    const body = document.getElementById('autoInsightBody');
    if (!body) return;
    body.textContent = text;
    if (suggestions && suggestions.length) {
        const recs = document.createElement('div');
        recs.className = 'insight-recs';
        suggestions.forEach(s => {
            const btn = document.createElement('button');
            btn.className = 'pin-suggestion-btn';
            btn.textContent = '📌 Pin: ' + (s.length > 50 ? s.substring(0, 50) + '…' : s);
            btn.onclick = () => {
                pinSuggestion(s);
                btn.textContent = '✓ Pinned';
                btn.disabled = true;
                btn.style.opacity = '0.5';
            };
            recs.appendChild(btn);
        });
        body.appendChild(recs);
    }
}

async function generateAutoInsight(force = false) {
    const card = document.getElementById('autoInsightCard');
    const body = document.getElementById('autoInsightBody');
    if (!card || !body) return;

    const data = getFilteredData();
    // Too little data to say anything meaningful — keep the card hidden.
    if (data.length < AUTO_INSIGHT_MIN_TXNS) { card.style.display = 'none'; return; }
    card.style.display = 'block';

    const lang = insightLangName();
    const cacheKey = autoInsightSignature() + '|' + lang;
    const cache = getAutoInsightCache();

    // Serve cached digest instantly when nothing material changed today.
    if (!force && cache && cache.key === cacheKey && isSameCalendarDay(cache.ts)) {
        renderAutoInsight(cache.text, cache.suggestions || []);
        return;
    }

    if (autoInsightInFlight) return;

    if (!navigator.onLine) {
        if (cache && cache.text) renderAutoInsight(cache.text, cache.suggestions || []);
        else body.innerHTML = '<div class="insight-muted">Connect to the internet to see fresh insights.</div>';
        return;
    }

    autoInsightInFlight = true;
    const refreshBtn = document.getElementById('insightRefresh');
    if (refreshBtn) refreshBtn.classList.add('spinning');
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
        const reply = await callExpenseLLM(prompt, systemPrompt, false);

        const parts = reply.split('[SUGGESTIONS]');
        const text = parts[0].trim();
        let suggestions = [];
        if (parts.length > 1) {
            suggestions = parts[1].trim().split('\n')
                .map(s => s.replace(/^[•\-\*]\s*/, '').trim())
                .filter(s => s.length > 0);
        }

        renderAutoInsight(text, suggestions);
        localStorage.setItem('autoInsightCache', JSON.stringify({ key: cacheKey, text, suggestions, ts: Date.now() }));
    } catch (err) {
        console.error('[AutoInsight]', err);
        if (cache && cache.text) renderAutoInsight(cache.text, cache.suggestions || []);
        else body.innerHTML = '<div class="insight-muted">Couldn\'t generate insights right now. Tap ↻ to retry.</div>';
    } finally {
        autoInsightInFlight = false;
        if (refreshBtn) refreshBtn.classList.remove('spinning');
    }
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

const fmtInt = n => Math.round(n).toLocaleString('en-IN');
function monthKey(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
function currentMonthKey() { return monthKey(new Date()); }
function todayKey() { return new Date().toISOString().slice(0, 10); }
function daysInMonthOf(year, monthIdx) { return new Date(year, monthIdx + 1, 0).getDate(); }

// Sum of a category's spend within a specific calendar month.
function categorySpendInMonth(category, year, monthIdx) {
    let sum = 0;
    for (const e of allExpenses) {
        const d = e.date instanceof Date ? e.date : new Date(e.date);
        if (e.category === category && d.getFullYear() === year && d.getMonth() === monthIdx) sum += e.amount;
    }
    return sum;
}

// Month-to-date spend for a category in the current month.
function categoryMTD(category) {
    const now = new Date();
    return categorySpendInMonth(category, now.getFullYear(), now.getMonth());
}

// Minimum month total across the N completed months before the current one.
// Returns null unless every one of those months has spend, so the min is a
// real recurring floor and not an accidental zero from a tracking gap.
function categoryBaselineMin(category) {
    const now = new Date();
    const totals = [];
    for (let i = 1; i <= GOAL.lookbackMonths; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        totals.push(categorySpendInMonth(category, d.getFullYear(), d.getMonth()));
    }
    if (totals.some(t => t <= 0)) return null;
    return Math.min(...totals);
}

// Last completed month vs the month before it, for one category.
function categoryRecentTrend(category) {
    const now = new Date();
    const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prev = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    const lastTotal = categorySpendInMonth(category, last.getFullYear(), last.getMonth());
    const prevTotal = categorySpendInMonth(category, prev.getFullYear(), prev.getMonth());
    return {
        lastTotal, prevTotal,
        lastName: last.toLocaleString('en', { month: 'long' }),
        prevName: prev.toLocaleString('en', { month: 'long' }),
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
function getCategoryGoals() { return (userProfile && userProfile.categoryGoals) || {}; }

let saveCategoryGoalsTimer = null;
function persistCategoryGoals() {
    clearTimeout(saveCategoryGoalsTimer);
    saveCategoryGoalsTimer = setTimeout(async () => {
        if (!currentUser || !userProfile) return;
        try {
            noteWrite();
            await db.collection('users').doc(currentUser.uid).update({
                categoryGoals: userProfile.categoryGoals || {}
            });
        } catch (err) {
            console.warn('[Goals] Firestore save failed:', err.message);
        }
    }, 400);
}

// Active goal for a category, only if it targets the current month.
function activeGoalFor(category) {
    const g = getCategoryGoals()[category];
    return (g && g.month === currentMonthKey()) ? g : null;
}
function activeGoals() {
    return Object.values(getCategoryGoals()).filter(g => g.month === currentMonthKey());
}

// Offer snoozes ("Not now") — device-local, scoped to the month.
function getDismissedOffers() {
    try { return JSON.parse(localStorage.getItem('goalOffersDismissed') || '{}'); } catch { return {}; }
}
function isOfferDismissed(category) {
    return !!getDismissedOffers()[`${category}__${currentMonthKey()}`];
}
function dismissOfferKey(category) {
    const d = getDismissedOffers();
    d[`${category}__${currentMonthKey()}`] = true;
    localStorage.setItem('goalOffersDismissed', JSON.stringify(d));
}

/* ── progress math ── */
function goalProgress(goal) {
    const now = new Date();
    const dim = daysInMonthOf(now.getFullYear(), now.getMonth());
    const dayOfMonth = now.getDate();
    const daysLeft = dim - dayOfMonth;
    const mtd = categoryMTD(goal.category);
    const dailyAvg = goal.target / dim;               // budgeted spend per day
    const paceLine = dailyAvg * dayOfMonth;           // where MTD "should" be by today
    const headroom = paceLine - mtd;                  // +ve ⇒ under pace, −ve ⇒ over
    const pctOfTarget = goal.target > 0 ? mtd / goal.target : 0;
    const projected = dayOfMonth > 0 ? (mtd / dayOfMonth) * dim : mtd;

    let status;                                       // on-track | warn | danger
    if (mtd >= goal.target) status = 'danger';        // cap already blown
    else if (mtd > paceLine) status = 'warn';         // ahead of pace
    else status = 'on-track';

    // Escalating at-risk level: highest crossed threshold, but only while still
    // under the cap AND ahead of pace (so hitting 90% on-pace late doesn't alarm).
    let riskLevel = null;
    if (mtd < goal.target && mtd > paceLine) {
        for (const lvl of GOAL.riskLevels) { if (pctOfTarget >= lvl) { riskLevel = lvl; break; } }
    }
    return { dim, dayOfMonth, daysLeft, mtd, dailyAvg, paceLine, headroom, pctOfTarget, projected, status, riskLevel };
}

// Can a fresh goal at `target` still be met given this month's spend so far?
function isGoalAchievable(category, target) {
    const now = new Date();
    const dim = daysInMonthOf(now.getFullYear(), now.getMonth());
    const daysLeft = dim - now.getDate();
    const mtd = categoryMTD(category);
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
function renderGoals() {
    const area = document.getElementById('goalsArea');
    if (!area) return;
    if (!userProfile) { area.innerHTML = ''; return; }

    let html = '';

    // 1) Active goals ordered by impact — biggest potential saving vs. last
    //    month first, so the goal that matters most is noticed first.
    const active = activeGoals().map(g => ({ g, p: goalProgress(g) }));
    active.sort((a, b) => (goalSaving(b.g) - goalSaving(a.g)) || (b.p.pctOfTarget - a.p.pctOfTarget));
    const n = active.length;

    if (n > 0) {
        if (n <= 3) {
            // Full-width stack.
            html += `<div class="goals-list">${active.map(({ g }) => goalCardHTML(g)).join('')}</div>`;
        } else {
            // 4–6: two columns; >6: horizontal-scroll track. Both chunk into
            // condensed columns of 3, filled top-to-bottom by impact.
            let cols = '';
            for (let i = 0; i < n; i += 3)
                cols += `<div class="goals-col">${active.slice(i, i + 3).map(({ g }) => goalCardHTML(g, true)).join('')}</div>`;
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
        const enc = encodeURIComponent(cand.category);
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

function goalCardHTML(g, condensed = false) {
    const p = goalProgress(g);
    const fillPct = Math.min(100, p.pctOfTarget * 100);
    const pacePct = Math.min(100, (p.dayOfMonth / p.dim) * 100);
    const fillClass = p.status === 'danger' ? 'over' : (p.status === 'warn' ? 'warn' : 'ok');
    const daysWord = `${p.daysLeft} day${p.daysLeft === 1 ? '' : 's'}`;
    const dLeft = `${daysWord} left`;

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
            <button class="goal-remove" title="Remove goal" onclick="removeGoal('${encodeURIComponent(g.category)}')">✕</button>
        </div>
        <div class="goal-numbers">
            <span><span class="spent">₹${fmtInt(p.mtd)}</span> <span class="target">/ ₹${fmtInt(g.target)}</span></span>
            <span class="days">${dLeft}</span>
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
    const preview = document.getElementById(`goalTargetPreview-${enc}`);
    if (preview) preview.textContent = '₹' + fmtInt(Math.round(baseMin * pct / 100));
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
    if (!userProfile.categoryGoals) userProfile.categoryGoals = {};
    userProfile.categoryGoals[category] = {
        category, month: currentMonthKey(), target, pct,
        baselineMin: baseMin, setOn: todayKey()
    };
    persistCategoryGoals();
    renderGoals();
    toast(`Goal set — keep ${category} under ₹${fmtInt(target)}`, 'success');
}

function snoozeGoalOffer(enc) {
    dismissOfferKey(decodeURIComponent(enc));
    renderGoals();
}

function removeGoal(enc) {
    const category = decodeURIComponent(enc);
    if (!userProfile || !userProfile.categoryGoals) return;
    delete userProfile.categoryGoals[category];
    persistCategoryGoals();
    dismissOfferKey(category);      // don't immediately re-offer the same category
    renderGoals();
    toast('Goal removed', '');
}

/* ── notification 1: at-risk pop-up on app open ──
   Escalating thresholds (50% → 75% → 90%). Each level shows once per goal
   per month (we remember the highest level already shown), and at most ONE
   pop-up fires per app open — the single highest-priority goal, ranked by
   importance (potential saving = baseline − target) then achievability
   (budget still left, from MTD). */
function getRiskShownMap() {
    try { return JSON.parse(localStorage.getItem('goalRiskShown') || '{}'); } catch { return {}; }
}
function riskLevelShown(category) {
    return getRiskShownMap()[`${category}__${currentMonthKey()}`] || 0;
}
function markRiskShown(category, level) {
    const m = getRiskShownMap();
    m[`${category}__${currentMonthKey()}`] = level;
    localStorage.setItem('goalRiskShown', JSON.stringify(m));
}
// Potential monthly saving from a goal = last calendar month's total in that
// category minus the target (what you'd keep vs. how you spent most recently).
function goalSaving(g) {
    const now = new Date();
    const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthTotal = categorySpendInMonth(g.category, lm.getFullYear(), lm.getMonth());
    return Math.max(0, lastMonthTotal - g.target);
}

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
    const now = new Date();
    const review = new Date(now.getFullYear(), now.getMonth() - 1, 1); // just-ended month
    const base = new Date(now.getFullYear(), now.getMonth() - 2, 1);   // month before that
    const rY = review.getFullYear(), rM = review.getMonth();
    const bY = base.getFullYear(), bM = base.getMonth();

    const revMap = {}, baseMap = {};
    let revTotal = 0, baseTotal = 0;
    for (const e of allExpenses) {
        const d = e.date instanceof Date ? e.date : new Date(e.date);
        if (d.getFullYear() === rY && d.getMonth() === rM) { revMap[e.category] = (revMap[e.category] || 0) + e.amount; revTotal += e.amount; }
        else if (d.getFullYear() === bY && d.getMonth() === bM) { baseMap[e.category] = (baseMap[e.category] || 0) + e.amount; baseTotal += e.amount; }
    }
    const rows = [];
    for (const c of new Set([...Object.keys(revMap), ...Object.keys(baseMap)])) {
        const r = revMap[c] || 0, b = baseMap[c] || 0;
        rows.push({ category: c, review: r, base: b, delta: r - b });
    }
    const monthName = d => d.toLocaleString('en', { month: 'long' });
    return { reviewName: monthName(review), baseName: monthName(base), revTotal, baseTotal, rows };
}

function pctLabel(delta, base) {
    if (base <= 0) return '';
    return `<span class="pct">${delta > 0 ? '+' : ''}${Math.round(delta / base * 100)}%</span>`;
}

// Shows the summary once per calendar month. Returns true if a modal was shown.
function maybeShowMonthlySummary() {
    const monthKeyNow = currentMonthKey();
    let shown;
    try { shown = localStorage.getItem('monthlySummaryShown'); } catch { shown = null; }
    if (shown === monthKeyNow) return false;         // already seen this month

    // Mark seen regardless — the trigger is "first open of the month".
    try { localStorage.setItem('monthlySummaryShown', monthKeyNow); } catch { }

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
function getPinnedSuggestions() {
    try { return JSON.parse(localStorage.getItem('pinnedSuggestions') || '[]'); } catch { return []; }
}
function savePinnedSuggestions(arr) { localStorage.setItem('pinnedSuggestions', JSON.stringify(arr)); }

function pinSuggestion(text) {
    const p = getPinnedSuggestions();
    if (p.some(s => s === text)) { toast('Already pinned', ''); return; }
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
   THEME TOGGLE
   ═══════════════════════════════════════════════════ */
function toggleTheme() {
    if (document.body.getAttribute('data-theme') === 'colorful') {
        document.body.removeAttribute('data-theme');
        localStorage.setItem('theme', 'original');
    } else {
        document.body.setAttribute('data-theme', 'colorful');
        localStorage.setItem('theme', 'colorful');
    }
    if (currentUser && chartjsLoaded) refreshAnalytics();
}

(function () {
    const saved = localStorage.getItem('theme');
    if (saved === 'colorful') document.body.setAttribute('data-theme', 'colorful');
    else if (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches)
        document.body.setAttribute('data-theme', 'colorful');
})();

/* ═══════════════════════════════════════════════════
   TOAST
   ═══════════════════════════════════════════════════ */
function toast(msg, type = '') {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast' + (type ? ' ' + type : '');
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => el.classList.remove('show'), 2500);
}

/* ═══════════════════════════════════════════════════
   KEYBOARD SHORTCUT
   ═══════════════════════════════════════════════════ */
document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
    if (e.key === 'a' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        switchTab('add');
        document.getElementById('expName').focus();
    }
    if (e.key === 'Escape') {
        closeLogCalendar();
        closeProfileSheet();
        closeEditModal();
        closeGoalRiskModal();
        closeMonthlySummary();
    }
});

/* ═══════════════════════════════════════════════════
   PWA — Service Worker Registration
   ═══════════════════════════════════════════════════ */
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => { });
}
