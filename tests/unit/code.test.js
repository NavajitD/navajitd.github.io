// Mistakes that can be found by reading the code: names that don't exist,
// buttons calling functions that are gone, stale stamps, dead links, secrets.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import globals from 'globals';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const read = file => readFileSync(join(ROOT, file), 'utf8');
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').filter(f => existsSync(join(ROOT, f)));
const pages = files.filter(f => f.endsWith('.html') && !/^google[0-9a-f]+\.html$/.test(f));

const LIBRARIES = { firebase: 'readonly', Chart: 'readonly', lucide: 'readonly', marked: 'readonly', mammoth: 'readonly' };
const P5 = ['loadImage', 'createCanvas', 'background', 'image', 'width', 'height', 'sin', 'frameCount', 'stroke', 'strokeWeight', 'noStroke', 'fill', 'rect', 'textAlign', 'CENTER', 'textSize', 'text', 'mouseX', 'mouseY', 'key'];
const lint = (sourceType, rules, extra) => new ESLint({
  cwd: ROOT, overrideConfigFile: true, allowInlineConfig: false,
  overrideConfig: [{ languageOptions: { sourceType, ecmaVersion: 'latest', globals: { ...globals.browser, ...LIBRARIES, ...extra } }, rules }],
});
const RULES = { 'no-undef': 2, 'no-dupe-keys': 2, 'no-unreachable': 2, 'no-const-assign': 2, 'no-redeclare': [2, { builtinGlobals: false }], 'no-dupe-args': 2, 'no-dupe-else-if': 2, 'no-self-assign': 2, 'use-isnan': 2, 'valid-typeof': 2 };
const problems = async (code, sourceType = 'script', extra = {}) =>
  (await lint(sourceType, RULES, extra).lintText(code))[0].messages.map(m => `${m.line}: ${m.message}`);

// The classic scripts of a page share one scope: its own files, then what is inline.
function scriptsOf(page) {
  const classic = [], modules = [];
  for (const [, attributes, code] of read(page).matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const src = /\bsrc="([^"?]+)/.exec(attributes)?.[1], type = /\btype="([^"]+)"/.exec(attributes)?.[1];
    if (src && /^https?:/.test(src) || type && !/module|javascript/.test(type)) continue;
    const text = src ? read(src.startsWith('/') ? src.slice(1) : join(dirname(page), src)) : code;
    (type === 'module' ? modules : classic).push(text);
  }
  return { classic: classic.join('\n;\n'), modules };
}

describe('scripts', () => {
  for (const page of pages) {
    test(`${page}: every name exists, and every button's function`, async () => {
      const { classic, modules } = scriptsOf(page);
      assert.deepEqual(await problems(classic, 'script', /p5(?:\.min)?\.js/.test(read(page)) ? Object.fromEntries(P5.map(name => [name, 'readonly'])) : {}), []);
      for (const code of modules) assert.deepEqual(await problems(code, 'module'), []);

      const code = classic + modules.join('\n');
      const calls = new Set([...(read(page) + code).matchAll(/\son(?:click|change|input|submit|keydown|error|blur|focus|toggle|load)="([^"]*)"/g)]
        .flatMap(([, handler]) => [...handler.replace(/\$\{[^}]*\}/g, '0').replace(/'[^']*'/g, '\'\'').matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(/g)].map(m => m[1])));
      const known = new Set(['if', ...Object.keys(globals.browser), ...Object.getOwnPropertyNames(globalThis)]);
      const missing = [...calls].filter(name => !known.has(name) && !new RegExp(`(?:function\\s+|window\\.)${name.replace(/\$/g, '\\$')}\\b`).test(code));
      assert.deepEqual(missing, [], 'called from the page but not a global function');
    });
  }

  test('modules, scripts and tests', async () => {
    const node = files.filter(f => /^(scripts|server|tests)\/.*\.m?js$/.test(f));
    const found = [];
    const eslint = new ESLint({ cwd: ROOT, overrideConfigFile: true, allowInlineConfig: false, overrideConfig: [{ languageOptions: { sourceType: 'module', ecmaVersion: 'latest', globals: { ...globals.node } }, rules: { ...RULES, 'no-undef': 0 } }] });
    for (const { filePath, messages } of await eslint.lintFiles(node)) found.push(...messages.map(m => `${filePath}:${m.line} ${m.message}`));
    assert.deepEqual(found, []);
  });
});

test('scripts are named with the hash of their content', () => { execFileSync('node', ['scripts/stamp-scripts.mjs', '--check'], { cwd: ROOT }); });
test('the Experience section matches content/experience.json', () => { execFileSync('node', ['scripts/build-experience.mjs', '--check'], { cwd: ROOT }); });

test('every id in a page is used once', () => {
  for (const page of pages) {
    const ids = [...read(page).replace(/<script\b[\s\S]*?<\/script>/g, '').matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], page);
  }
});

test('links and files inside the site exist', () => {
  // Made by the deploy from the posts (scripts/build-blog.mjs).
  const built = /^\/(blog|recipes)\//;
  const missing = [];
  for (const page of pages) {
    const html = read(page).replace(/<script\b(?![^>]*\bsrc=)[\s\S]*?<\/script>/g, '');
    for (const [, url] of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
      const path = url.replace(/^https:\/\/navajitd\.github\.io(?=\/|$)/, '').split(/[?#]/)[0];
      if (!path || /^[a-z]+:|^\/\//i.test(url) && path === url.split(/[?#]/)[0] || built.test(path) || path.includes('{')) continue;
      const file = path.startsWith('/') ? join(ROOT, path) : join(ROOT, dirname(page), path);
      if (!existsSync(file) || statSync(file).isDirectory() && !existsSync(join(file, 'index.html'))) missing.push(`${page} → ${url}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('CLAUDE.md names every folder, Firebase project and server the pages use', () => {
  const map = read('CLAUDE.md');
  const folders = new Set(files.map(f => /^(Projects\/[^/]+(?=\/)|(?!\.|Projects)[^/]+(?=\/))/.exec(f)?.[0]).filter(Boolean));
  const code = files.filter(f => /\.(html|js|mjs)$/.test(f) && !f.startsWith('tests/')).map(read).join('\n');
  const firebase = [...code.matchAll(/projectId: ["']([\w-]+)["']/g)].map(m => m[1]);
  assert.ok(folders.size > 5 && firebase.length > 2);
  assert.deepEqual([...folders, ...firebase].filter(name => !map.includes(name)), []);
});

test('no secret keys in the repository', () => {
  const secret = /sk-or-v1-[0-9a-f]{20}|\bsk-[A-Za-z0-9_-]{32}|\bgsk_[A-Za-z0-9]{20}|\bcsk-[a-z0-9]{20}|\bhf_[A-Za-z0-9]{20}|\bgh[pousr]_[A-Za-z0-9]{30}|\bgithub_pat_\w{30}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/;
  const text = files.filter(f => /\.(html|m?js|json|md|ya?ml|txt|rules)$/.test(f));
  assert.deepEqual(text.filter(f => secret.test(read(f))), []);
});
