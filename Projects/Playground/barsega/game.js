/* Barsega: the game on the page.
 *
 * Today's five skies come from the weather record in skies.js, by the rules in
 * engine.js. Your own sky is live, and is settled three hours later.
 */

import { $, el, open, share } from '/Projects/Playground/shared/kit.js?v=0087eae0';
import { results, vote } from '/Projects/Playground/shared/crowd.js?v=8c2da3c5';
import { ROUNDS, replay, skiesFor } from '/Projects/Playground/barsega/engine.js?v=2742a872';
import { painter, paints } from '/Projects/Playground/barsega/sky.js?v=3b83893d';
import { fallen, places, skyNow } from '/Projects/Playground/barsega/live.js?v=ded61e83';

const WASHING = [
  ['sari', 'Ma’s good sari is out.'],
  ['banian', 'Baba’s banian is out, holes and all.'],
  ['gamchha', 'The gamchha is out.'],
  ['shirt', 'Monday’s school shirt is out.'],
  ['socks', 'The only matching socks are out.'],
];
const VERDICTS = ['Ma is not speaking to you.', 'Buy a dryer.', 'A coin would have done better.', 'Better than a coin.', 'The neighbours will ask you now.', 'The clouds report to you.'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const game = open('barsega');
const skies = skiesFor(game.date);
const paint = painter($('sky'));
const drops = $('rain').getContext('2d');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const HOUR = still ? 250 : 1100; // ms on screen

const saved = game.load(); // { date, calls, own: { call, sky, settled }, streak, best }
let calls = saved.date === game.date && Array.isArray(saved.calls) ? saved.calls : [];
let tab = 'five';
let view = { ...paints(skies[0]), time: 0 }; // what the sky shows now
let passing = null; // three hours going by

const save = () => { saved.date = game.date; saved.calls = calls; game.save(saved); };
const button = (text, className, onclick) => el('button', { type: 'button', textContent: text, className, onclick });
const show = (...nodes) => $('panel').replaceChildren(...nodes);
const clock = (h) => { const x = ((Math.floor(h) % 24) + 24) % 24; return `${x % 12 || 12} ${x < 12 ? 'am' : 'pm'}`; };
const number = (n) => n.toLocaleString('en-IN');

/* ── The roof ───────────────────────────────────────────────────────────── */

function label(node, text, most, size) {
  node.textContent = text;
  node.style.fontSize = `${size}px`;
  const wide = node.getComputedTextLength();
  if (wide > most) node.style.fontSize = `${(size * most) / wide}px`;
}

const trend = (hpa) => (hpa <= -1 ? 'Falling' : hpa >= 1 ? 'Rising' : 'Steady');

function look(sky, when, cloth) {
  view = { ...paints(sky), time: 0 };
  fresh = true;
  label($('where'), sky.place, 352, 38);
  label($('when'), when, 352, 17);
  $('roof').classList.toggle('is-night', sky.sun < -4);
  $('cloth').setAttribute('href', `#g-${cloth}`);
  $('garment').setAttribute('class', 'garment');
  $('garment').style.setProperty('--gust', `${Math.min(13, 1.5 + sky.wind * 0.42).toFixed(1)}deg`);
  $('garment').style.setProperty('--pace', `${Math.max(1.1, 3.4 - sky.wind * 0.06).toFixed(2)}s`);
  $('sky').setAttribute('aria-label', `The sky over ${sky.place}: low cloud ${sky.low}%, middle cloud ${sky.mid}%, high cloud ${sky.high}%.`);
  $('facts').replaceChildren(...[
    ['Air', `${sky.heat}°C`], ['Humidity', `${sky.damp}%`], ['Wind', `${sky.wind} km/h`], ['Pressure', trend(sky.falling)],
  ].map(([name, value]) => el('div', {}, el('dt', { textContent: name }), el('dd', { textContent: value }))));
  if (!paint) $('facts').firstChild.before(el('div', {}, el('dt', { textContent: 'Cloud' }), el('dd', { textContent: `${Math.max(sky.low, sky.mid, sky.high)}%` })));
}

let last = 0;
let fresh = true; // a new sky, not painted yet

function frame(now) {
  requestAnimationFrame(frame);
  // A slow sky needs fewer pictures, and one that stands still hardly any.
  if (!passing && !fresh && view.rain < 0.02 && now - last < (still ? 1000 : 50)) return;
  fresh = false;
  const dt = now - last;
  last = now;
  let falling = 0;
  if (passing) {
    passing.gone = Math.min(3, Math.max(0, now - passing.began) / HOUR); // by the clock, however slowly this device draws
    const hour = Math.min(2, Math.floor(passing.gone));
    const mm = passing.rain[hour];
    falling = mm > 0 ? 0.3 + 0.7 * Math.min(1, mm / 6) : 0;
    view.time += Math.min(60, dt) * 0.02;
    view.low += ((falling ? Math.max(0.94, passing.low) : passing.low) - view.low) * Math.min(1, dt / 350);
    view.damp += ((falling ? 0.97 : passing.damp) - view.damp) * Math.min(1, dt / 350);
    $('when').textContent = passing.label(Math.min(3, passing.gone));
    const total = passing.rain.slice(0, hour).reduce((a, b) => a + b, 0) + mm * (passing.gone - hour);
    if (passing.out && total >= 0.9) $('garment').classList.add('is-wet');
    if (passing.gone >= 3) { const { done } = passing; passing = null; done(); }
  } else if (!still) view.time += Math.min(60, dt) * 0.001;
  view.rain += (falling - view.rain) * Math.min(1, dt / 240);
  paint?.(view);
  shower(now, view.rain);
}

function shower(now, amount) {
  const canvas = $('rain');
  const { width, height } = canvas.getBoundingClientRect();
  if (canvas.width !== Math.round(width)) { canvas.width = Math.round(width); canvas.height = Math.round(height); }
  drops.clearRect(0, 0, width, height);
  if (amount < 0.02) return;
  drops.strokeStyle = 'rgba(226, 238, 248, 0.72)';
  drops.lineWidth = 1.6;
  drops.beginPath();
  for (let i = 0; i < amount * 230; i++) {
    const speed = 0.75 + (i % 7) * 0.06;
    const y = (((i * 97.3) % height) + now * speed) % (height + 30);
    const x = ((i * 61.7) % (width + 60)) - (y * 0.16);
    drops.moveTo(x, y - 15);
    drops.lineTo(x - 2.6, y);
  }
  drops.stroke();
}

/** Three hours go by over the washing. */
const hoursPass = (rain, out, when) => new Promise((done) => {
  if (!out) $('garment').classList.add('is-in');
  passing = { began: performance.now(), gone: 0, rain, out, low: view.low, damp: view.damp, label: when, done };
});

/* ── Today's five ───────────────────────────────────────────────────────── */

const stamp = (sky, hours = 0) => {
  const [y, m, d] = sky.date.split('-').map(Number);
  return `${[sky.country, `${d} ${MONTHS[m - 1]} ${y}`].filter(Boolean).join(', ')}, ${clock(sky.hour + hours)}`;
};

function round() {
  const i = calls.length;
  if (i === ROUNDS) return finish(true);
  const sky = skies[i];
  look(sky, stamp(sky), WASHING[i][0]);
  show(
    el('h2', { textContent: `${WASHING[i][1]} Will it rain?` }),
    el('p', { textContent: i ? `Sky ${i + 1} of ${ROUNDS}. You have three hours.` : 'This is a real sky from the weather record. You have three hours. Do you bring it in?' }),
    el('div', { className: 'calls' }, button('Bring it in', 'call in', () => call('in')), button('Leave it out', 'call out', () => call('out'))),
  );
}

const outcome = (inside, { wet, fell }, place) => (wet
  ? [inside ? 'Saved.' : 'Soaked.', `${fell} mm fell on ${place} in three hours.`]
  : [inside ? 'Still damp.' : 'Bone dry.', inside ? `Not a drop fell on ${place}. It will smell by evening.` : `Not a drop fell on ${place}.`]);

async function call(which) {
  const i = calls.length;
  const sky = skies[i];
  calls = [...calls, which];
  save();
  show(el('h2', { textContent: which === 'in' ? 'You bring it in.' : 'You leave it out.' }), el('p', { textContent: 'Three hours go by.' }));
  await hoursPass(sky.rain, which === 'out', (h) => stamp(sky, h));
  const right = (which === 'in') === sky.wet;
  game.tell('sky', { round: i + 1, place: sky.place, country: sky.country, on: sky.date, call: which, wet: sky.wet, fell: sky.fell, right });
  if (tab !== 'five') return;
  const [title, text] = outcome(which === 'in', sky, sky.place);
  show(
    el('h2', { textContent: title }),
    el('p', { textContent: text }),
    button(calls.length === ROUNDS ? 'See the whole line' : 'Next sky', 'go', () => (calls.length === ROUNDS ? finish() : round())),
  );
  $('panel').querySelector('.go').focus({ preventScroll: true });
}

function shareText() {
  const { right, score } = replay(game.date, calls);
  return `Barsega? No. ${game.day}\n${right.map((ok) => (ok ? '👕' : '💧')).join('')} ${score} of ${ROUNDS}\n${skies.map((s) => s.place).join(', ')}\n${game.link}`;
}

const summary = () => {
  const { score, outOf, right } = replay(game.date, calls);
  return { ...game.about, mode: 'daily', score, outOf, label: `${score} of ${outOf}`, right, calls, share: shareText() };
};

const icon = (name) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '-62 -10 124 160');
  svg.innerHTML = `<use href="#g-${name}" x="-60" y="-10" width="120" height="160"/>`;
  return svg;
};

async function finish(again = false) {
  const { right, score } = replay(game.date, calls);
  const sky = skies[ROUNDS - 1];
  look(sky, stamp(sky, 3), WASHING[ROUNDS - 1][0]);
  const crowd = el('p', { className: 'crowd' });
  show(
    el('h2', { textContent: `${score} of ${ROUNDS}. ${VERDICTS[score]}` }),
    el('ul', { className: 'five' }, ...skies.map((s, i) => {
      const item = el('li', { className: right[i] ? '' : 'is-wrong' }, icon(WASHING[i][0]));
      item.append(el('b', { textContent: s.place }), el('span', { textContent: s.wet ? (right[i] ? 'saved' : 'soaked') : right[i] ? 'dry' : 'damp' }));
      return item;
    })),
    crowd,
    button('Share', 'go', (e) => share(e.target, shareText())),
    button('Now call your own sky', 'quiet', () => choose('own')),
    credit(),
  );
  if (!again) game.tell('end', summary());
  const poll = `barsega-${game.day}`;
  const counts = await (again ? results(poll) : vote(poll, score));
  if (!counts) return;
  const others = counts.reduce((a, b) => a + b, 0) - 1;
  const below = counts.slice(0, score).reduce((a, b) => a + b, 0);
  crowd.textContent = others < 1 ? 'You are the first on the roof today.' : `You beat ${number(below)} of the ${number(others)} others on the roof today.`;
}

const credit = () => {
  const p = el('p', { className: 'credit' }, 'Weather by ');
  p.append(el('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener', textContent: 'Open-Meteo.com' }), ' from ERA5 and ECMWF records.');
  return p;
};

/* ── Your own sky ───────────────────────────────────────────────────────── */

const local = (t, offset) => new Date((t + offset) * 1000).getUTCHours() + new Date((t + offset) * 1000).getUTCMinutes() / 60;
const span = (sky) => `between ${clock(local(sky.from, sky.offset))} and ${clock(local(sky.until, sky.offset))}`;

async function own() {
  const bet = saved.own;
  if (bet && !bet.settled) return waiting(bet);
  search();
}

function search(note) {
  if (!saved.own) {
    const sky = skies[0];
    look(sky, stamp(sky), 'shirt');
  }
  const input = el('input', { type: 'search', placeholder: 'Any place on Earth', autocomplete: 'off', enterKeyHint: 'search', maxLength: 60 });
  input.setAttribute('aria-label', 'Any place on Earth');
  const found = el('ul', { className: 'found' });
  let asked = 0;
  let wait;
  input.addEventListener('input', () => {
    clearTimeout(wait);
    const name = input.value.trim();
    if (name.length < 2) { found.replaceChildren(); return; }
    wait = setTimeout(async () => {
      const mine = ++asked;
      try {
        const list = await places(name);
        if (mine !== asked) return;
        found.replaceChildren(...(list.length ? list.map((p) => {
          const pick = button(p.place, '', () => arrive(p));
          if (p.where) pick.append(el('span', { textContent: `, ${p.where}` }));
          return el('li', {}, pick);
        }) : [el('li', { textContent: 'No such place. Try another spelling.' })]));
      } catch {
        if (mine === asked) found.replaceChildren(el('li', { textContent: 'Could not reach the weather. Try again in a moment.' }));
      }
    }, 280);
  });
  show(
    el('h2', { textContent: note || 'Whose sky will you call?' }),
    el('p', { textContent: 'Pick any place. You see its sky as it is now, make one call, and come back in three hours.' }),
    el('div', { className: 'find' }, input, found),
    ...(saved.streak ? [el('p', { className: 'crowd', textContent: `${saved.streak} right in a row. Best: ${saved.best}.` })] : []),
    credit(),
  );
}

async function arrive(place) {
  show(el('h2', { textContent: `Looking up over ${place.place}` }));
  try {
    const sky = await skyNow(place);
    look(sky, [sky.country, `now, ${clock(local(sky.at, sky.offset))}`].filter(Boolean).join(', '), 'shirt');
    const bet = (which) => {
      saved.own = { call: which, sky, settled: false };
      save();
      game.tell('call', { place: sky.place, country: sky.country, call: which, from: sky.from, until: sky.until });
      waiting(saved.own);
    };
    show(
      el('h2', { textContent: `Will it rain ${span(sky)}?` }),
      el('p', { textContent: `Your own washing is out in ${sky.place}. One call, no second thoughts.` }),
      el('div', { className: 'calls' }, button('Bring it in', 'call in', () => bet('in')), button('Leave it out', 'call out', () => bet('out'))),
      button('Another place', 'quiet', () => search()),
    );
  } catch {
    search('That sky is out of reach just now.');
  }
}

async function waiting(bet) {
  const { sky } = bet;
  look(sky, [sky.country, `${clock(local(sky.at, sky.offset))}`].filter(Boolean).join(', '), 'shirt');
  if (bet.call === 'in') $('garment').classList.add('is-in');
  show(
    el('h2', { textContent: bet.call === 'in' ? 'You brought it in.' : 'You left it out.' }),
    el('p', { textContent: `Come back after ${clock(local(sky.until, sky.offset))} in ${sky.place} to see if it rained ${span(sky)}.` }),
    credit(),
  );
  let result = null;
  try { result = await fallen(sky); } catch { /* the sky keeps its secret for now */ }
  if (!result || tab !== 'own') return;
  const right = (bet.call === 'in') === result.wet;
  bet.settled = true;
  saved.streak = right ? (saved.streak || 0) + 1 : 0;
  saved.best = Math.max(saved.best || 0, saved.streak);
  save();
  if (result.wet && bet.call === 'out') $('garment').classList.add('is-wet');
  const [title, text] = result.wet || result.fell === 0 ? outcome(bet.call === 'in', result, sky.place)
    : [bet.call === 'in' ? 'Still damp.' : 'Dry enough.', `Only ${result.fell} mm fell on ${sky.place}. It takes 1 mm to soak a shirt.`];
  game.tell('settled', { place: sky.place, country: sky.country, call: bet.call, ...result, right, streak: saved.streak });
  show(
    el('h2', { textContent: title }),
    el('p', { textContent: `${text} ${right ? `You were right, ${saved.streak} in a row.` : 'You were wrong. Your run starts again.'}` }),
    button('Call another sky', 'go', () => search()),
    credit(),
  );
}

/* ── Start ──────────────────────────────────────────────────────────────── */

function choose(next) {
  if (passing) return;
  tab = next;
  $('tabFive').setAttribute('aria-selected', String(next === 'five'));
  $('tabOwn').setAttribute('aria-selected', String(next === 'own'));
  if (next === 'five') round();
  else own();
}

$('tabFive').addEventListener('click', () => choose('five'));
$('tabOwn').addEventListener('click', () => choose('own'));
$('day').textContent = `No. ${game.day}`;
round();
requestAnimationFrame(frame);
document.fonts.ready.then(() => { if (!passing && calls.length < ROUNDS && tab === 'five') look(skies[calls.length], stamp(skies[calls.length]), WASHING[calls.length][0]); });
game.tell('ready', { playing: calls.length < ROUNDS, result: calls.length === ROUNDS ? summary() : null });
