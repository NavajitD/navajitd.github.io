/* What the integration agent writes: from Markdown to blocks for the page to draw.
 * Its text never becomes HTML, the page only sets it as text. While an answer is
 * still being written its last block may be half there, like code without an end. */

const FENCE = /^(\s*)```\s*([\w+#-]*)\s*(.*)$/;
const ITEM = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/;
const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|\*([^\s*][^*]*)\*|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)|(https:\/\/[^\s<>"'`]*[\w/])/g;

/** 'Save `a.js`' → ['Save ', { tag: 'code', parts: ['a.js'] }] */
export function partsOf(text) {
  const parts = [];
  let from = 0;
  for (const found of text.matchAll(INLINE)) {
    const [all, code, strong, em, label, href, address] = found;
    if (found.index > from) parts.push(text.slice(from, found.index));
    if (code) parts.push({ tag: 'code', parts: [code] });
    else if (strong) parts.push({ tag: 'strong', parts: partsOf(strong) });
    else if (em) parts.push({ tag: 'em', parts: partsOf(em) });
    else parts.push({ tag: 'a', href: href || address, parts: [label || address] });
    from = found.index + all.length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}

/** Notes often come between asterisks, some of them never closed. Here they are plain text. */
function withoutStars(line) {
  const stars = line.replace(/\*\*|`[^`]*`/g, '').split('*').length - 1;
  const opens = /^\s*\*[^\s*]/.test(line), closes = /[^\s*]\*\s*$/.test(line);
  if (stars > 2 || (stars === 2 && !(opens && closes))) return line; // *one* word, or 2 * 3 * 4
  const text = opens ? line.replace('*', '') : line;
  return closes ? text.replace(/\*(\s*)$/, '$1') : text;
}

/** Blocks: { tag: 'code', name, text }, { tag: 'ul' | 'ol', start, items } or { tag: 'p', parts } */
export function blocksOf(answer) {
  const blocks = [];
  let code = null; // open: its end has not come yet
  let last = null; // the list or paragraph that the next line may go on with
  for (const written of answer.split('\n')) {
    if (code) {
      if (/^\s*```\s*$/.test(written)) code = null;
      else code.lines.push(written.startsWith(code.indent) ? written.slice(code.indent.length) : written.trimStart());
      continue;
    }
    const line = withoutStars(written);
    const fence = FENCE.exec(line), item = ITEM.exec(line);
    if (fence) {
      const [, indent, language, name] = fence;
      blocks.push(code = { tag: 'code', name: name.replace(/^\/\/\s*/, '') || language || 'code', indent, lines: [] });
      last = null;
    } else if (!line.trim() || /^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      if (last?.tag === 'p') last = null;
    } else if (item) {
      const tag = item[1] ? 'ol' : 'ul';
      if (last?.tag !== tag) blocks.push(last = { tag, start: Number(item[1] || 1), lines: [] });
      last.lines.push(item[2]);
    } else if (last && (last.tag === 'p' || /^\s/.test(line))) {
      // Two spaces at the end of a line break it there.
      last.lines.push(`${last.lines.pop().replace(/ {2,}$/, '\n').replace(/([^\n])$/, '$1 ')}${line.trimStart()}`);
    } else {
      const heading = /^\s*#+\s+(.*)$/.exec(line)?.[1];
      blocks.push(last = { tag: 'p', lines: [heading ? `**${heading}**` : line] });
      if (heading) last = null;
    }
  }
  return blocks.map(({ tag, name, start, lines }) => {
    if (tag === 'code') return { tag, name, text: lines.join('\n') };
    if (tag === 'p') return { tag, parts: partsOf(lines[0].trimEnd()) };
    return { tag, start, items: lines.map((text) => partsOf(text.trimEnd())) };
  });
}
