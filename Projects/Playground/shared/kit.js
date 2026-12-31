/* What every game in the Playground does the same way: today's game, saving it
 * in this browser, telling the page or app around it what happens, and sharing. */

import { dayNumber, isDate } from '/Projects/Playground/shared/day.js?v=8a3af3d9';

const HOME = 'https://navajitd.github.io/Projects/Playground/';

export const query = new URLSearchParams(location.search);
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
  const slot = `playground:${game}`;
  document.body.classList.toggle('is-embedded', query.has('embed'));

  const about = { game, date, day };
  const tell = (type, data = {}) => {
    const message = { source: 'playground', v: 1, type, data: { ...about, ...data } };
    if (window.parent !== window) window.parent.postMessage(message, '*');
    const text = JSON.stringify(message);
    window.ReactNativeWebView?.postMessage?.(text);               // React Native
    window.webkit?.messageHandlers?.playground?.postMessage(text); // iOS
    window.Playground?.postMessage?.(text);                       // Flutter and Android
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
  button.textContent = 'Copied';
  setTimeout(() => { button.textContent = label; }, 2000);
}
