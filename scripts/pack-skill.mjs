// Packs Khela Ghar's skill into the zip that visitors download. What they get
// is the file the agent on the page works from (server/llm/functions/agent.js).
//
//   node scripts/pack-skill.mjs           update the zip
//   node scripts/pack-skill.mjs --check   fail if it is out of date
//
// The file goes in as it is, not compressed and with a fixed date, so that the
// same skill always gives the same zip.

import { readFile, writeFile } from 'node:fs/promises';
import { crc32 } from 'node:zlib';

const SKILL = new URL('../server/llm/functions/khela-ghar/SKILL.md', import.meta.url);
const ZIP = new URL('../Projects/KhelaGhar/agent/khela-ghar.zip', import.meta.url);
const NEW_YEAR_2027 = ((2027 - 1980) << 9) | (1 << 5) | 1;

/** A record of a zip: numbers as [bytes, value], in order. */
function record(...fields) {
  const bytes = Buffer.alloc(fields.reduce((sum, [size]) => sum + size, 0));
  let at = 0;
  for (const [size, value] of fields) at = bytes.writeUIntLE(value, at, size);
  return bytes;
}

export function zipOf(path, data) {
  const name = Buffer.from(path);
  // Version, flags, method, time, date, checksum, both sizes, length of the name and of what else there is
  const facts = [[2, 20], [2, 0], [2, 0], [2, 0], [2, NEW_YEAR_2027], [4, crc32(data)], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
  const file = Buffer.concat([record([4, 0x04034b50], ...facts), name, data]);
  // In the list of files: made on Unix, then no comment, first disk, no flags, readable by all, at the start
  const list = Buffer.concat([record([4, 0x02014b50], [2, (3 << 8) | 20], ...facts, [2, 0], [2, 0], [2, 0], [4, (0o100644 << 16) >>> 0], [4, 0]), name]);
  const end = record([4, 0x06054b50], [2, 0], [2, 0], [2, 1], [2, 1], [4, list.length], [4, file.length], [2, 0]);
  return Buffer.concat([file, list, end]);
}

const zip = zipOf('khela-ghar/SKILL.md', await readFile(SKILL));
const isCurrent = zip.equals(await readFile(ZIP).catch(() => Buffer.alloc(0)));
if (process.argv.includes('--check')) {
  if (!isCurrent) {
    console.error('Khela Ghar\'s skill has changed since it was packed. Run: npm run stamp');
    process.exit(1);
  }
  console.log('The packed skill is current.');
} else {
  if (!isCurrent) await writeFile(ZIP, zip);
  console.log(isCurrent ? 'The packed skill was current.' : 'Packed the skill.');
}
