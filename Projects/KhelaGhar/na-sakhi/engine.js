/* Na Sakhi: the rules. No page and no clock in here, so a server can run them
 * too: replay(date, guesses) gives the score for what a player typed.
 */

import { dayNumber } from '../shared/day.js?v=2c7d99e5';
import { RIDDLES } from './riddles.js?v=7cb9cc06';

export const LINES = 4; // three clues, and the last line, which rhymes
export const numberOn = (date) => ((dayNumber(date) - 1) % RIDDLES.length) + 1;

/* ── What did you say? ──────────────────────────────────────────────────── */

const BEFORE = new Set('a an the my his her our your some any this that is it its he hes him im i think say guess maybe probably definitely obviously must be of course could ek mera meri mere wo woh vo yeh ye koi'.split(' '));
const AFTER = new Set('hai na sakhi right maybe obviously duh haha lol please'.split(' '));

const single = (word) => (/^[a-z]{4,}$/.test(word)
  ? word.replace(/ies$/, 'y').replace(/(ss|us|x|z|ch|sh|[^h]o)es$/, '$1').replace(/([^su])s$/, '$1') : word);

/** A guess without its capitals, articles, plurals and accents. */
export function plain(text) {
  const words = String(text ?? '').normalize('NFD')
    .replace(/[\u0300-\u036f\u200b-\u200d'’`\u093c\u09bc\u0981]/g, '').replace(/\u0901/g, '\u0902') // spellings that differ by a dot
    .normalize('NFC').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  while (words.length > 1 && BEFORE.has(words[0])) words.shift();
  while (words.length > 1 && AFTER.has(words.at(-1))) words.pop();
  return words.map(single).join(' ');
}

const joined = (text) => text.replaceAll(' ', '');
const list = (words) => new Set(words.split(',').flatMap((one) => [plain(one), joined(plain(one))]));
const BOOK = RIDDLES.map(({ is, near, lines, name }) => ({
  name: plain(name),
  is: list(is), near: near.map(([, words]) => list(words)), told: list(lines.join(' ').replace(/ /g, ',')),
}));
const KNOWN = new Set(BOOK.flatMap(({ is, near }) => [...is, ...near.flatMap((words) => [...words])]));
const LOVER = list('lover, boyfriend, bf, husband, hubby, man, guy, boy, dude, gentleman, sweetheart, beloved, ex, ex boyfriend, ex husband, crush, fiance, partner, spouse, date, tinder date, romeo, saajan, sajan, sajna, saiyan, saiyaan, piya, balam, pati, patidev, premi, premik, krishna, kanha, bor, shami, साजन, पति, प्रेमी, বর, স্বামী, প্রেমিক');

/** How many slips of the finger lie between two words: a letter missed, added, wrong or swapped with the next. */
function slips(a, b) {
  const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

/** A typing mistake in his name or in a long word, as long as it isn't another word she knows or has just said. */
function mistyped(text, { is, told, name }) {
  if (KNOWN.has(text) || told.has(text) || !/^[a-z ]{4,}$/.test(text)) return false;
  return [...is].some((word) => (word === name ? /^[a-z]{5,}$/ : /^[a-z ]{7,}$/).test(word) && word[0] === text[0]
    && slips(text, word) <= (word.length >= 8 ? 2 : 1));
}

/** What she makes of a guess. `before` holds the earlier ones.
 *
 *   right             that's him
 *   near, wrong       no, and she tells you more; `near` says which answer she has ready
 *   lover             everybody's first question, so it's free
 *   nothing, again, two, warm    not a guess yet: say it again, it costs nothing
 */
export function hear(number, guess, before = []) {
  const riddle = BOOK[number - 1];
  const { is, near } = riddle;
  const text = plain(guess);
  if (!text) return { kind: 'nothing' };
  if (before.some((one) => one !== null && plain(one) === text)) return { kind: 'again' };
  if (/\bor\b|[,;/]/i.test(String(guess))) return { kind: 'two' };
  const words = text.split(' ');
  const last = words.at(-1);
  const reply = (word) => near.findIndex((known) => known.has(word) || known.has(joined(word)));
  // "a puppy" after "a dog" gets the same answer, so she won't charge for it twice.
  const told = (i) => (before.some((one) => one !== null && hear(number, one).near === i) ? { kind: 'again' } : { kind: 'near', near: i });

  if (is.has(text) || is.has(joined(text))) return { kind: 'right' };
  if (reply(text) >= 0) return told(reply(text));
  if (LOVER.has(text)) return { kind: 'lover' };
  if (words.length <= 3 && is.has(last)) return { kind: 'right' }; // "the bathroom mirror"
  if (mistyped(text, riddle)) return { kind: 'right' };
  if (words.some((word) => is.has(word))) return { kind: 'warm' }; // "train ticket"
  if (words.length <= 3 && reply(last) >= 0) return told(reply(last));
  return { kind: 'wrong' };
}

/* ── The game ───────────────────────────────────────────────────────────── */

/** A riddle played with these guesses. `null` is "tell me more", which costs a line too. */
export function play(number, guesses) {
  let line = 1;
  let found = false;
  const before = [];
  for (const guess of guesses) {
    if (found || line > LINES) break;
    const { kind } = guess === null ? { kind: 'wrong' } : hear(number, guess, before);
    before.push(guess);
    if (kind === 'right') found = true;
    else if (kind === 'near' || kind === 'wrong') line += 1;
  }
  const over = found || line > LINES;
  return { over, found, line: Math.min(line, LINES), score: found ? LINES + 1 - line : 0, outOf: LINES };
}

/** The same for the riddle of a day: what a server needs to check a score. */
export const replay = (date, guesses) => play(numberOn(date), guesses);
