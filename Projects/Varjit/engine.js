/* Varjit: the rules, and nothing else.
 *
 * No DOM, no clock, no Math.random. The same topic, date and moves always give
 * the same game, so a server can replay a player's moves and check the score
 * (see `replay`). Runs in browsers and in Node 18+.
 *
 * The rules
 *   Spell any word on the topic, one letter at a time.
 *   Before each letter the questioner guesses the word you are heading for and
 *   forbids its next letter. She must always leave you a way out: at least one
 *   other word has to be open to you, or she cannot forbid anything.
 *   A letter that leads to no word costs a lamp. So does giving up on a word.
 *   Finish 4 words before 3 lamps go out. The score is the number of forbidden
 *   letters you got past in the words you finished.
 */

export const VERSION = 1;
export const ROUNDS = 4;
export const LAMPS = 3;

/** The first daily game. Day 1 is this date. */
export const FIRST_DAY = '2026-12-31';

/** Moves are one string: A-Z, "." to finish a word early, "?" to give a word up. */
export const FINISH = '.';
export const GIVE_UP = '?';

export const toKey = (text) => String(text)
  .normalize('NFD').replace(/\p{M}/gu, '')
  .toUpperCase().replace(/[^A-Z]/g, '');

/* ── Packs ──────────────────────────────────────────────────────────────── */

/**
 * A pack is a topic and its words, most obvious first: she expects the words
 * at the top. `words` is an array, or text with one word per line. A line is
 * "name, other spelling, other name | note".
 */
export function makePack({ id = 'custom', name = 'Your topic', ask, one, words = [], ...rest }) {
  const lines = Array.isArray(words) ? words : String(words).split('\n');
  const entries = [];
  const taken = new Set();
  for (const line of lines) {
    const [names, note = ''] = String(line).split('|');
    const forms = [];
    for (const text of names.split(',').map((s) => s.trim()).filter(Boolean)) {
      const key = toKey(text);
      if (key.length < 2 || taken.has(key)) continue;
      taken.add(key);
      forms.push({ key, text });
    }
    if (forms.length) entries.push({ i: entries.length, name: forms[0].text, note: note.trim(), forms });
  }
  const single = one || name.toLowerCase();
  return { ...rest, id, name, one: single, ask: ask || `any ${single}`, entries };
}

/* ── Days ───────────────────────────────────────────────────────────────── */

const DAY = 86400000;
const utc = (date) => Date.parse(`${date}T00:00:00Z`);

export const isDate = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date || '') && !Number.isNaN(utc(date));

/** 1 on the first day; the same for everyone who plays that date. */
export const dayNumber = (date) => Math.round((utc(date) - utc(FIRST_DAY)) / DAY) + 1;

/** Which topic a date gets. `ids` is the list of topic ids in rota order. */
export const topicFor = (date, ids) => ids[(((dayNumber(date) - 1) % ids.length) + ids.length) % ids.length];

/* Small seeded generator (mulberry32 over an FNV-1a hash). */
function random(seed) {
  let h = 2166136261;
  for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => {
    h = (h + 0x6D2B79F5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* She still expects the obvious words first, but not in the same order every
 * day, so a topic that comes round again does not play the same way. */
function expectations(entries, seed) {
  const next = random(seed);
  return entries
    .map((e) => ({ e, at: (e.i + 3) * (0.55 + 0.9 * next()) }))
    .sort((a, b) => a.at - b.at)
    .map((x) => x.e);
}

/* ── The game ───────────────────────────────────────────────────────────── */

export function newGame(pack, { seed = 'varjit', rounds = ROUNDS, lamps = LAMPS } = {}) {
  return {
    pack,
    seed: String(seed),
    order: expectations(pack.entries, `${pack.id}/${seed}`),
    rounds,
    lamps,
    prefix: '',
    used: new Set(),     // entries already spelled
    guessed: new Set(),  // entries she has already expected
    ban: null,           // { letter, entry } or null when she has no objection
    trail: [],           // this word so far: [{ letter, ban }]
    beaten: 0,           // forbidden letters got past in this word
    words: [],           // [{ name, spelled, note, bans }]
    score: 0,
    moves: '',
    status: 'playing',   // 'playing' | 'won' | 'lost'
  };
}

/** Start a game and let her forbid the first letter. */
export function start(pack, options) {
  const game = newGame(pack, options);
  object(game);
  return game;
}

const startsWith = (entry, prefix) => entry.forms.some((f) => f.key.startsWith(prefix));
const nextLetters = (entry, prefix) => entry.forms
  .filter((f) => f.key.length > prefix.length && f.key.startsWith(prefix))
  .map((f) => f.key[prefix.length]);

const open = (game) => game.order.filter((e) => !game.used.has(e.i));

/** The word the current letters already spell, if any. */
export function spelled(game) {
  for (const entry of open(game)) {
    const form = entry.forms.find((f) => f.key === game.prefix);
    if (form) return { entry, form };
  }
  return null;
}

/* Her turn. She expects the most obvious word that fits the letters so far and
 * forbids its next letter, unless that would leave no other word open. */
function object(game) {
  const { prefix } = game;
  const heading = open(game).filter((e) => nextLetters(e, prefix).length);
  const fresh = heading.find((e) => !game.guessed.has(e.i));
  const entry = fresh || heading[0];
  game.ban = null;
  if (!entry) return;
  const letter = nextLetters(entry, prefix)[0];
  const wayOut = spelled(game)
    || heading.some((e) => e !== entry && nextLetters(e, prefix).some((l) => l !== letter));
  if (!wayOut) return;
  game.ban = { letter, entry };
  game.guessed.add(entry.i);
}

/** How many words are still open from here. */
export function waysOut(game) {
  const banned = game.ban && game.ban.letter;
  return open(game).filter((e) => e.forms.some((f) => f.key.startsWith(game.prefix)
    && (f.key === game.prefix || f.key[game.prefix.length] !== banned))).length;
}

/** The next move, as one character. Returns what happened: { type, ... }. */
export function play(game, move) {
  if (game.status !== 'playing') return { type: 'over' };
  if (move === FINISH) return finish(game);
  if (move === GIVE_UP) return giveUp(game);
  const letter = toKey(move);
  if (letter.length !== 1) return { type: 'ignored' };

  if (game.ban && game.ban.letter === letter) return { type: 'forbidden', letter };

  const tried = game.prefix + letter;
  if (!open(game).some((e) => startsWith(e, tried))) {
    const said = game.order.find((e) => game.used.has(e.i) && startsWith(e, tried));
    if (said) return { type: 'said', letter, tried, name: said.name };
    game.moves += letter;
    return { type: 'dead', letter, tried, ...burn(game) };
  }

  const dodged = game.ban;
  game.moves += letter;
  game.prefix = tried;
  game.trail.push({ letter, ban: dodged ? dodged.letter : null });
  if (dodged) game.beaten += 1;

  const word = spelled(game);
  const longer = open(game).some((e) => nextLetters(e, tried).length);
  if (word && !longer) return { type: 'word', letter, dodged, ...complete(game, word) };
  object(game);
  return { type: 'letter', letter, dodged, canFinish: Boolean(word) };
}

function finish(game) {
  const word = spelled(game);
  if (!word) return { type: 'ignored' };
  game.moves += FINISH;
  return { type: 'word', dodged: null, ...complete(game, word) };
}

function complete(game, { entry, form }) {
  const word = { name: entry.name, spelled: form.text, note: entry.note, bans: game.beaten };
  game.used.add(entry.i);
  game.words.push(word);
  game.score += game.beaten;
  nextWord(game);
  if (game.words.length >= game.rounds || !open(game).length) game.status = 'won';
  else object(game);
  return { word, status: game.status };
}

function giveUp(game) {
  const ways = findWaysOut(game);
  const from = game.prefix;
  game.moves += GIVE_UP;
  nextWord(game);
  const burnt = burn(game);
  if (game.status === 'playing') object(game);
  return { type: 'gave-up', from, ways, ...burnt };
}

function burn(game) {
  game.lamps -= 1;
  if (game.lamps <= 0) { game.status = 'lost'; game.ban = null; }
  return { lamps: game.lamps, status: game.status };
}

function nextWord(game) {
  game.prefix = '';
  game.trail = [];
  game.beaten = 0;
  game.ban = null;
}

const clone = (game) => ({
  ...game,
  used: new Set(game.used),
  guessed: new Set(game.guessed),
  trail: [...game.trail],
  words: [...game.words],
});

/** Words that could really have been finished from here, past everything she would still forbid. */
export function findWaysOut(game, limit = 3) {
  const found = [];
  const target = game.words.length;
  const reach = (from, entry, form) => {
    const g = clone(from);
    g.rounds = Infinity;
    for (const letter of form.key.slice(g.prefix.length)) {
      const r = play(g, letter);
      if (r.type === 'word') return r.word.name === entry.name;
      if (r.type !== 'letter') return false;
    }
    const r = play(g, FINISH);
    return r.type === 'word' && g.words.length > target;
  };
  // Best-known names first; a word's other names only when those run out.
  for (const names of [(forms) => forms.slice(0, 1), (forms) => forms.slice(1)]) {
    for (const entry of open(game)) {
      if (found.length >= limit) return found;
      if (found.some((way) => way.name === entry.name)) continue;
      const form = names(entry.forms).find((f) => f.key.startsWith(game.prefix) && reach(game, entry, f));
      if (form) found.push({ name: entry.name, spelled: form.text, note: entry.note });
    }
  }
  return found;
}

/* ── Results ────────────────────────────────────────────────────────────── */

export function result(game) {
  return {
    v: VERSION,
    won: game.status === 'won',
    score: game.score,
    lamps: Math.max(0, game.lamps),
    words: game.words.map((w) => ({ ...w })),
    moves: game.moves,
  };
}

/**
 * Play a finished game again from its moves. Use this on a server before you
 * put a score on a leaderboard: never trust the number a browser sends.
 */
export function replay(pack, { seed, moves = '' }) {
  const game = start(pack, { seed });
  for (const move of moves) {
    const before = game.moves.length;
    play(game, move);
    if (game.moves.length === before) return { ...result(game), valid: false };
  }
  return { ...result(game), valid: true, over: game.status !== 'playing' };
}
