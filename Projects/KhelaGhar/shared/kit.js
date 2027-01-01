/* What every game in Khela Ghar does the same way: today's game, saving it
 * in this browser, telling the page or app around it what happens, and sharing. */

import { dayNumber, isDate } from '/Projects/KhelaGhar/shared/day.js?v=2c7d99e5';

const HOME = 'https://navajitd.github.io/Projects/KhelaGhar/';

export const query = new URLSearchParams(location.search);

// Khela Ghar was first called Playground. Its old addresses lead here with
// ?as=playground, because the app that opened one still listens for that name.
const isOld = query.get('as') === 'playground';
const SOURCE = isOld ? 'playground' : 'khela-ghar';
const HANDLERS = isOld ? ['Playground', 'playground'] : ['KhelaGhar'];

export const $ = (id) => document.getElementById(id);

export function el(name, props = {}, ...children) {
  const node = Object.assign(document.createElement(name), props);
  node.append(...children);
  return node;
}

/** Start a CSS animation again from the beginning. */
export function animate(node, name) {
  node.classList.remove(name);
  void node.getBoundingClientRect();
  node.classList.add(name);
}

const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

export function open(game) {
  const fixed = isDate(query.get('date')) ? query.get('date') : null;
  const date = fixed || today();
  const day = dayNumber(date);
  const slot = `playground:${game}`; // the first name again: games are saved under it
  document.body.classList.toggle('is-embedded', query.has('embed'));

  const about = { game, date, day };
  const tell = (type, data = {}) => {
    const message = { source: SOURCE, v: 1, type, data: { ...about, ...data } };
    if (window.parent !== window) window.parent.postMessage(message, '*');
    const text = JSON.stringify(message);
    window.ReactNativeWebView?.postMessage?.(text);
    // Android and Flutter have their handler on window, iOS in messageHandlers. Flutter on iOS has both: tell one.
    HANDLERS.flatMap((name) => [window[name], window.webkit?.messageHandlers?.[name]]).find((one) => one?.postMessage)?.postMessage(text);
  };

  if (query.has('embed')) {
    const room = $('room');
    new ResizeObserver(() => tell('size', { height: Math.ceil(room.getBoundingClientRect().height) })).observe(room);
  }
  // Left open overnight: come back to the new day's game.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !fixed && date !== today()) location.reload();
  });

  return {
    date,
    day,
    about,
    tell,
    link: query.get('share') || `${HOME}${game}/`,
    load() {
      try { return JSON.parse(localStorage.getItem(slot)) || {}; } catch { return {}; }
    },
    save(value) {
      try { localStorage.setItem(slot, JSON.stringify(value)); } catch { /* private window or blocked storage */ }
    },
  };
}

export async function share(button, text) {
  if (matchMedia('(pointer: coarse)').matches && navigator.share) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  await copy(button, text);
}

export async function copy(button, text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const box = el('textarea', { value: text });
    box.style.cssText = 'position:fixed;opacity:0';
    document.body.append(box);
    box.select();
    document.execCommand('copy');
    box.remove();
  }
  const label = button.textContent;
  if (label === 'Copied') return; // a second click within the two seconds
  button.textContent = 'Copied';
  setTimeout(() => { button.textContent = label; }, 2000);
}
