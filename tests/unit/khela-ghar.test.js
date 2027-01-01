// Khela Ghar: the rules of Kumir Danga, Barsega and Na Sakhi, Betaal's tales, and what visitors read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIRST_DAY, dayNumber, generator, isDate } from '../../Projects/KhelaGhar/shared/day.js';
import * as kumir from '../../Projects/KhelaGhar/kumir-danga/engine.js';
import * as barsega from '../../Projects/KhelaGhar/barsega/engine.js';
import { SKIES } from '../../Projects/KhelaGhar/barsega/skies.js';
import { sunHeight } from '../../Projects/KhelaGhar/barsega/sun.js';
import { TALES } from '../../Projects/KhelaGhar/betaal/tales.js';
import * as sakhi from '../../Projects/KhelaGhar/na-sakhi/engine.js';
import { RIDDLES } from '../../Projects/KhelaGhar/na-sakhi/riddles.js';
import { names, picture } from '../../Projects/KhelaGhar/na-sakhi/pictures.js';

const ROOT = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const days = Array.from({ length: 400 }, (_, i) => new Date(Date.parse(FIRST_DAY) + i * 86400000).toISOString().slice(0, 10));

test('days are counted from the first one, and earlier dates play the first', () => {
  assert.equal(dayNumber(FIRST_DAY), 1);
  assert.equal(dayNumber(days[9]), 10);
  assert.equal(dayNumber('2026-12-25'), 1);
  assert.ok(isDate('2027-02-28') && !isDate('2027-13-01') && !isDate('soon') && !isDate(null));
  const [a, b] = [generator('x'), generator('x')];
  for (let i = 0; i < 50; i++) { const n = a(); assert.equal(n, b()); assert.ok(n >= 0 && n < 1); }
});

/* ── Kumir Danga ────────────────────────────────────────────────────────── */

test('Kumir Danga: everybody gets the same river, and he plays fair in all of them', () => {
  for (const day of days) {
    const dips = kumir.river(day);
    assert.deepEqual(dips, kumir.river(day));
    assert.equal(dips.length, kumir.DIPS);
    assert.equal(dips.filter((one) => one.target === kumir.ME).length, kumir.DIPS - 1, `${day}: he is after you in all but one`);
    for (const one of dips) {
      assert.equal(one.moves[0].kind, 'seen', 'you see him first');
      assert.equal(one.moves.at(-1).kind, 'under', 'he never bites while you can see him');
      assert.ok(one.moves.at(-1).end - one.moves.at(-1).start >= 1000, 'there is time to see it coming');
      assert.ok(one.bite > 2500 && one.bite < 22000, `${day}: ${one.bite} ms`);
      one.moves.forEach((move, i) => { if (i) assert.equal(move.start, one.moves[i - 1].end); });
      assert.equal(one.friends[kumir.ME], null);
      one.friends.forEach((out, lane) => {
        if (lane === kumir.ME) return;
        if (lane === one.target) assert.equal(out, one.bite, 'whoever he bites is still in');
        else assert.ok(out > 0 && out !== one.bite);
      });
      const end = kumir.where(one, one.bite);
      assert.ok(Math.abs(end.x - one.target) < 0.01 && end.y < 0.01, 'the bubbles end at the feet he bites');
    }
  }
});

test('Kumir Danga: mud counts if you get out in time, and is gone if you don’t', () => {
  const day = days[0];
  const dips = kumir.river(day);
  for (const one of dips) {
    const mine = one.target === kumir.ME;
    const full = kumir.mudAt(one, one.bite);
    assert.deepEqual(kumir.judge(one, one.bite - 1000).caught, false);
    assert.ok(kumir.judge(one, one.bite - 1000).mud < full);
    assert.equal(kumir.judge(one, one.bite + kumir.GRACE).caught, false, 'a photo finish goes to the player');
    assert.equal(kumir.judge(one, one.bite + kumir.GRACE + 1).caught, mine);
    assert.equal(kumir.judge(one, null).caught, mine);
    assert.equal(kumir.judge(one, null).mud, mine ? 0 : full);
  }
  // Water muddies three times as fast while he is under.
  const [seen, under] = dips[0].moves;
  assert.ok(Math.abs(kumir.mudAt(dips[0], seen.end) - seen.end / 1000) < 1e-9);
  assert.ok(Math.abs(kumir.mudAt(dips[0], under.end) - kumir.mudAt(dips[0], seen.end) - (3 * (under.end - under.start)) / 1000) < 1e-9);
});

test('Kumir Danga: a server gets the same score from the same moves', () => {
  for (const day of days.slice(0, 60)) {
    const dips = kumir.river(day);
    assert.equal(kumir.replay(day, dips.map((one) => one.bite)).score, 100);
    assert.equal(kumir.replay(day, [0, 0, 0]).score, 0);
    const stayed = kumir.replay(day, [null, null, null]);
    assert.equal(stayed.dips.filter((d) => d.caught).length, kumir.DIPS - 1);
    assert.ok(stayed.over && stayed.score > 0 && stayed.score < 100);
    assert.equal(kumir.replay(day, [1000]).over, false);
  }
});

/* ── Barsega ────────────────────────────────────────────────────────────── */

test('Barsega: every day has five places, India among them, and both kinds of weather', () => {
  assert.equal(SKIES.length % barsega.ROUNDS, 0);
  assert.ok(SKIES.length / barsega.ROUNDS >= 60, 'two months without a repeat');
  assert.ok(new Set(SKIES.map(([place]) => place)).size > 100);
  for (const day of days.slice(0, SKIES.length / barsega.ROUNDS)) {
    const skies = barsega.skiesFor(day);
    assert.equal(new Set(skies.map((s) => s.place)).size, barsega.ROUNDS, day);
    assert.ok(skies.some((s) => s.country === 'India'), day);
    const wet = skies.filter((s) => s.wet).length;
    assert.ok(wet >= 1 && wet <= 4, `${day}: ${wet} wet`);
  }
  assert.deepEqual(barsega.skiesFor(days[0]), barsega.skiesFor(days[SKIES.length / barsega.ROUNDS]), 'then they come round again');
});

test('Barsega: the record is sane, and dry means dry', () => {
  for (const day of days.slice(0, SKIES.length / barsega.ROUNDS)) {
    for (const s of barsega.skiesFor(day)) {
      const name = `${s.place} ${s.date}`;
      assert.ok(isDate(s.date) && [7, 10, 13, 16].includes(s.hour), name);
      for (const share of [s.damp, s.low, s.mid, s.high]) assert.ok(share >= 0 && share <= 100, name);
      assert.ok(s.heat >= 4 && s.heat < 50 && s.wind >= 0 && s.wind < 120 && Math.abs(s.falling) < 20 && s.sun >= 3 && s.sun <= 90, name);
      assert.ok(s.wet ? s.fell >= barsega.WET - 0.11 : s.fell === 0, `${name}: ${s.fell} mm`);
    }
  }
});

test('Barsega: a server gets the same score from the same calls', () => {
  for (const day of days.slice(0, 30)) {
    const right = barsega.skiesFor(day).map((s) => (s.wet ? 'in' : 'out'));
    assert.deepEqual(barsega.replay(day, right), { over: true, right: Array(5).fill(true), score: 5, outOf: 5 });
    assert.equal(barsega.replay(day, right.map((c) => (c === 'in' ? 'out' : 'in'))).score, 0);
    assert.equal(barsega.replay(day, right.slice(0, 2)).over, false);
  }
});

test('Barsega: the sun is where it should be', () => {
  // Noon at the equator on an equinox; midnight sun and polar night at 70° north
  assert.ok(sunHeight(Date.UTC(2027, 2, 20, 12, 7), 0, 0) > 88);
  assert.ok(sunHeight(Date.UTC(2027, 5, 21, 0), 70, 0) > 0);
  assert.ok(sunHeight(Date.UTC(2027, 11, 21, 12), 70, 0) < 0);
  assert.ok(Math.abs(sunHeight(Date.UTC(2027, 5, 21, 6, 8), 22.57, 88.36) - 89) < 1, 'overhead in Kolkata at midsummer');
});

/* ── Betaal ─────────────────────────────────────────────────────────────── */

test('Betaal: ten tales, each with a question, four answers and what the king said', () => {
  const rule = new RegExp(/question\.matches\('([^']+)'\)/.exec(read('firestore.rules'))[1]);
  assert.equal(TALES.length, 10);
  assert.equal(new Set(TALES.map((t) => t.id)).size, 10);
  for (const tale of TALES) {
    assert.match(`betaal-${tale.id}`, rule, 'the database only counts names like this');
    assert.ok(tale.lines.length >= 6 && tale.lines.length <= 9, tale.id);
    for (const line of tale.lines) assert.ok(line.length <= 128, `${tale.id}: too long to read at a walk: ${line}`);
    assert.equal(tale.answers.length, 4);
    for (const answer of tale.answers) assert.ok(answer.length <= 42, answer);
    for (const key of ['title', 'pitch', 'ask', 'why', 'after']) assert.ok(tale[key], `${tale.id}: ${key}`);
    assert.ok(tale.was >= 1 && tale.was <= 24);
    assert.ok(tale.king === null ? tale.silence : tale.answers[tale.king], tale.id);
  }
  assert.deepEqual(TALES.filter((t) => t.king === null).map((t) => t.id), ['footprints'], 'only the last one has no answer');
  assert.equal(TALES.at(-1).id, 'footprints');
  for (const id of ['kumir-1', 'kumir-9999', 'barsega-1', 'sakhi-30']) assert.match(id, rule);
});

/* ── Na Sakhi ───────────────────────────────────────────────────────────── */

const words = (text) => text.split(',').map((one) => one.trim());

test('Na Sakhi: thirty riddles, each three lines and a last one that is not given away', () => {
  assert.equal(RIDDLES.length, 30);
  assert.deepEqual(RIDDLES.map((r) => r.art).sort(), [...names].sort(), 'a picture for each, and none to spare');
  assert.equal(new Set(RIDDLES.map((r) => r.name)).size, 30);
  const from = (who) => RIDDLES.filter((r) => r.by === who).length;
  assert.deepEqual([from('khusrau'), from('bharatendu'), from(undefined)], [12, 6, 12], 'as the page says');
  RIDDLES.forEach((r, i) => {
    assert.equal(r.lines.length, 3, r.name);
    for (const line of r.lines) assert.ok(line.length <= 42, `too long for a phone: ${line}`);
    const told = r.lines.join(' ').toLowerCase().split(/[^\p{L}]+/u);
    assert.ok(!told.includes(r.name.toLowerCase()), `${r.name} is in its own riddle`);
    for (const word of told) if (word) assert.notEqual(sakhi.hear(i + 1, word).kind, 'right', `${r.name}: she says “${word}” herself`);
    assert.equal(Boolean(r.old), Boolean(r.by), `${r.name}: the old ones come with the original`);
    if (r.old) assert.equal(r.old.length, 4);
    assert.ok(r.near.length >= 4 && r.near.length <= 5, `${r.name}: five near guesses have a vote each`);
    assert.match(picture(r.art), /#moustache/);
  });
});

test('Na Sakhi: every name for him counts, in three languages, and every near guess gets its own answer', () => {
  RIDDLES.forEach((r, i) => {
    for (const word of [r.name, `${r.a} ${r.name}`, ...words(r.is)]) assert.equal(sakhi.hear(i + 1, word).kind, 'right', `${r.name}: ${word}`);
    for (const script of [/[\u0900-\u097f]/, /[\u0980-\u09ff]/]) assert.match(r.is, script, `${r.name}: also in Hindi and Bengali`);
    r.near.forEach(([called, list, say], n) => {
      assert.ok(say.length <= 60, say);
      for (const word of [called, ...words(list)]) assert.deepEqual(sakhi.hear(i + 1, word), { kind: 'near', near: n }, `${r.name}: ${word}`);
    });
  });
});

test('Na Sakhi: she understands how people type', () => {
  const [thorn, train, mirror, mosquito, cooker, chai, umbrella] = ['thorn', 'train', 'mirror', 'mosquito', 'cooker', 'chai', 'umbrella'].map((name) => RIDDLES.findIndex((r) => r.name === name) + 1);
  const kind = (number, guess, before) => sakhi.hear(number, guess, before).kind;
  for (const [number, guess] of [
    [thorn, 'A Thorn!'], [thorn, 'is it a thorn?'], [thorn, 'thron'], [thorn, 'কাটা'], [thorn, 'कांटा'], [train, 'the night train'], [train, 'Trains'],
    [mirror, 'bathroom mirror'], [mirror, 'miror'], [mosquito, 'its a mosqito'], [cooker, 'pressurecooker'], [chai, 'a cup of tea'], [umbrella, 'umbrela'],
  ]) assert.equal(kind(number, guess), 'right', guess);
  for (const [number, guess] of [[thorn, 'torn'], [thorn, 'horn'], [train, 'drain'], [train, 'rain'], [cooker, 'cooler'], [chai, 'chair'], [mirror, 'minor'], [thorn, 'a cactus']]) {
    assert.equal(kind(number, guess), 'wrong', guess);
  }
  for (const guess of ['her lover', 'My Ex', 'साजन', 'husband']) assert.equal(kind(thorn, guess), 'lover', guess);
  assert.equal(kind(thorn, ' ?! '), 'nothing');
  assert.equal(kind(thorn, 'nail or thorn'), 'two');
  assert.equal(kind(train, 'train ticket'), 'warm');
  assert.equal(kind(thorn, 'The Dogs', ['a dog']), 'again');
  assert.equal(kind(thorn, 'a puppy', ['a dog']), 'again', 'the same answer is not charged for twice');
  assert.equal(kind(thorn, 'a dog', [null, 'a goat', 'a cactus']), 'near');
});

test('Na Sakhi: a server gets the same score from the same guesses', () => {
  for (const [i, day] of days.slice(0, 60).entries()) {
    const r = RIDDLES[i % 30];
    assert.equal(sakhi.numberOn(day), (i % 30) + 1);
    for (const [wrong, score] of [[[], 4], [['xyzzy'], 3], [['xyzzy', null], 2], [['xyzzy', null, 'plugh'], 1]]) {
      assert.deepEqual(sakhi.replay(day, [...wrong, r.name]), { over: true, found: true, line: 5 - score, score, outOf: 4 });
    }
    assert.deepEqual(sakhi.replay(day, [null, null, null, null, r.name]), { over: true, found: false, line: 4, score: 0, outOf: 4 }, 'too late');
    assert.equal(sakhi.replay(day, ['her lover', 'xyzzy', 'xyzzy', '', r.name]).score, 3, 'free guesses cost nothing');
    assert.equal(sakhi.replay(day, ['xyzzy']).over, false);
  }
});

/* ── What visitors read ─────────────────────────────────────────────────── */

const PAGES = ['index.html', 'betaal/index.html', 'kumir-danga/index.html', 'barsega/index.html', 'na-sakhi/index.html'];
const SCRIPTS = ['betaal/game.js', 'betaal/tales.js', 'kumir-danga/game.js', 'kumir-danga/pond.js', 'barsega/game.js', 'na-sakhi/game.js', 'na-sakhi/riddles.js'];
const strings = (file) => (read(`Projects/KhelaGhar/${file}`).replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*$/gm, '').match(/'(?:[^'\n\\]|\\.)*'|`[^`]*`/g) || []).join('\n');

test('visitors read plain hyphens and typographic apostrophes', () => {
  for (const page of PAGES) {
    const text = read(`Projects/KhelaGhar/${page}`).replace(/<style>[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, '');
    assert.doesNotMatch(text, /[\u2013\u2014]/, page);
    assert.doesNotMatch(text.replace(/<pre>[\s\S]*?<\/pre>/g, '').replace(/<[^>]*>/g, ''), /\w'\w/, page);
  }
  for (const file of SCRIPTS) {
    assert.doesNotMatch(strings(file), /[\u2013\u2014]/, file);
    assert.doesNotMatch(strings(file), /[a-z]\\?'(?:s|t|re|ve|ll|m|d)\b/, file);
  }
});

test('its first name, Playground, is gone from what visitors read', () => {
  for (const page of [...PAGES.map((p) => `Projects/KhelaGhar/${p}`), 'Projects/Varjit/index.html', 'projects.html', 'index.html', 'llms.txt', 'sitemap.xml']) {
    assert.doesNotMatch(read(page), /Playground/, page); // "the Bengali playground game" is something else
  }
});

test('links from its first day have a page that leads on, with the same picture in a chat', () => {
  for (const page of PAGES) {
    const [old, now] = ['Playground', 'KhelaGhar'].map((folder) => read(`Projects/${folder}/${page}`));
    const address = `/Projects/KhelaGhar/${page.replace('index.html', '')}`;
    assert.ok(old.includes(`<link rel="canonical" href="https://navajitd.github.io${address}">`), page);
    assert.ok(old.includes(`content="0; url=${address}"`), page);
    for (const part of ['og:title', 'og:description', 'og:image']) {
      const tag = new RegExp(`<meta property="${part}" content="[^"]+">`);
      assert.equal(old.match(tag)[0], now.match(tag)[0], `${page}: ${part}`);
    }
  }
});

test('the cut fonts hold every Bengali and Hindi letter on the pages', () => {
  // Cut from Google Fonts with &text=. New words need a new cut and a longer string here.
  const cut = {
    beng: 'কুমির ডাঙা তোর জলে নেমেছি নেমে জল ঘোলা করেছি পারলে ধর আমার পা নইলে খা খপ ধরেছে ফসকে গেল আহা',
    deva: 'बेताल बरसेगा वर्जित ना सखि हाँ',
  };
  const shown = [...PAGES, 'kumir-danga/pond.js', 'na-sakhi/game.js'].map((file) => read(`Projects/KhelaGhar/${file}`)).join('');
  for (const [script, letters] of Object.entries({ beng: /[\u0980-\u09ff]/g, deva: /[\u0900-\u097f]/g })) {
    const used = new Set(shown.normalize('NFC').match(letters));
    assert.ok(used.size > 5);
    for (const letter of used) assert.ok(cut[script].normalize('NFC').includes(letter), `${script}: ${letter}`);
  }
});

test('the original riddles only use letters that are in the cut of Laila', () => {
  const cut = 'ँंअआइईउऊएऐऔकखगघचछजझटठडढतथदधनपफबभमयरलवशसह़ािीुूेैोौ्।';
  const used = new Set(RIDDLES.flatMap((r) => [...(r.old || []), r.note || '']).join('').normalize('NFD').match(/[\u0900-\u097f]/g));
  assert.ok(used.size > 40);
  for (const letter of used) assert.ok(cut.includes(letter), letter);
});

test('the rules load by relative path, so a server can run them as they are', () => {
  for (const file of ['na-sakhi/engine.js', 'na-sakhi/riddles.js', 'kumir-danga/engine.js', 'barsega/engine.js', 'barsega/skies.js', 'shared/day.js']) {
    const text = read(`Projects/KhelaGhar/${file}`);
    for (const [, from] of text.matchAll(/^import .* from '([^']+)'/gm)) assert.match(from, /^\.\.?\//, file);
    assert.doesNotMatch(text.replace(/\/\*[\s\S]*?\*\/|'[^'\n]*'/g, ''), /\b(document|window|localStorage|Date\.now|Math\.random)\b/, file);
  }
});
