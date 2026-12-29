// The web server the browser tests use: this repository as it is, except that
// libraries and fonts come from node_modules instead of a CDN. The tests then
// need no network and always run the versions the pages ask for.
//   node tests/server.mjs [port]
import { createHash } from 'node:crypto';
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.argv[2] || 8765);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.woff2': 'font/woff2',
};
const CDN = [
  [/https:\/\/www\.gstatic\.com\/firebasejs\/10\.14\.1\//g, '/node_modules/firebase/'],
  [/https:\/\/unpkg\.com\/lucide@0\.475\.0\//g, '/node_modules/lucide/'],
  [/https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js@4\.4\.7\/dist\/chart\.umd\.min\.js/g, '/node_modules/chart.js/dist/chart.umd.js'],
  [/https:\/\/fonts\.googleapis\.com\/css2[^"'\s)]*/g, '/node_modules/__fonts.css'],
];
const FONTS = `@font-face { font-family: Inconsolata; font-weight: 200 900; src: url(/node_modules/@fontsource-variable/inconsolata/files/inconsolata-latin-wght-normal.woff2) format('woff2'); }`;

const local = text => CDN.reduce((out, [from, to]) => out.replace(from, to), text);

// The pages name each script with a hash of its content, and check it when
// installing for offline use. A rewritten script needs its new hash.
async function restamp(html) {
  for (const [, path, stamp] of html.matchAll(/"(\/Projects\/[^"?]+)\?v=([0-9a-f]+)"/g)) {
    let content = await readFile(join(ROOT, path));
    if (path.endsWith('.js')) content = local(content.toString());
    html = html.replace(`${path}?v=${stamp}`, `${path}?v=${createHash('sha256').update(content).digest('hex').slice(0, stamp.length)}`);
  }
  return html;
}

http.createServer(async (req, res) => {
  try {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (path === '/node_modules/__fonts.css') { res.writeHead(200, { 'Content-Type': TYPES['.css'] }); res.end(FONTS); return; }
    let file = join(ROOT, path);
    if ((await stat(file)).isDirectory()) {
      if (!path.endsWith('/')) { res.writeHead(301, { Location: path + '/' }); res.end(); return; }
      file = join(file, 'index.html');
    }
    let body = await readFile(file);
    if (/\.(html|js)$/.test(file) && !path.startsWith('/node_modules/')) {
      body = local(body.toString());
      if (file.endsWith('.html')) body = await restamp(body);
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': TYPES['.html'] });
    res.end('Not found');
  }
}).listen(PORT, '127.0.0.1');
