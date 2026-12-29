import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Landing page: typed greeting (Bengali, English, Hindi) + "Read on in …" page translations.
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const json = html.match(/<script type="application\/json" id="i18n">([\s\S]*?)<\/script>/);
const I18N = JSON.parse(json[1]);
// The Experience section ships its own strings (built from content/experience.json).
const XP = JSON.parse(html.match(/<script type="application\/json" id="i18n-xp">([\s\S]*?)<\/script>/)[1]);
const ALL = Object.fromEntries(['en', 'bn', 'hi'].map(l => [l, { ...I18N[l], ...(XP[l] || {}) }]));
const keys = [...html.matchAll(/data-i18n="([^"]+)"/g)].map(m => m[1]);
const LANGS = ['bn', 'en', 'hi'];

test('every language has a greeting and a read-on label in its own script', () => {
  const script = { bn: /[\u0980-\u09FF]/, hi: /[\u0900-\u097F]/, en: /^[\x20-\x7E\u2019\u2192]+$/ };
  for (const l of LANGS) {
    assert.ok(I18N[l].greeting, l);
    assert.ok(I18N[l].readOn, l);
    assert.match(I18N[l].greeting, script[l], l);
    assert.match(I18N[l].readOn, script[l], l);
  }
});

test('the invisible sizing copies match the typed greetings', () => {
  for (const l of LANGS) {
    const ghost = html.match(new RegExp(`<span class="greet-ghost" lang="${l}">([^<]+)</span>`));
    assert.ok(ghost, l);
    assert.equal(ghost[1], I18N[l].greeting, l);
  }
});

test('Bengali and Hindi translate every marked element on the page', () => {
  assert.ok(keys.length >= 15, `only ${keys.length} data-i18n elements`);
  for (const l of ['bn', 'hi']) {
    for (const k of keys) assert.ok(ALL[l][k], `${l} is missing ${k}`);
  }
});

test('translations keep the Zoca links, and the page-wide strings use plain hyphens', () => {
  for (const l of ['bn', 'hi']) {
    assert.match(XP[l]['x.zoca.meta'], /<a href="https:\/\/app\.zoca\.com\/"[^>]*class="merchant-link">Zoca<\/a>/);
    assert.match(XP[l]['x.zoca.description'], /<a href="https:\/\/zoca\.com\/front-desk-agent"[^>]*class="merchant-link">AI [^<]+<\/a>/);
    for (const [k, v] of Object.entries(I18N[l])) assert.doesNotMatch(v, /[\u2013\u2014]/, `${l}.${k}`);
  }
});

test('typing steps by grapheme, so no step starts with a vowel sign or virama', () => {
  const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  for (const l of LANGS) {
    for (const { segment } of seg.segment(I18N[l].greeting)) {
      assert.doesNotMatch(segment, /^\p{M}/u, `${l}: ${segment}`);
    }
  }
});

const head = html.slice(0, html.indexOf('</head>'));
const fontUrls = [...head.matchAll(/href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)"/g)]
  .map(m => new URL(m[1].replace(/&amp;/g, '&')));

test('the page itself loads only the letters the Bengali and Hindi greetings use', () => {
  const anek = fontUrls.filter(u => /Anek/.test(u.search));
  assert.equal(anek.length, 1);
  assert.deepEqual(anek[0].searchParams.getAll('family'), ['Anek Bangla:wght@400..700', 'Anek Devanagari:wght@400..700']);
  // Changed a greeting or a "Read on" label? Its letters must be in this link too.
  const text = new Set(anek[0].searchParams.get('text'));
  for (const l of ['bn', 'hi']) {
    for (const c of I18N[l].greeting + I18N[l].readOn) assert.ok(text.has(c), `${l}: ${JSON.stringify(c)} is missing from the font link`);
  }
  assert.match(html, /:lang\(bn\) \{ font-family: "Anek Bangla", var\(--font-sans\); \}/);
  assert.match(html, /:lang\(hi\) \{ font-family: "Anek Devanagari", var\(--font-sans\); \}/);
});

test('no font is asked for with a width axis, which nothing here uses and which triples the file', () => {
  assert.doesNotMatch(html, /wdth/);
});

test('weights are asked for as a range, so a browser has one face per font file to fetch', () => {
  // A list (400;500;600;700) makes one face per weight, all of the same file;
  // PageSpeed's browser downloaded that file once for each.
  assert.ok(fontUrls.length);
  for (const u of fontUrls) {
    for (const f of u.searchParams.getAll('family')) assert.match(f, /:wght@400\.\.700$/, f);
  }
});

test('Inconsolata has a stand-in of the same size, so its arrival moves nothing', () => {
  const face = html.match(/@font-face \{\s*font-family: "Inconsolata Fallback";[^}]+\}/);
  assert.ok(face);
  assert.match(face[0], /size-adjust: 83\.3%/);
  assert.match(html, /--font-sans: "Inconsolata", "Inconsolata Fallback", monospace;/);
});

test('the page has one main landmark, around the intro and the experience', () => {
  assert.equal(html.match(/<main>/g)?.length, 1);
  const main = html.slice(html.indexOf('<main>'), html.indexOf('</main>'));
  assert.match(main, /<section class="intro">/);
  assert.match(main, /<section id="experience">/);
  assert.doesNotMatch(main, /<header>|<footer>/);
});
