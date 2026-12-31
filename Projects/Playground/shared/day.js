/* Which day it is in the Playground. No DOM and no clock, so a server can use it too. */

export const FIRST_DAY = '2027-01-01'; // No. 1 for Betaal, Kumir Danga and Barsega

export const isDate = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text || '') && !Number.isNaN(Date.parse(text));

/** 1 on the first day, 2 on the next. Anything earlier counts as the first. */
export const dayNumber = (date) => Math.max(1, Math.round((Date.parse(date) - Date.parse(FIRST_DAY)) / 86400000) + 1);

/** Random numbers from 0 to 1. The same seed always gives the same ones. */
export function generator(seed) {
  let a = [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
