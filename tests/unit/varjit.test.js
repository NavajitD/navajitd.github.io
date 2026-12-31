// Varjit: the rules (engine.js), the word lists (topics.js) and what visitors read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FIRST_DAY, LAMPS, ROUNDS, dayNumber, findWaysOut, makePack, play, replay, result, spelled, start, toKey, topicFor, waysOut,
} from '../../Projects/Varjit/engine.js';
import { TOPICS, TOPIC_IDS } from '../../Projects/Varjit/topics.js';

const ROOT = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const pack = (words, name = 'Word') => makePack({ name, words });
const packs = TOPICS.map(makePack);

// A small generator, so a failure can be repeated.
const dice = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };

const type = (game, word) => [...word].map((letter) => play(game, letter)).at(-1);

/** Spell something real in every round, choosing among the words that can be finished. */
function winningMoves(p, seed, pick = 0) {
  const game = start(p, { seed });
  while (game.status === 'playing') {
    const ways = findWaysOut(game, 12);
    const before = game.words.length;
    for (const letter of toKey(ways[pick % ways.length].spelled)) {
      play(game, letter);
      if (game.words.length > before) break;
    }
    if (game.words.length === before) play(game, '.');
  }
  return result(game);
}

test('she forbids the next letter of the word she expects', () => {
  const game = start(pack(['mango', 'apple', 'melon']), { seed: 1 });
  const expected = game.ban.entry.name;
  assert.equal(game.ban.letter, expected[0].toUpperCase());
});

test('a forbidden letter is refused and costs nothing', () => {
  const game = start(pack(['mango', 'apple', 'plum']), { seed: 1 });
  const { letter } = game.ban;
  assert.equal(play(game, letter).type, 'forbidden');
  assert.equal(game.lamps, LAMPS);
  assert.equal(game.moves, '');
  assert.equal(game.prefix, '');
});

test('she cannot object when only one word is left', () => {
  const game = start(pack(['mango', 'apple', 'plum']), { seed: 1 });
  play(game, 'MAP'.replace(game.ban.letter, '')[0]);
  assert.equal(game.ban, null);
  assert.equal(waysOut(game), 1);
});

test('she always leaves a way out: from any position some letter works', () => {
  for (const p of packs) {
    const roll = dice(p.entries.length);
    for (let seed = 0; seed < 25; seed++) {
      const game = start(p, { seed });
      for (let turn = 0; turn < 60 && game.status === 'playing'; turn++) {
        const banned = game.ban?.letter;
        const alive = [...LETTERS].filter((l) => l !== banned
          && game.order.some((e) => !game.used.has(e.i) && e.forms.some((f) => f.key.startsWith(game.prefix + l))));
        assert.ok(alive.length || spelled(game), `${p.id}/${seed}: stuck at "${game.prefix}", ${banned} forbidden`);
        assert.ok(waysOut(game) > 0);
        if (alive.length) play(game, alive[Math.floor(roll() * alive.length)]);
        else play(game, '.');
        assert.equal(game.lamps, LAMPS, 'a letter that leads somewhere never costs a lamp');
      }
    }
  }
});

test('the words she says you could have used can really be finished', () => {
  for (const p of packs) {
    const game = start(p, { seed: 'ways' });
    const from = [...LETTERS].find((l) => play(game, l).type === 'letter');
    assert.ok(from);
    for (const way of findWaysOut(game)) {
      const again = start(p, { seed: 'ways' });
      let r;
      for (const letter of toKey(way.spelled)) r = play(again, letter);
      if (r.type !== 'word') r = play(again, '.');
      assert.equal(r.type, 'word', `${p.id}: ${way.spelled}`);
      assert.equal(r.word.spelled, way.spelled);
    }
  }
});

test('a letter that leads nowhere costs a lamp and is not kept', () => {
  const game = start(pack(['mango', 'apple', 'plum']), { seed: 1 });
  const r = play(game, 'X');
  assert.deepEqual([r.type, r.tried, r.lamps], ['dead', 'X', LAMPS - 1]);
  assert.equal(game.prefix, '');
});

test('giving up costs a lamp and clears the word; three end the game', () => {
  const game = start(packs[0], { seed: 'x' });
  for (let i = 1; i <= LAMPS; i++) {
    const r = play(game, '?');
    assert.equal(r.type, 'gave-up');
    assert.ok(r.ways.length > 0);
    assert.equal(r.lamps, LAMPS - i);
  }
  assert.equal(game.status, 'lost');
  assert.equal(play(game, 'A').type, 'over');
});

test('forbidden letters count only in words you finish', () => {
  const words = ['mango', 'melon', 'mosambi', 'apple', 'apricot', 'plum'];
  const game = start(pack(words), { seed: 3 });
  const letter = game.ban.letter === 'M' ? 'A' : 'M';
  assert.equal(play(game, letter).type, 'letter');
  assert.equal(game.beaten, 1);
  play(game, '?');
  assert.equal(game.score, 0);
  const done = winningMoves(pack(words), 3);
  assert.equal(done.score, done.words.reduce((n, w) => n + w.bans, 0));
});

test('another name for the same thing is a way past her, once', () => {
  const p = pack(['okra, bhindi', 'brinjal', 'beans', 'carrot']);
  const seed = [...Array(50).keys()].find((n) => start(p, { seed: n }).ban.entry.name === 'okra');
  const game = start(p, { seed });
  assert.equal(game.ban.letter, 'O');
  const r = type(game, 'BHINDI');
  assert.equal(r.type, 'word');
  assert.deepEqual([r.word.name, r.word.spelled], ['okra', 'bhindi']);
  const names = findWaysOut(game, 9).map((w) => w.name);
  assert.ok(!names.includes('okra'), 'the other name goes with it');
});

test('animals, fruit and vegetables can be named in Bengali, as the question says', () => {
  const names = { animal: 'biral kukur hati kumir horin shiyal machh pakhi', produce: 'begun kumro lau potol peyaj roshun kola peyara' };
  for (const [id, words] of Object.entries(names)) {
    const topic = TOPICS.find((t) => t.id === id);
    assert.match(topic.ask, /English, Hindi or Bengali/);
    const known = new Set(makePack(topic).entries.flatMap((e) => e.forms.map((f) => f.key)));
    assert.deepEqual(words.split(' ').filter((word) => !known.has(toKey(word))), []);
  }
});

test('her hints use the best-known name while there is one', () => {
  const p = pack(['dog, kukur', 'crow, kak', 'kite, chil', 'koala']);
  const game = start(p, { seed: 1 });
  Object.assign(game, { prefix: 'K', ban: null });
  assert.deepEqual(findWaysOut(game, 2).map((w) => w.spelled).sort(), ['kite', 'koala']);
  assert.equal(findWaysOut(game, 9).length, 4, 'then the other names');
});

test('a word that could go on is finished with "."', () => {
  const game = start(pack(['ajmer', 'agra', 'agartala', 'pune', 'patna']), { seed: 1 });
  const at = (prefix) => { game.prefix = prefix; game.ban = null; };
  at('AGR');
  assert.equal(play(game, 'A').type, 'word', 'nothing longer starts with AGRA, so it ends by itself');
  const other = start(pack(['durg', 'durgapur', 'pune', 'patna']), { seed: 1 });
  other.prefix = 'DUR'; other.ban = null;
  const r = play(other, 'G');
  assert.equal(r.type, 'letter');
  assert.equal(r.canFinish, true);
  assert.equal(play(other, '.').word.name, 'durg');
});

test('four words win; a short list wins when it runs out', () => {
  assert.equal(winningMoves(packs[0], 'w').words.length, ROUNDS);
  const small = winningMoves(pack(['mango', 'apple']), 's');
  assert.equal(small.won, true);
  assert.equal(small.words.length, 2);
});

test('the same date and moves always give the same game, so a server can check a score', () => {
  for (const p of packs) {
    const played = winningMoves(p, '2027-01-26', 5);
    const checked = replay(p, { seed: '2027-01-26', moves: played.moves });
    assert.deepEqual([checked.valid, checked.over, checked.won, checked.score], [true, true, true, played.score]);
  }
  const { moves } = winningMoves(packs[0], '2027-01-26');
  assert.equal(replay(packs[0], { seed: '2027-01-26', moves: moves.slice(0, -3) }).over, false, 'unfinished');
  assert.equal(replay(packs[0], { seed: '2027-01-26', moves: `${moves}A` }).valid, false, 'moves after the end');
  assert.equal(replay(packs[0], { seed: '2027-01-26', moves: '<script>' }).valid, false, 'nonsense');
});

test('each day has one topic, in turn', () => {
  assert.equal(dayNumber(FIRST_DAY), 1);
  assert.equal(dayNumber('2027-01-01'), 2);
  const week = Array.from({ length: 7 }, (_, i) => topicFor(new Date(Date.parse(FIRST_DAY) + i * 864e5).toISOString().slice(0, 10), TOPIC_IDS));
  assert.deepEqual(week, TOPIC_IDS);
  assert.ok(TOPIC_IDS.includes(topicFor('2020-02-29', TOPIC_IDS)), 'dates before the first day work too');
  const openings = [0, 1, 2, 3, 4, 5].map((n) => start(packs[0], { seed: `2027-02-0${n + 1}` }).ban.entry.name);
  assert.ok(new Set(openings).size > 1, 'a topic does not open the same way every time');
});

test('no spelling is listed twice in a topic', () => {
  for (const topic of TOPICS) {
    const seen = new Map();
    for (const line of topic.words.trim().split('\n')) {
      assert.ok(line.trim(), `${topic.id}: empty line`);
      for (const form of line.split('|')[0].split(',').map((s) => s.trim())) {
        const key = toKey(form);
        assert.ok(key.length > 1, `${topic.id}: "${line}"`);
        assert.ok(!seen.has(key), `${topic.id}: "${form}" is on two lines: "${seen.get(key)}" and "${line}"`);
        seen.set(key, line);
      }
    }
    assert.ok(seen.size > 200, `${topic.id} has only ${seen.size} spellings`);
  }
});

test('the board shows every topic in Telugu, Bengali and Hindi, and its fonts hold every letter', () => {
  // The fonts are cut down to this text (Google Fonts, &text=). A new topic with
  // a new letter needs a new cut and a longer string here.
  const cut = {
    hi: 'वर्जित मिठाई शहर जानवर व्यंजन देश फल, सब्ज़ी वाद्य',
    bn: 'বর্জিত মিষ্টি শহর প্রাণী খাবার দেশ ফল, সবজি বাদ্যযন্ত্র',
    te: 'వర్జితం మిఠాయి నగరం జంతువు వంటకం దేశం పండు, కూరగాయ వాద్యం',
  };
  for (const topic of TOPICS) {
    for (const script of ['hi', 'bn', 'te']) {
      assert.ok(topic[script], `${topic.id} has no ${script} name`);
      for (const c of topic[script].normalize('NFC')) assert.ok(cut[script].normalize('NFC').includes(c), `${topic.id}: ${c}`);
    }
  }
});

test('visitors read plain hyphens and typographic apostrophes', () => {
  const visible = {
    'play.html': read('Projects/Varjit/play.html').replace(/<style>[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, ''),
    'index.html': read('Projects/Varjit/index.html').replace(/<style>[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, ''),
    'game.js': (read('Projects/Varjit/game.js').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').match(/'[^'\n]*'|`[^`]*`/g) || []).join('\n'),
    'topics.js': read('Projects/Varjit/topics.js').replace(/\/\*[\s\S]*?\*\//g, ''),
  };
  for (const [file, text] of Object.entries(visible)) assert.doesNotMatch(text, /[\u2013\u2014]/, file);
  assert.doesNotMatch(visible['index.html'].replace(/<(code|textarea)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ''), /\w'\w/);
});
