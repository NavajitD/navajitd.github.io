/* Kumir Danga: the game on the page.
 *
 * Hold to stand in the river, let go to jump out. The rules live in engine.js
 * and the picture in pond.js. The moment you let go is all a move is, so the
 * times go to the host page and its server can play them again.
 */

import { $, el, open, share } from '/Projects/Playground/shared/kit.js?v=0087eae0';
import { vote, results } from '/Projects/Playground/shared/crowd.js?v=8c2da3c5';
import { DIPS, FRIENDS, GRACE, ME, judge, mudAt, replay, river, where } from '/Projects/Playground/kumir-danga/engine.js?v=4a086e0e';
import { FULL, W, paint } from '/Projects/Playground/kumir-danga/pond.js?v=dc12adbc';

const SLIP = 350; // ms: a tap this short was not meant as a dip

const game = open('kumir-danga');
const canvas = $('pond');
const pad = $('pad');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

let round;        // { seed, mode, dips, outs, full }
let phase = 'ready'; // ready, in, out, bitten, over
let started = 0;  // when this dip began
let shown = 0;    // where the picture is in the dip, ms
let bittenAt = 0;
let last = 0;
const wet = [0, 0, 0, 0, 0];

const dip = () => round.dips[round.outs.length - (phase === 'bitten' ? 1 : 0)];
const fixed = (ms) => (ms / 1000).toFixed(1);
const percent = (mud) => Math.round((100 * mud) / round.full);

/* ── A dip ──────────────────────────────────────────────────────────────── */

function stepIn(event) {
  if (phase !== 'ready' || (event.button || 0) !== 0) return;
  event.preventDefault();
  try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* a key, or a finger already gone */ }
  phase = 'in';
  started = performance.now();
  shown = 0;
  pad.classList.add('is-held');
  pad.textContent = 'Let go to jump out';
}

function stepOut(event) {
  if (phase !== 'in') return;
  // When the finger left, by the browser's own clock, if that clock agrees with the
  // page's (in some it doesn't); otherwise now, which is a little later.
  const now = performance.now();
  const told = event?.timeStamp;
  const out = Math.round((told > now - 500 && told <= now ? Math.max(told, started) : now) - started);
  pad.classList.remove('is-held');
  if (out < SLIP) {
    phase = 'ready';
    pad.textContent = 'Hold to step in';
    say('Keep your finger down.', 'You stand in the river for as long as you hold.');
    return;
  }
  if (out > dip().bite + GRACE) return; // too late: the picture is about to show it
  phase = 'out';
  round.leaving = out; // counted once he has shown what he was up to
  pad.textContent = 'You are out';
  pad.disabled = true;
  say('You are out.', 'Watch what he does.');
}

function bite(out) {
  const one = dip();
  round.outs.push(out);
  phase = 'bitten';
  bittenAt = performance.now();
  const verdict = judge(one, out);
  const victim = FRIENDS[one.target];
  if (verdict.caught) navigator.vibrate?.(220);
  if (one.target !== ME) round.crocs.add(one.target);
  pad.classList.remove('is-held');
  pad.disabled = true;
  save();

  const mud = percent(verdict.mud);
  const gap = fixed(one.bite - (out ?? 0));
  const line = verdict.caught ? ['He got you.', 'The mud from this dip is gone.']
    : verdict.stayed ? [`He got ${victim}. You never moved.`, `+${mud}%, all the mud there was. ${victim} is the crocodile now.`]
      : one.target === ME ? [one.bite - out < 450 ? 'By a toe!' : `+${mud}%`, `He came for you ${gap} seconds after you left.`]
        : [`+${mud}%`, `He wanted ${victim}. You could have stayed ${gap} seconds more.`];
  setTimeout(() => {
    say(...line);
    const { score } = replayed();
    game.tell('dip', { dip: round.outs.length, caught: verdict.caught, mud, score, mode: round.mode });
    if (round.outs.length === DIPS) return finish();
    phase = 'ready';
    pad.disabled = false;
    pad.textContent = round.outs.length === DIPS - 1 ? 'Hold for the last dip' : 'Hold for the next dip';
  }, still ? 300 : 1500);
}

/* ── The day ────────────────────────────────────────────────────────────── */

const replayed = () => replay(round.seed, round.outs);

function save() {
  if (round.mode === 'daily') game.save({ date: round.seed, outs: round.outs });
}

function begin(seed, mode, outs = []) {
  const dips = river(seed);
  round = { seed, mode, dips, outs, crocs: new Set(), full: dips.reduce((sum, one) => sum + mudAt(one, one.bite), 0) };
  outs.forEach((_, i) => { if (dips[i].target !== ME) round.crocs.add(dips[i].target); });
  phase = 'ready';
  shown = 0;
  $('after').replaceChildren();
  pad.hidden = false;
  pad.disabled = false;
  if (outs.length === DIPS) finish(true);
  else if (outs.length) {
    pad.textContent = 'Hold for the next dip';
    say('Where were we?', `You have ${score()}% so far, and ${DIPS - outs.length} dip${DIPS - outs.length === 1 ? '' : 's'} left.`);
  } else {
    pad.textContent = 'Hold to step in';
    say(mode === 'daily' ? 'Muddy his river.' : 'Another river.', 'If you can see the crocodile, he can’t bite. When he goes under, the mud comes three times as fast. So does he.');
  }
}

const score = () => replayed().score;

const VERDICTS = [
  [0, 'The river is clean, and he is very pleased.'],
  [1, 'He can still see his own toes.'],
  [35, 'Nicely stirred.'],
  [60, 'He is drinking it. He is not happy.'],
  [85, 'That is not a river any more.'],
];

function shareText() {
  const { dips, score: total } = replayed();
  const rows = dips.map((d) => (d.caught ? '🐊' : '🟫'.repeat(Math.max(1, Math.round((5 * d.mud) / d.full))).padEnd(10, '🟦'))).join('\n');
  return `Kumir Danga No. ${game.day}\n${rows}\nI muddied ${total}% of his river\n${game.link}`;
}

const summary = () => {
  const { dips, score: total, outOf } = replayed();
  return { ...game.about, mode: round.mode, score: total, outOf, label: `${total}% mud`, outs: round.outs, caught: dips.filter((d) => d.caught).length, share: shareText() };
};

async function finish(again = false) {
  phase = 'over';
  pad.hidden = true;
  const total = score();
  say(`You muddied ${total}% of his river.`, VERDICTS.findLast(([from]) => total >= from)[1]);
  const crowd = el('p', { className: 'crowd' });
  const button = (text, className, onclick) => el('button', { type: 'button', textContent: text, className, onclick });
  $('after').replaceChildren(
    crowd,
    ...(round.mode === 'daily' ? [button('Share', 'go', (e) => share(e.target, shareText()))] : []),
    button('Try another river', round.mode === 'daily' ? 'quiet' : 'go', () => begin(`practice-${Math.random().toString(36).slice(2)}`, 'practice')),
  );
  if (round.mode !== 'daily') return;
  if (!again) game.tell('end', summary());
  const poll = `kumir-${game.day}`;
  const mine = Math.min(9, Math.floor(total / 10));
  const counts = await (again ? results(poll) : vote(poll, mine));
  if (!counts) return;
  const others = counts.reduce((a, b) => a + b, 0) - 1;
  const below = counts.slice(0, mine).reduce((a, b) => a + b, 0);
  crowd.textContent = others < 1 ? 'You are the first in today’s river.'
    : `You beat ${below.toLocaleString('en-IN')} of the ${others.toLocaleString('en-IN')} others in today’s river.`;
}

/* ── The picture, 60 times a second ─────────────────────────────────────── */

function say(title, text) {
  $('title').textContent = title;
  $('text').textContent = text;
}

/** How much of the pond to leave out so that it fits on the screen with the pad under it. */
function shallow(width) {
  const seen = document.body.classList.contains('is-embedded') ? Math.min(screen.height, screen.availHeight || screen.height) - 120 : innerHeight;
  const room = seen - $('room').querySelector('.title').offsetHeight - 205; // the words and the pad
  return Math.round(Math.min(150, Math.max(0, FULL - (room * W) / width)));
}

function fit() {
  const across = canvas.getBoundingClientRect().width;
  const scale = (across / W) * Math.min(2, devicePixelRatio || 1);
  const cut = shallow(across);
  const [width, height] = [Math.round(W * scale), Math.round((FULL - cut) * scale)];
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    canvas.style.aspectRatio = `${W} / ${FULL - cut}`;
  }
  return { scale, cut };
}

function frame(now) {
  requestAnimationFrame(frame);
  const idle = phase === 'ready' || phase === 'over';
  if (idle && now - last < 40) return; // calm water needs fewer pictures
  const dt = now - last; // all of it, so that he comes just as soon on a phone that draws slowly
  last = now;
  const one = phase === 'over' ? null : dip();
  if (phase === 'in') {
    shown = performance.now() - started;
    if (shown > one.bite + GRACE) bite(null);
  } else if (phase === 'out') {
    // Out already: run ahead to what he was up to, and slow down for the end.
    shown += dt * (one.bite - shown > 1300 ? 4 : 1);
    if (shown >= one.bite) bite(round.leaving);
  }

  const playing = phase === 'in' || phase === 'out' || phase === 'bitten';
  const bitten = phase === 'bitten' && (one.target !== ME || judge(one, round.outs.at(-1)).caught);
  wet.forEach((_, lane) => {
    const inside = lane === ME ? phase === 'in' : playing && phase !== 'bitten' && shown < one.friends[lane];
    wet[lane] += ((inside ? 1 : 0) - wet[lane]) * Math.min(1, dt / (inside ? 70 : 45));
  });
  const done = replayed();
  const banked = done.dips.reduce((sum, d) => sum + d.mud, 0) / round.full;
  const standing = phase === 'in' ? mudAt(one, shown) : phase === 'out' ? mudAt(one, round.leaving) : 0;
  const fresh = banked + standing / round.full;
  $('mud').textContent = `${Math.round(100 * fresh)}%`;
  $('mud').classList.toggle('is-fast', phase === 'in' && where(one, shown).kind === 'under');

  const { scale, cut } = fit();
  paint(canvas.getContext('2d'), scale, {
    cut, time: still ? 0 : now, dip: playing ? one : null, t: shown, where, banked, fresh,
    wet, crocs: phase === 'bitten' ? new Set([...round.crocs].filter((lane) => lane !== one.target)) : round.crocs,
    names: FRIENDS.map((name) => name || 'You'), bite: phase === 'bitten' ? now - bittenAt : -1, bitten, still, end: phase === 'over',
  });
}

for (const target of [pad, canvas]) {
  target.addEventListener('pointerdown', stepIn);
  target.addEventListener('pointerup', stepOut);
  target.addEventListener('pointercancel', stepOut);
  target.addEventListener('contextmenu', (e) => e.preventDefault());
}
pad.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) stepIn(e); });
pad.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') stepOut(e); });
document.addEventListener('visibilitychange', () => { if (document.hidden) stepOut(); });
addEventListener('blur', () => stepOut());

const saved = game.load();
$('day').textContent = `No. ${game.day}`;
fit(); // before anything is on the screen, so that the pad never moves under a finger
begin(game.date, 'daily', saved.date === game.date && Array.isArray(saved.outs) ? saved.outs : []);
requestAnimationFrame(frame);
game.tell('ready', { mode: 'daily', playing: phase !== 'over', result: phase === 'over' ? summary() : null });
