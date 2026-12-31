/* Na Sakhi: the game on the page.
 *
 * Two friends are stitching a quilt. One of them talks about someone, a line at
 * a time, and he sounds like her lover. You guess who he is; she says "na
 * sakhi", and goes on. The man on the quilt is only ever her lover until you
 * name him. Then she unpicks him and sews in what he is.
 */

import { $, animate, el, open, query, share } from '/Projects/Playground/shared/kit.js?v=0087eae0';
import { results, vote } from '/Projects/Playground/shared/crowd.js?v=8c2da3c5';
import { LINES, hear, numberOn, play } from '/Projects/Playground/na-sakhi/engine.js?v=c331197b';
import { RIDDLES } from '/Projects/Playground/na-sakhi/riddles.js?v=7cb9cc06';
import { picture } from '/Projects/Playground/na-sakhi/pictures.js?v=cd4fae8a';

const NEVER = LINES; // the vote for a riddle nobody solved; the near guesses come after it
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const game = open('na-sakhi');
const saved = game.load(); // { [number]: { guesses, over } }
const cloth = $('cloth');
const panel = $('panel');
const pinned = RIDDLES[query.get('riddle') - 1] && Number(query.get('riddle'));
const today = pinned || numberOn(game.date);
let number = today;
let riddle;
let turn = 0; // goes up with every riddle, so that slow sewing for an old one stops

const button = (text, onclick, className = 'go') => el('button', { type: 'button', textContent: text, onclick, className });
const him = () => [riddle.a, riddle.name].filter(Boolean).join(' ');
const upper = (text) => text[0].toUpperCase() + text.slice(1);
const count = (n) => n.toLocaleString('en-IN');
const guesses = () => saved[number].guesses;
const save = () => game.save(saved);
const named = (node, label) => { node.setAttribute('aria-label', label); return node; };
const voice = (...words) => { $('voice').textContent = words.filter(Boolean).join(' '); };

/* ── The needle ─────────────────────────────────────────────────────────── */

/** Sew something onto the cloth row by row, or unpick it. */
function sew(node, ms, unpick = false) {
  const mine = turn;
  if (still || !node.getBBox().width) { node.style.display = unpick ? 'none' : ''; return Promise.resolve(); }
  node.style.display = '';
  const box = node.getBBox();
  const [x, y, width, height] = [box.x - 3, box.y - 3, box.width + 6, box.height + 6];
  const rows = Math.max(3, Math.round(height / 9));
  const high = height / rows;
  const size = Number(node.dataset.size || 1);
  const put = (rect, values) => { for (const [name, value] of Object.entries(values)) rect.setAttribute(name, value); };
  node.setAttribute('clip-path', 'url(#sewn)');
  cloth.classList.add('is-sewing');
  const began = performance.now();
  return new Promise((done) => {
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      node.removeAttribute('clip-path');
      if (mine === turn && unpick) node.style.display = 'none';
      cloth.classList.remove('is-sewing');
      done();
    };
    const step = (now) => {
      if (ended) return;
      const gone = Math.min(1, Math.max(0, now - began) / ms);
      const at = (unpick ? 1 - gone : gone) * rows;
      const row = Math.min(rows - 1, Math.floor(at));
      const part = (at - row) * width;
      const back = row % 2 === 1; // every other row is sewn the other way
      put($('done'), { x, y, width, height: row * high });
      put($('row'), { x: back ? x + width - part : x, y: y + row * high, width: part, height: high });
      const [tipX, tipY] = [195 + (back ? x + width - part : x + part) * size - 2, 112 + (y + (row + 0.5) * high) * size - 60];
      $('needle').style.transform = `translate(${(100 * tipX) / 46}%, ${(100 * tipY) / 62}%)`;
      if (gone < 1 && mine === turn) requestAnimationFrame(step); else end();
    };
    step(began);
    setTimeout(end, ms + 500); // a frame out of sight is not drawn, and the game goes on
  });
}

/** Her lover, as far as she has described him: the shirt, the rose, and then the hearts. */
function dress(line, how = 0) {
  $('him').style.display = '';
  $('thing').replaceChildren();
  let last = Promise.resolve();
  for (const part of [2, 3, 4]) {
    const node = $(`him-${part}`);
    const on = line >= part;
    if (on && how && part === line) last = sew(node, how);
    else node.style.display = on ? '' : 'none';
  }
  return last;
}

function cry(yes) {
  $('cried').textContent = yes ? 'हाँ सखि!' : 'ना सखि!';
  cloth.classList.remove('is-no', 'is-yes');
  animate(cloth, yes ? 'is-yes' : 'is-no');
}

/* ── The riddle ─────────────────────────────────────────────────────────── */

const NOS = [
  'I wish.', 'Are you even listening?', 'What would your mother say?', 'Wait till I tell him that.',
  'Where do you get these?', 'Not even on a good day.', 'You’ve been in the sun too long.',
];

function begin(next) {
  number = next;
  riddle = RIDDLES[number - 1];
  turn += 1;
  saved[number] ||= { guesses: [], over: false };
  $('number').textContent = `${number} of ${RIDDLES.length}`;
  cloth.classList.remove('is-no', 'is-yes', 'is-sewing');
  const state = play(number, guesses());
  if (state.over) return finish(state);
  dress(state.line);
  ask(state.line);
}

/** The lines she has said. The ones to come are only marked on the cloth, and the last one is hers and yours. */
function verse(line, answer) {
  const rows = riddle.lines.map((text, i) => (i < line
    ? el('li', { textContent: text, className: i === line - 1 && !answer ? 'is-new' : '' }) : el('li', { className: 'is-blank' })));
  const end = el('li', { className: line === LINES && !answer ? 'is-new' : '' });
  if (answer) end.append('Your lover? Na sakhi, ', el('b', { textContent: him() }), '.');
  else if (line === LINES) {
    const slots = named(el('span', { className: 'slots' }, ...[...riddle.name].map(() => el('i'))), `${riddle.name.length} letters`);
    slots.setAttribute('role', 'img');
    end.append(`Your lover? Na sakhi, ${riddle.a}${riddle.a && ' '}`, slots);
  } else end.className = 'is-blank';
  return el('ol', { className: 'verse' }, ...rows, end);
}

function ask(line, reply = [], focus = false) {
  const last = line === LINES;
  const rhyme = riddle.lines.at(-1).split(' ').at(-1).replace(/[^\p{L}]/gu, '');
  const answer = el('p', { className: 'reply' }, ...(reply.length || guesses().length ? reply : ['He sounds like her lover. He never is. So who is he? Say anything.']));
  const under = el('div', { className: 'under' }, button(last ? 'I give up' : 'Tell me more', () => guess(null), 'quiet'),
    el('span', { textContent: last ? `It rhymes with “${rhyme}”.` : `Line ${line} of ${LINES}` }));
  if ($('guess')) { // the same box as before, so that a phone keeps its keyboard open
    panel.querySelector('.verse').replaceWith(verse(line));
    panel.querySelector('.reply').replaceWith(answer);
    panel.querySelector('.under').replaceWith(under);
    $('guess').value = '';
  } else {
    const input = named(el('input', {
      type: 'text', id: 'guess', maxLength: 40, autocomplete: 'off', autocapitalize: 'none', spellcheck: false, enterKeyHint: 'send', placeholder: 'Who is he?',
    }), 'Who is he?');
    const form = el('form', { className: 'ask', onsubmit: (e) => { e.preventDefault(); guess(input.value); } }, input, el('button', { type: 'submit', className: 'go', textContent: 'Ask her' }));
    panel.replaceChildren(verse(line), answer, form, under);
  }
  if (focus) $('guess').focus({ preventScroll: true });
}

function guess(text) {
  const { kind, near } = text === null ? { kind: 'more' } : hear(number, text, guesses());
  const mine = text === null ? [] : [el('q', { textContent: tidy(text) }), ' '];
  const free = { nothing: null, again: 'You asked me that already.', two: 'One at a time, sakhi.', warm: 'Warm! Now only his name.' };
  if (kind in free) {
    const line = play(number, guesses()).line;
    if (free[kind]) { panel.querySelector('.reply').replaceChildren(...mine, free[kind]); voice(free[kind]); }
    if (kind === 'nothing') $('guess').focus();
    else if (kind === 'again') $('guess').select();
    return line;
  }
  if (!guesses().length) game.tell('start', { riddle: number });
  guesses().push(text === null ? null : tidy(text));
  const state = play(number, guesses());
  saved[number].over = state.over;
  save();
  game.tell('guess', { riddle: number, guess: guesses().at(-1), right: kind === 'right', line: state.line, over: state.over });
  if (state.over) return finish(state, true);

  const no = el('b', { textContent: 'Na sakhi! ' });
  if (kind === 'lover') {
    cry(false);
    panel.querySelector('.reply').replaceChildren(...mine, no, 'Everybody asks that. It doesn’t count.');
    voice('Na sakhi! Everybody asks that. It doesn’t count.');
    $('guess').value = '';
    return state.line;
  }
  if (kind === 'more') cloth.classList.remove('is-no');
  else cry(false);
  const words = kind === 'more' ? 'All right, listen.' : kind === 'near' ? riddle.near[near][2] : NOS[(number + guesses().length) % NOS.length];
  ask(state.line, kind === 'more' ? [words] : [...mine, no, words], kind !== 'more');
  if (kind === 'more') panel.querySelector('.under button').focus({ preventScroll: true });
  voice(kind !== 'more' && 'Na sakhi!', words, riddle.lines[state.line - 1] || panel.querySelector('.under span').textContent);
  dress(state.line, 900);
  return state.line;
}

const tidy = (text) => text.trim().replace(/\s+/g, ' ').slice(0, 40);

/* ── The end ────────────────────────────────────────────────────────────── */

const wrong = () => guesses().filter((one) => one !== null && hear(number, one).kind !== 'right');

function shareText(state) {
  const link = query.get('share') ? game.link : `${game.link}?riddle=${number}`;
  return [
    `🧵 “${riddle.lines[0].replace(/[,.]$/, '')}…”`,
    ...wrong().slice(0, 4).map((one) => `I said: ${one}. Na sakhi!`),
    state.found ? `Got him on line ${state.line} of ${LINES}.` : 'He got away.',
    'Who is he?', link,
  ].join('\n');
}

const summary = (state) => ({
  ...game.about, mode: number === today && !pinned ? 'daily' : 'extra',
  score: state.score, outOf: LINES, label: state.found ? `Line ${state.line}` : 'Got away',
  riddle: number, lines: riddle.lines, answer: him(), guesses: guesses(), found: state.found, line: state.found ? state.line : null, share: shareText(state),
});

/** One vote for the line, and one for each near guess on the way. */
function tally(state) {
  const poll = `sakhi-${number}`;
  const near = new Set(guesses().map((one) => (one === null ? -1 : hear(number, one).near ?? -1)).filter((i) => i >= 0));
  return Promise.all([...near].map((i) => vote(poll, NEVER + 1 + i))).then(() => vote(poll, state.found ? state.line - 1 : NEVER));
}

const VERDICTS = ['From one line. Have you two met?', 'In two lines. You know her too well.', 'In three lines.', 'The rhyme gave him away.'];
const CREDIT = {
  khusrau: 'Credited to Amir Khusrau (1253-1325), and passed on by mouth for centuries. Turned freely into English.',
  bharatendu: 'By Bharatendu Harishchandra, from his New Age Mukris of 1884. Turned freely into English.',
  new: 'A new one, in a form credited to Amir Khusrau, who died in 1325.',
};

async function finish(state, fresh = false) {
  const counts = fresh ? tally(state) : results(`sakhi-${number}`);
  if (fresh) {
    document.activeElement?.blur();
    game.tell('end', summary(state));
    cry(state.found);
    cloth.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
    // The words wait for the needle: she shows you before she tells you.
    panel.replaceChildren(verse(LINES - 1, false), el('p', { className: 'reply' }, el('b', { textContent: state.found ? 'Haan sakhi!' : 'Na sakhi.' }), state.found ? '' : ' He got away.'));
    voice(state.found ? `Haan sakhi! ${upper(him())}.` : `Na sakhi. He got away. It was ${him()}.`);
    if (state.found) panel.querySelector('.is-blank')?.replaceWith(verse(LINES, true).lastChild);
    const mine = turn;
    await sew($('him'), 650, true);
    if (mine !== turn) return;
    $('thing').innerHTML = picture(riddle.art);
    await sew($('thing'), 1700);
    if (mine !== turn) return;
  } else {
    $('him').style.display = 'none';
    $('thing').style.display = '';
    $('thing').innerHTML = picture(riddle.art);
  }
  reveal(state, counts);
}

async function reveal(state, counting) {
  const mine = state.found ? state.line - 1 : NEVER;
  const rows = ['On her first line', 'On the second', 'On the third', 'On the last', 'Never'].map((text, i) => el('li', { className: i === mine ? 'is-yours' : '' },
    el('span', { textContent: text }), el('span', { className: 'bar' }), el('span', { className: 'share' })));
  const crowd = el('p', { className: 'crowd' });
  const said = el('p', { className: 'crowd' });
  const another = [...RIDDLES.keys()].map((i) => ((number + i) % RIDDLES.length) + 1).find((n) => !saved[n]?.over);
  panel.replaceChildren(
    el('h2', { textContent: state.found ? `Haan sakhi! ${upper(him())}.` : 'He got away.' }),
    el('p', { className: 'verdict', textContent: state.found ? VERDICTS[state.line - 1] : `It was ${him()} all along.` }),
    verse(LINES, true),
    named(el('ul', { className: 'lines' }, ...rows), 'When everyone got him'),
    crowd, said,
    el('div', { className: 'old' },
      ...(riddle.old ? [el('p', { lang: 'hi', className: 'verse-old' }, ...riddle.old.flatMap((line, i) => (i ? [el('br'), line] : [line])))] : []),
      el('p', { textContent: [riddle.note, CREDIT[riddle.by || 'new']].filter(Boolean).join(' ') })),
    el('div', { className: 'actions' }, button('Ask a friend', (e) => share(e.target, shareText(state))),
      ...(another ? [button('Tell me about another', () => { begin(another); cloth.scrollIntoView({ block: 'nearest' }); }, 'quiet')] : [])),
    el('p', { className: 'next', textContent: number === today && !pinned ? 'She’ll have someone new to talk about tomorrow.' : `You have asked about ${Object.values(saved).filter((one) => one.over).length} of her ${RIDDLES.length}.` }),
  );

  const counts = await counting;
  if (!counts) return;
  const lines = counts.slice(0, NEVER + 1);
  const total = lines.reduce((a, b) => a + b, 0);
  const most = Math.max(1, ...lines);
  rows.forEach((row, i) => {
    row.querySelector('.bar').style.setProperty('--share', lines[i] / most);
    animate(row.querySelector('.bar'), 'is-in');
    row.querySelector('.share').textContent = total >= 10 ? `${Math.round((100 * lines[i]) / total)}%` : lines[i] || '';
  });
  crowd.textContent = total < 2 ? 'You are the first to ask about this one.' : `${count(total)} people have asked about him.`;
  const others = riddle.near.map(([called], i) => [called, counts[NEVER + 1 + i]]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (total >= 2 && others.length) said.textContent = `They also said ${others.map(([called, n]) => `${called} (${count(n)})`).join(', ')}.`;
}

/* ── Start ──────────────────────────────────────────────────────────────── */

begin(today);
const first = play(number, guesses());
game.tell('ready', { riddle: number, playing: !first.over, result: first.over ? summary(first) : null });
