/* Varjit: the game on the page.
 *
 * The rules live in engine.js and the words in topics.js. This file draws the
 * game, keeps today's game in this browser, and tells the page or app around
 * it what happens (see `tell`).
 */

import {
  FINISH, GIVE_UP, VERSION,
  dayNumber, isDate, makePack, play, result, spelled, start, topicFor, waysOut,
} from '/Projects/Varjit/engine.js?v=983b8087';
import { TOPICS, TOPIC_IDS } from '/Projects/Varjit/topics.js?v=63292ccc';

const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const hash = new URLSearchParams(location.hash.slice(1));
const PLAY = 'https://navajitd.github.io/Projects/Varjit/play.html';

document.body.classList.toggle('is-embedded', query.has('embed'));
document.body.classList.toggle('is-plain', query.get('theme') === 'plain');

/* ── What to play ───────────────────────────────────────────────────────── */

const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

const builtIn = (id) => {
  const topic = TOPICS.find((t) => t.id === id);
  return topic && makePack(topic);
};

/** A host's own words, from the address: #pack={"name":…,"words":[…]} */
function hostPack() {
  if (!hash.get('pack')) return null;
  try {
    const { name, words, ask, one } = JSON.parse(hash.get('pack'));
    const pack = makePack({ id: 'custom', name: String(name || 'Your topic').slice(0, 40), words, ask, one });
    return pack.entries.length ? pack : null;
  } catch {
    return null;
  }
}

const fixedPack = hostPack() || builtIn(query.get('topic'));
const fixedDate = isDate(query.get('date')) ? query.get('date') : null;

let round;  // { pack, date, seed, mode, startedAt, ms }
let game;
let quips = 0;

function daily() {
  const date = fixedDate || today();
  return { pack: fixedPack || builtIn(topicFor(date, TOPIC_IDS)), date, seed: date, mode: 'daily' };
}

function practice(pack) {
  const seed = `practice-${Math.random().toString(36).slice(2, 10)}`;
  return { pack, date: round.date, seed, mode: 'practice' };
}

/* ── Saved games: only today's, only in this browser ────────────────────── */

const slot = () => `varjit:${round.pack.id === 'custom' ? `custom:${round.pack.name}` : round.pack.id}`;

const store = {
  read() {
    try { return JSON.parse(localStorage.getItem(slot())) || null; } catch { return null; }
  },
  write(value) {
    try { localStorage.setItem(slot(), JSON.stringify(value)); } catch { /* private window or blocked storage */ }
  },
};

function save() {
  if (round.mode === 'daily') store.write({ v: VERSION, seed: round.seed, moves: game.moves, ms: elapsed() });
}

function restore() {
  const saved = round.mode === 'daily' && store.read();
  if (!saved || saved.v !== VERSION || saved.seed !== round.seed || !saved.moves) return;
  const again = start(round.pack, { seed: round.seed });
  for (const move of saved.moves) {
    const before = again.moves.length;
    play(again, move);
    if (again.moves.length === before) return; // the word list has changed since: begin afresh
  }
  game = again;
  round.ms = saved.ms || 0;
}

/** "No. 12: Mithai" for the shared daily game, "Mithai" for anything else. */
function title() {
  const day = dayNumber(round.date);
  const shared = round.mode === 'daily' && !fixedPack && day > 0;
  return shared ? `No. ${day}: ${round.pack.name}` : round.pack.name;
}

const elapsed = () => Math.round(round.ms + (round.startedAt ? performance.now() - round.startedAt : 0));

/* ── Telling the page or app around the game ────────────────────────────── */

const about = () => ({
  topic: round.pack.id,
  name: round.pack.name,
  date: round.date,
  day: dayNumber(round.date),
  seed: round.seed,
  mode: round.mode,
});

function tell(type, data = {}) {
  const message = { source: 'varjit', v: VERSION, type, data };
  if (window.parent !== window) window.parent.postMessage(message, '*');
  const text = JSON.stringify(message);
  window.ReactNativeWebView?.postMessage?.(text);           // React Native
  const ios = window.webkit?.messageHandlers;               // Flutter on iOS has both: tell one
  (window.Varjit?.postMessage ? window.Varjit : ios?.Varjit || ios?.varjit)?.postMessage(text);
}

/* ── Words ──────────────────────────────────────────────────────────────── */

const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const either = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} or ${list.at(-1)}`);

/* "Bhindi" and "okra" are different names; "ladoo" and "laddu", or "khasta
 * khaja" and "khaja", are not. */
function otherName(word) {
  const [spelt, name] = [word.spelled, word.name].map((text) => text.toLowerCase().split(' '));
  const a = spelt.filter((part) => !name.includes(part)).join(' ');
  const b = name.filter((part) => !spelt.includes(part)).join(' ');
  if (!a || !b) return false;
  const row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length] / Math.max(a.length, b.length) > 0.5;
}

const DODGED = [
  (w) => `I had you down for ${w}.`,
  (w) => `Not ${w}, then.`,
  (w) => `I was ready for ${w}.`,
  (w) => `So it isn’t ${w}.`,
  (w) => `You did think of ${w}.`,
];
const ALLOWED = ['That counts.', 'I’ll allow it.', 'Fine.'];

function accepted(word) {
  const name = capital(word.spelled);
  const verdict = ALLOWED[(game.words.length - 1) % ALLOWED.length];
  if (otherName(word)) return `${name} is ${word.name}. ${verdict}`;
  if (!word.note) return `${name}. ${verdict}`;
  return round.pack.id === 'city' ? `${name}, ${word.note}. ${verdict}` : `${name}, from ${word.note}. ${verdict}`;
}

/* ── Drawing ────────────────────────────────────────────────────────────── */

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const LAMP = `<svg class="lamp" viewBox="0 0 26 28" aria-hidden="true">
  <path class="flame" d="M13 1c4 5 5 8 5 11a5 5 0 0 1-10 0c0-3 1-6 5-11Z"/>
  <path class="smoke" d="M13 15c-3-3 3-5 0-9"/>
  <path class="bowl" d="M1 17h24c0 6-5 10-12 10S1 23 1 17Z"/></svg>`;

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

function drawOnce() {
  $('lamps').innerHTML = LAMP.repeat(3);
  $('keys').replaceChildren(...ROWS.map((row) => el('div', { className: 'row' },
    ...[...row].map((letter) => {
      const key = el('button', { type: 'button', className: 'key', textContent: letter });
      key.dataset.letter = letter;
      return key;
    }))));
}

function say(line, more = '') {
  $('says').replaceChildren(el('span', {}, el('strong', { textContent: line }), ` ${more}`));
}

function animate(node, name) {
  node.classList.remove('is-new', 'is-refused');
  void node.offsetWidth;
  node.classList.add(name);
}

function drawSign({ letter = '', score = null }) {
  const sign = $('sign');
  sign.classList.toggle('is-silent', !letter && score === null);
  sign.classList.toggle('is-score', score !== null);
  $('signLetter').textContent = score === null ? letter : score;
}

function draw({ fresh = false } = {}) {
  const { ban } = game;
  const over = game.status !== 'playing';

  [...$('lamps').children].forEach((lamp, i) => lamp.classList.toggle('is-out', i >= game.lamps));
  $('lamps').setAttribute('aria-label', `${plural(Math.max(0, game.lamps), 'lamp')} lit`);

  $('board').hidden = over;
  $('play').hidden = over;
  $('tally').hidden = !over;
  $('after').hidden = !over;
  if (over) return drawEnd();

  const { pack } = round;
  $('topic').replaceChildren(...[
    pack.te && el('span', { lang: 'te', textContent: pack.te }),
    pack.bn && el('span', { lang: 'bn', textContent: pack.bn }),
    pack.hi && el('span', { lang: 'hi', textContent: pack.hi }),
    el('span', { className: 'en', textContent: pack.name }),
  ].filter(Boolean));

  const cells = game.trail.map(({ letter, ban: was }, i) => {
    const cell = el('span', { className: 'cell', textContent: letter });
    if (was) cell.append(el('s', { textContent: was }));
    if (fresh && i === game.trail.length - 1) cell.classList.add('is-in');
    return cell;
  });
  const next = el('span', { className: 'cell is-next' }, '\u00a0');
  if (ban) next.append(el('s', { textContent: ban.letter }));
  $('word').replaceChildren(el('span', { className: 'letters' }, ...cells, next));
  fit();
  $('word').setAttribute('aria-label', game.prefix
    ? `Spelled so far: ${[...game.prefix].join(' ')}` : 'Nothing spelled yet');

  $('ways').textContent = plural(waysOut(game), 'way out', 'ways out');

  $('verse').replaceChildren(...Array.from({ length: game.rounds }, (_, i) => {
    const word = game.words[i];
    const li = el('li', {}, word
      ? capital(word.spelled)
      : el('span', { className: 'empty', textContent: String(i + 1) }));
    if (i === game.words.length) li.className = 'is-now';
    return li;
  }));

  for (const key of document.querySelectorAll('.key')) {
    const forbidden = Boolean(ban && key.dataset.letter === ban.letter);
    key.classList.toggle('is-forbidden', forbidden);
    key.setAttribute('aria-label', forbidden ? `${key.dataset.letter}, forbidden` : key.dataset.letter);
  }

  const word = spelled(game);
  $('done').hidden = !word;
  drawSign({ letter: ban ? ban.letter : '' });
}

function fit() {
  const letters = $('word').firstElementChild;
  if (!letters || !$('word').clientWidth) return;
  letters.style.fontSize = '';
  const room = $('word').clientWidth * 0.95 / letters.offsetWidth;
  if (room < 1) letters.style.fontSize = `${parseFloat(getComputedStyle(letters).fontSize) * room}px`;
}

function drawEnd() {
  drawSign({ score: game.score });

  const rows = game.words.map((word) => el('li', {},
    el('div', {},
      el('b', { textContent: capital(word.spelled) }),
      el('span', { textContent: [otherName(word) && capital(word.name), word.note].filter(Boolean).join(' · ') })),
    Object.assign(el('div', { className: 'dots' }, ...Array.from({ length: word.bans }, () => el('i'))),
      { title: `${plural(word.bans, 'forbidden letter')} beaten` })));
  if (!rows.length) rows.push(el('li', {}, el('div', {}, el('b', { textContent: 'No words this time' }))));
  $('tally').replaceChildren(
    el('p', { className: 'board-title', textContent: title() }),
    el('ol', { className: 'tally' }, ...rows),
  );

  $('share').textContent = 'Share';
  const tomorrow = new Date(Date.parse(`${round.date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  const { name } = TOPICS.find((t) => t.id === topicFor(tomorrow, TOPIC_IDS));
  $('next').textContent = fixedPack
    ? 'She changes her mind every day. Until tomorrow:'
    : `Tomorrow’s topic: ${name}. Until then, try any topic:`;
  $('topics').replaceChildren(...(fixedPack ? [fixedPack] : TOPICS).map((topic) => {
    const button = el('button', { type: 'button', textContent: fixedPack ? 'Play again' : topic.name });
    button.onclick = () => begin(practice(fixedPack || builtIn(topic.id)));
    return button;
  }));
}

/* ── Her face ───────────────────────────────────────────────────────────── */

const move = (id, x, y) => { $(id).style.transform = `translate(${x}px, ${y}px)`; };

function look(x, y) {
  const eyes = document.querySelector('.eyes').getBoundingClientRect();
  if (!eyes.width) return;
  const dx = x - (eyes.left + eyes.width / 2);
  const dy = y - (eyes.top + eyes.height * 0.6);
  const reach = Math.hypot(dx, dy) || 1;
  const pull = Math.min(1, reach / 160);
  for (const id of ['pupilL', 'pupilR']) move(id, (dx / reach) * 20 * pull, (dy / reach) * 8 * pull);
}

const FACES = {
  watching: { lid: 4, brow: 0 },
  sharp: { lid: 14, brow: 5 },    // she has just forbidden something
  bored: { lid: 26, brow: 2 },    // no objection
  surprised: { lid: -8, brow: -6 }, // you got past her
  smug: { lid: 22, brow: -3 },
  beaten: { lid: 46, brow: 3 },
};

function face(name) {
  const { lid, brow } = FACES[name];
  move('lidL', 0, lid); move('lidR', 0, lid);
  move('browL', 0, brow); move('browR', 0, brow);
}

let settling;
function react(first, then) {
  clearTimeout(settling);
  face(first);
  settling = setTimeout(() => face(then), 650);
}

document.addEventListener('pointermove', (e) => look(e.clientX, e.clientY), { passive: true });

/* ── Playing ────────────────────────────────────────────────────────────── */

const objection = () => (game.ban ? `Not ${game.ban.letter}.` : 'No objection.');

const past = () => `You got past me ${['0 times', 'once', 'twice'][game.score] || `${game.score} times`}.`;

/* A fast typist who runs into a forbidden letter has the rest of the word
 * already on the way. Hold those letters back, or they would cost lamps. */
let heldUntil = 0;

function act(input) {
  if (game.status !== 'playing' || performance.now() < heldUntil) return;
  if (!round.startedAt) round.startedAt = performance.now();
  const r = play(game, input);

  if (r.type === 'forbidden') {
    heldUntil = performance.now() + 500;
    say(`${r.letter} is forbidden.`);
    animate($('sign'), 'is-refused');
    react('sharp', 'watching');
    return;
  }
  if (r.type === 'said') {
    heldUntil = performance.now() + 500;
    say(`You have already said ${r.name}.`, objection());
    return;
  }
  if (r.type === 'ignored') return;

  save();
  draw({ fresh: r.type === 'letter' });

  const playing = game.status === 'playing';
  if (r.type === 'letter') {
    const quip = r.dodged ? DODGED[quips++ % DODGED.length](r.dodged.entry.name) : '';
    say(objection(), r.canFinish ? 'You may stop there.' : quip);
    react(r.dodged ? 'surprised' : 'watching', game.ban ? 'sharp' : 'bored');
    const { letter, ban } = game.trail.at(-1);
    tell('letter', { letter, past: ban, spelled: game.prefix, forbidden: game.ban?.letter ?? null, waysOut: waysOut(game) });
  } else if (r.type === 'word') {
    const all = game.words.length === game.rounds ? 'Four words.' : 'You have used every word I know.';
    if (playing) say(accepted(r.word), objection());
    else say(all, past());
    react('surprised', playing ? 'sharp' : 'beaten');
    tell('word', { ...r.word, number: game.words.length, score: game.score });
  } else {
    if (r.type === 'dead') heldUntil = performance.now() + 500;
    say(r.type === 'dead'
      ? `I know no ${round.pack.one} that starts with ${r.tried}.`
      : `You could have said ${either(r.ways.map((w) => (otherName(w) ? `${w.spelled} (${w.name})` : w.spelled)))}.`,
    playing ? `That cost you a lamp. ${objection()}` : `That was your last lamp. ${past()}`);
    react('smug', playing ? 'sharp' : 'smug');
    tell('lamp', { lamps: game.lamps, reason: r.type === 'dead' ? 'no-such-word' : 'gave-up', tried: r.tried ?? r.from });
  }

  if (playing) {
    if (game.ban) animate($('sign'), 'is-new');
  } else {
    $('share').focus({ preventScroll: true });
    tell('end', summary());
  }
}

const summary = () => ({ ...about(), ...result(game), ms: elapsed(), share: shareText() });

/* ── Sharing ────────────────────────────────────────────────────────────── */

function shareText() {
  const heading = `Varjit${title().startsWith('No. ') ? '' : ':'} ${title()}`;
  const rows = game.words.map((w) => `${'🚫'.repeat(w.bans)}✅`);
  if (game.status === 'lost') rows.push('❌');
  const lamps = game.lamps > 0 ? ` ${'🪔'.repeat(game.lamps)}` : '';
  return [heading, ...rows, `Got past her ${plural(game.score, 'time')}${lamps}`, query.get('share') || PLAY].join('\n');
}

async function share() {
  const text = shareText();
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.share) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const box = el('textarea', { value: text });
    box.style.cssText = 'position:fixed;opacity:0';
    document.body.append(box);
    box.select();
    document.execCommand('copy');
    box.remove();
  }
  $('share').textContent = 'Copied';
}

/* ── Start ──────────────────────────────────────────────────────────────── */

function begin(next) {
  round = { ms: 0, startedAt: 0, ...next };
  quips = 0;
  game = start(round.pack, { seed: round.seed });
  restore();
  draw();
  if (game.status === 'playing') {
    say(`Spell ${round.pack.ask}.`, game.moves
      ? `Where were we? ${objection()}` : 'Before each letter, I forbid the one you want.');
    face('sharp');
    if (game.ban) animate($('sign'), 'is-new');
  } else {
    say(game.status === 'won' ? 'You have beaten me today.' : 'I stopped you today.', 'Come back tomorrow.');
    face(game.status === 'won' ? 'beaten' : 'smug');
  }
}

drawOnce();
// A clicked key must not keep the focus: Enter would then press it again.
$('keys').addEventListener('mousedown', (e) => e.preventDefault());
$('keys').addEventListener('click', (e) => {
  const key = e.target.closest('.key');
  if (!key) return;
  window.focus(); // in an embed, let a real keyboard take over from here
  const box = key.getBoundingClientRect();
  look(box.left + box.width / 2, box.top);
  act(key.dataset.letter);
});
$('giveUp').addEventListener('click', () => act(GIVE_UP));
$('done').addEventListener('click', () => act(FINISH));
$('share').addEventListener('click', share);
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^[a-z]$/i.test(e.key)) act(e.key.toUpperCase());
  else if (e.key === 'Enter' && !$('done').hidden && !$('play').hidden && e.target.tagName !== 'BUTTON') act(FINISH);
  else if (e.key === 'Backspace' && game.status === 'playing') say('What is said is said.', objection());
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && round.mode === 'daily' && !fixedDate && round.date !== today()) begin(daily());
});
new ResizeObserver(() => {
  fit();
  if (query.has('embed')) tell('size', { height: Math.ceil($('room').getBoundingClientRect().height) });
}).observe($('room'));
document.fonts.ready.then(fit);

begin(daily());
tell('ready', { ...about(), playing: game.status === 'playing', result: game.status === 'playing' ? null : summary() });
