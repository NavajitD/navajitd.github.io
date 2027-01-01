// Stamps ?v=<content hash> on the site's own scripts and app styles wherever a
// page or another module loads them, so a browser never mixes a fresh page with a
// stale copy of a script after a deploy (GitHub Pages caches for 10 minutes).
//
//   node scripts/stamp-scripts.mjs           update the stamps
//   node scripts/stamp-scripts.mjs --check   fail if a stamp is out of date
//
// Inner files come first: admin-experience.js imports scripts/experience.js
// and admin-blog.js imports blog-core.js, and admin.html loads both editors.
// blog-post.html loads blog-core.js (the static post pages built from it at
// deploy time load no module at all). The two apps' service workers treat a
// stamped file as unchangeable, so an unstamped edit would never reach a phone.
// Varjit's play.html loads game.js, which imports the rules and the words;
// embed.js is the tag other sites hold, so its address stays plain. The same goes
// for Khela Ghar's. Its rules load what they need by relative path (`as`), so
// that Node and a host's own server can run them as they are.

import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
export const LINKS = [
  { file: 'admin-experience.js', target: 'scripts/experience.js' },
  { file: 'admin-blog.js', target: 'blog-core.js' },
  { file: 'admin.html', target: 'admin-experience.js' },
  { file: 'admin.html', target: 'admin-blog.js' },
  { file: 'admin.html', target: 'admin-jobs.js' },
  { file: 'blog-post.html', target: 'blog-core.js' },
  { file: 'Projects/MyExpenses/expenses.html', target: 'Projects/MyExpenses/expenses.css' },
  { file: 'Projects/MyExpenses/expenses.html', target: 'Projects/shared/kit.js' },
  { file: 'Projects/MyExpenses/expenses.html', target: 'Projects/MyExpenses/expenses.js' },
  { file: 'Projects/HealThee/health.html', target: 'Projects/HealThee/health.css' },
  { file: 'Projects/HealThee/health.html', target: 'Projects/HealThee/loader.js' },
  { file: 'Projects/HealThee/health.html', target: 'Projects/shared/kit.js' },
  { file: 'Projects/HealThee/health.html', target: 'Projects/HealThee/health.js' },
  { file: 'Projects/Varjit/game.js', target: 'Projects/Varjit/engine.js' },
  { file: 'Projects/Varjit/game.js', target: 'Projects/Varjit/topics.js' },
  { file: 'Projects/Varjit/play.html', target: 'Projects/Varjit/game.js' },
  { file: 'Projects/KhelaGhar/shared/kit.js', target: 'Projects/KhelaGhar/shared/day.js' },
  { file: 'Projects/KhelaGhar/agent/chat.js', target: 'Projects/KhelaGhar/shared/kit.js' },
  { file: 'Projects/KhelaGhar/agent/chat.js', target: 'Projects/KhelaGhar/agent/answer.js' },
  { file: 'Projects/KhelaGhar/index.html', target: 'Projects/KhelaGhar/agent/chat.js' },
  { file: 'Projects/KhelaGhar/betaal/game.js', target: 'Projects/KhelaGhar/shared/kit.js' },
  { file: 'Projects/KhelaGhar/betaal/game.js', target: 'Projects/KhelaGhar/shared/crowd.js' },
  { file: 'Projects/KhelaGhar/betaal/game.js', target: 'Projects/KhelaGhar/betaal/tales.js' },
  { file: 'Projects/KhelaGhar/betaal/index.html', target: 'Projects/KhelaGhar/betaal/game.js' },
  { file: 'Projects/KhelaGhar/kumir-danga/engine.js', target: 'Projects/KhelaGhar/shared/day.js', as: '../shared/day.js' },
  { file: 'Projects/KhelaGhar/kumir-danga/game.js', target: 'Projects/KhelaGhar/shared/kit.js' },
  { file: 'Projects/KhelaGhar/kumir-danga/game.js', target: 'Projects/KhelaGhar/shared/crowd.js' },
  { file: 'Projects/KhelaGhar/kumir-danga/game.js', target: 'Projects/KhelaGhar/kumir-danga/engine.js' },
  { file: 'Projects/KhelaGhar/kumir-danga/game.js', target: 'Projects/KhelaGhar/kumir-danga/pond.js' },
  { file: 'Projects/KhelaGhar/kumir-danga/index.html', target: 'Projects/KhelaGhar/kumir-danga/game.js' },
  { file: 'Projects/KhelaGhar/barsega/engine.js', target: 'Projects/KhelaGhar/shared/day.js', as: '../shared/day.js' },
  { file: 'Projects/KhelaGhar/barsega/engine.js', target: 'Projects/KhelaGhar/barsega/skies.js', as: './skies.js' },
  { file: 'Projects/KhelaGhar/barsega/live.js', target: 'Projects/KhelaGhar/barsega/sun.js' },
  { file: 'Projects/KhelaGhar/barsega/game.js', target: 'Projects/KhelaGhar/shared/kit.js' },
  { file: 'Projects/KhelaGhar/barsega/game.js', target: 'Projects/KhelaGhar/shared/crowd.js' },
  { file: 'Projects/KhelaGhar/barsega/game.js', target: 'Projects/KhelaGhar/barsega/engine.js' },
  { file: 'Projects/KhelaGhar/barsega/game.js', target: 'Projects/KhelaGhar/barsega/sky.js' },
  { file: 'Projects/KhelaGhar/barsega/game.js', target: 'Projects/KhelaGhar/barsega/live.js' },
  { file: 'Projects/KhelaGhar/barsega/index.html', target: 'Projects/KhelaGhar/barsega/game.js' },
  { file: 'Projects/KhelaGhar/na-sakhi/engine.js', target: 'Projects/KhelaGhar/shared/day.js', as: '../shared/day.js' },
  { file: 'Projects/KhelaGhar/na-sakhi/engine.js', target: 'Projects/KhelaGhar/na-sakhi/riddles.js', as: './riddles.js' },
  { file: 'Projects/KhelaGhar/na-sakhi/game.js', target: 'Projects/KhelaGhar/shared/kit.js' },
  { file: 'Projects/KhelaGhar/na-sakhi/game.js', target: 'Projects/KhelaGhar/shared/crowd.js' },
  { file: 'Projects/KhelaGhar/na-sakhi/game.js', target: 'Projects/KhelaGhar/na-sakhi/engine.js' },
  { file: 'Projects/KhelaGhar/na-sakhi/game.js', target: 'Projects/KhelaGhar/na-sakhi/riddles.js' },
  { file: 'Projects/KhelaGhar/na-sakhi/game.js', target: 'Projects/KhelaGhar/na-sakhi/pictures.js' },
  { file: 'Projects/KhelaGhar/na-sakhi/index.html', target: 'Projects/KhelaGhar/na-sakhi/game.js' },
];

export const versionOf = (text) => createHash('sha256').update(text).digest('hex').slice(0, 8);

let stale = 0;
for (const { file, target, as = `/${target}` } of LINKS) {
  const path = join(ROOT, file);
  const text = await readFile(path, 'utf8');
  const v = versionOf(await readFile(join(ROOT, target), 'utf8'));
  const re = new RegExp(`${as.replace(/[.]/g, '\\.')}\\?v=[0-9a-f]+`, 'g');
  if (!(text.match(re) || []).length) throw new Error(`${file} should load ${as}?v=…`);
  const next = text.replace(re, `${as}?v=${v}`);
  if (next === text) continue;
  stale++;
  if (check) console.error(`${file}: ${as} should be ?v=${v}. Run: node scripts/stamp-scripts.mjs`);
  else await writeFile(path, next);
}
if (check && stale) process.exit(1);
console.log(check ? 'Script stamps are current.' : `Stamped ${stale} reference(s).`);
