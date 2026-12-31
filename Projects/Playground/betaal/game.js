/* Betaal: the game on the page.
 *
 * He tells a tale, one line at a time, while the king walks. Then he asks, and
 * the king has until his head bursts to answer. An answer is a vote; the count
 * comes back with what the king said nine hundred years ago.
 */

import { $, animate, el, open, query, share } from '/Projects/Playground/shared/kit.js?v=0087eae0';
import { results, vote } from '/Projects/Playground/shared/crowd.js?v=8c2da3c5';
import { TALES } from '/Projects/Playground/betaal/tales.js?v=235ce728';

const PATIENCE = 26000; // ms before a silent head bursts
const BURST = 9;        // the vote of a burst head, or of a silence
const NIGHTS = TALES.length;

const game = open('betaal');
const saved = game.load(); // { [tale]: { said, burst, night } }
const stage = $('stage');
const panel = $('panel');
const pinned = TALES.find((tale) => tale.id === query.get('tale'));
const tonight = pinned || TALES[(game.day - 1) % NIGHTS];
let tale = tonight;
let clock;

const nightOf = (one) => TALES.indexOf(one) + 1;
const button = (text, onclick, className = 'go') => el('button', { type: 'button', textContent: text, onclick, className });

function show(...children) {
  panel.replaceChildren(...children);
}

function pose({ scene = 'road', walking = false, aching = false, headless = false, gone = false }) {
  stage.dataset.scene = scene;
  stage.classList.toggle('is-walking', walking);
  stage.classList.toggle('is-aching', aching);
  stage.classList.toggle('is-headless', headless);
  stage.classList.toggle('is-gone', gone || scene === 'tree');
}

function ache(amount) {
  stage.style.setProperty('--ache', amount.toFixed(3));
  stage.style.setProperty('--beat', `${(1 - amount * 0.68).toFixed(2)}s`);
}

/** His jaw moves for about as long as it takes to say this. */
function talk(text) {
  stage.classList.add('is-talking');
  clearTimeout(talk.timer);
  talk.timer = setTimeout(() => stage.classList.remove('is-talking'), Math.min(4200, 500 + text.length * 32));
}

/* ── The tree ───────────────────────────────────────────────────────────── */

function begin() {
  $('night').textContent = `Night ${nightOf(tale)} of ${NIGHTS}`;
  ache(0);
  pose({ scene: 'tree' });
  show(
    el('p', { className: 'line', textContent: 'You are King Vikram. Take the ghost down from his tree and carry him through the burning ground, without a word. He will talk the whole way.' }),
    button('Cut him down', () => tell(0)),
  );
}

/* ── The tale ───────────────────────────────────────────────────────────── */

function tell(i) {
  if (i === tale.lines.length) return ask();
  pose({ walking: true });
  const text = tale.lines[i];
  const line = el('p', { className: 'line' });
  text.split(' ').forEach((word, n) => {
    const span = el('span', { className: 'word', textContent: word });
    span.style.animationDelay = `${n * 45}ms`;
    line.append(span, ' ');
  });
  talk(text);
  show(line, button('Keep walking', () => tell(i + 1)));
  panel.querySelector('.go').focus({ preventScroll: true });
  if (i === 0) game.tell('start', { tale: tale.id });
}

/* ── The question ───────────────────────────────────────────────────────── */

function ask(again = false) {
  pose({ aching: !again });
  talk(tale.ask);
  const curse = el('p', {
    className: 'curse',
    textContent: again ? 'Your head is back on, more or less. What do you say?' : 'If you know the answer and stay silent, your head will burst.',
  });
  show(
    el('h2', { className: 'ask', textContent: tale.ask }),
    curse,
    el('ul', { className: 'answers' }, ...tale.answers.map((text, i) => el('li', {}, button(text, () => answer(i, again), 'answer')))),
  );
  if (again) return;

  const started = performance.now();
  const states = [[0.3, 'Your head is starting to hurt.'], [0.58, 'It is getting hot in there.'], [0.8, 'Your head is cracking. Say something!']];
  clearInterval(clock);
  clock = setInterval(() => {
    const silent = (performance.now() - started) / PATIENCE;
    ache(Math.min(1, silent));
    while (states.length && silent > states[0][0]) {
      curse.textContent = states.shift()[1];
      curse.classList.add('is-hot');
    }
    if (silent >= 1) {
      clearInterval(clock);
      if (tale.king === null) answer(BURST);
      else burst();
    }
  }, 120);
}

/** A hundred pieces, as he promised. */
function burst() {
  const head = stage.querySelector('.skull').getBBox();
  const at = stage.querySelector('.skull').getCTM();
  const from = new DOMPoint(head.x + head.width / 2, head.y + head.height / 2).matrixTransform(at);
  const scale = $('bits').getCTM().a;
  const x = (from.x - $('bits').getCTM().e) / scale;
  const y = (from.y - $('bits').getCTM().f) / scale;
  const colours = ['#1C0D07', '#7C2D13', '#E33A1C', '#FFE2A0'];
  const bits = Array.from({ length: 100 }, (_, i) => {
    const bit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const r = 2 + Math.random() * 6;
    bit.setAttribute('d', `M${-r} ${r * 0.6} ${r * 0.8} ${r} ${r * 0.2} ${-r}Z`);
    bit.setAttribute('fill', colours[i % 4]);
    $('bits').append(bit);
    const angle = Math.random() * Math.PI * 2;
    const reach = 40 + Math.random() * 150;
    const land = 296 + Math.random() * 16;
    const place = (dx, dy, turn) => `translate(${x + dx}px, ${y + dy}px) rotate(${turn}deg)`;
    bit.animate([
      { transform: place(0, 0, 0), easing: 'cubic-bezier(0.1, 0.7, 0.4, 1)' },
      { transform: place(Math.cos(angle) * reach, Math.sin(angle) * reach * 0.8 - 30, 260), offset: 0.35, easing: 'cubic-bezier(0.6, 0, 0.9, 0.6)' },
      { transform: place(Math.cos(angle) * reach * 1.25, land - y, 500 + Math.random() * 300) },
    ], { duration: 1100 + Math.random() * 500, fill: 'forwards' });
    return bit;
  });
  ache(0);
  pose({ headless: true });
  game.tell('burst', { tale: tale.id });
  if (!saved[tale.id]) {
    saved[tale.id] = { said: null, burst: true, night: game.date };
    game.save(saved);
    vote(`betaal-${tale.id}`, BURST);
  }
  show(
    el('h2', { className: 'ask', textContent: 'Your head has burst into a hundred pieces.' }),
    el('p', { className: 'curse', textContent: 'You knew, and you said nothing. He did warn you.' }),
    button('Pick them up and answer', () => {
      const gather = bits.map((bit) => bit.animate({ transform: `translate(${x}px, ${y}px)` }, { duration: 420, fill: 'forwards', easing: 'ease-in' }).finished);
      Promise.all(gather).finally(() => { $('bits').replaceChildren(); ask(true); });
    }),
  );
}

/* ── The answer, and everyone else's ────────────────────────────────────── */

async function answer(said) {
  clearInterval(clock);
  const before = saved[tale.id];
  const silent = said === BURST;
  saved[tale.id] = { said, burst: Boolean(before?.burst), night: game.date };
  game.save(saved);
  ache(0);
  const counts = vote(`betaal-${tale.id}`, said);
  pose({ walking: silent });
  if (!silent) flyOff();
  talk(silent ? tale.silence : tale.after);
  await reveal(counts);
  game.tell('end', summary());
}

function flyOff() {
  pose({ gone: true });
  const flyer = $('flyer');
  flyer.animate([
    { opacity: 1, transform: 'translate(172px, 114px) scale(1)' },
    { opacity: 1, transform: 'translate(236px, 70px) scale(1.15) rotate(8deg)', offset: 0.35 },
    { opacity: 1, transform: 'translate(120px, 48px) scale(0.8) rotate(-14deg)', offset: 0.7 },
    { opacity: 0, transform: 'translate(-60px, 90px) scale(0.5) rotate(-24deg)' },
  ], { duration: 1500, easing: 'ease-in-out' });
}

function shareText() {
  const { said, burst } = saved[tale.id];
  const mine = said === BURST ? 'I kept quiet.' : `${burst ? '💥 My head burst. Then I said' : 'I said'}: ${tale.answers[said]}`;
  const link = query.get('share') ? game.link : `${game.link}?tale=${tale.id}`;
  return `👻 ${tale.pitch}\n${mine}\nWhat do you say?\n${link}`;
}

const summary = () => {
  const { said, burst } = saved[tale.id];
  return {
    ...game.about, mode: tale === tonight && !pinned ? 'daily' : 'extra',
    score: burst ? 0 : 1, outOf: 1, label: burst ? 'Head burst' : 'Answered',
    tale: tale.id, night: nightOf(tale), question: tale.pitch, answer: tale.answers[said] || null,
    king: tale.answers[tale.king] || null, agreed: said === (tale.king ?? BURST), burst, share: shareText(),
  };
};

const heard = () => TALES.filter((one) => saved[one.id] && saved[one.id].said !== null);

async function reveal(counting) {
  const { said, burst } = saved[tale.id];
  const silent = said === BURST;
  const list = el('ul', { className: 'answers' });
  const crowd = el('p', { className: 'crowd' });
  const rows = tale.answers.map((text, i) => {
    const row = el('li', { className: `answer${i === said ? ' is-yours' : ''}` });
    const who = i === tale.king ? (i === said ? 'You and the king' : 'The king') : i === said ? 'You' : '';
    row.append(el('span', { className: 'bar' }), el('span', {}, text, ...(who ? [el('span', { className: 'who', textContent: who })] : [])), el('span', { className: 'share' }));
    list.append(row);
    return row;
  });

  const following = TALES[nightOf(tale) % NIGHTS];
  const another = [...TALES.slice(nightOf(tale)), ...TALES.slice(0, nightOf(tale))].find((one) => !saved[one.id]);
  const passOn = button('Ask a friend', (e) => share(e.target, shareText()));
  show(
    el('p', { className: 'verdict', textContent: silent ? `“${tale.silence}”` : `“${tale.after}”` }),
    list,
    crowd,
    el('div', { className: 'old' },
      el('b', { textContent: tale.king === null ? 'What the king said: nothing' : 'What the king said' }),
      el('span', { textContent: tale.why }),
      el('cite', { textContent: `From Somadeva’s Kathasaritsagara, 11th century. The ghost’s tale no. ${tale.was}.` })),
    el('div', { className: 'actions' }, passOn, ...(another ? [button(silent ? 'Hear another of his tales' : 'Take him down again', () => { tale = another; begin(); }, 'quiet')] : [])),
    el('p', {
      className: 'next',
      textContent: silent ? 'You carried him all the way.'
        : tale === tonight && !pinned ? `He is back on his tree. Tomorrow is night ${nightOf(following)}.` : `He is back on his tree. You have heard ${heard().length} of his ${NIGHTS} tales.`,
    }),
  );
  if (burst && !silent) list.before(el('p', { className: 'curse', textContent: 'Your head burst first. It has been put back.' }));

  const counts = await counting;
  if (!counts) return;
  const votes = tale.answers.map((_, i) => counts[i]);
  const total = votes.reduce((a, b) => a + b, 0);
  rows.forEach((row, i) => {
    row.style.setProperty('--share', total ? votes[i] / total : 0);
    animate(row.querySelector('.bar'), 'bar');
    row.querySelector('.share').textContent = total >= 10 ? `${Math.round((100 * votes[i]) / total)}%` : votes[i] || '';
  });
  const quiet = counts[BURST];
  crowd.textContent = [
    total < 2 ? (silent ? '' : 'You are the first to answer this one.') : `${total.toLocaleString('en-IN')} people have answered.`,
    quiet && !(quiet === 1 && (silent || burst)) ? `${quiet.toLocaleString('en-IN')} ${tale.king === null ? 'kept quiet' : `head${quiet === 1 ? '' : 's'} burst`}.` : '',
  ].filter(Boolean).join(' ');
}

/* ── Start ──────────────────────────────────────────────────────────────── */

const done = saved[tale.id]?.said !== undefined && saved[tale.id]?.said !== null;
if (done) {
  $('night').textContent = `Night ${nightOf(tale)} of ${NIGHTS}`;
  pose({ scene: 'tree' });
  reveal(results(`betaal-${tale.id}`));
} else begin();
game.tell('ready', { tale: tale.id, night: nightOf(tale), playing: !done, result: done ? summary() : null });
