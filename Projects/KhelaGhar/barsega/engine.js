/* Barsega: the rules. No DOM and no clock, so a server can check a score.
 *
 * Five skies a day, each a real moment somewhere on Earth when it was dry. Say
 * whether at least 1 mm of rain fell in the next three hours: bring the washing
 * in, or leave it out.
 */

import { dayNumber } from '../shared/day.js?v=2c7d99e5';
import { SKIES } from './skies.js?v=92a177c3';

export const ROUNDS = 5;
export const WET = 1; // mm in three hours that soak a shirt

const read = ([place, country, date, hour, heat, damp, low, mid, high, wind, falling, sun, ...rain]) => ({
  place, country, date, hour, heat, damp, low, mid, high, wind, falling, sun, rain,
  fell: Math.round((rain[0] + rain[1] + rain[2]) * 10) / 10,
  wet: rain[0] + rain[1] + rain[2] >= WET - 1e-9,
});

/** The day's five skies. They come round again when the record runs out. */
export function skiesFor(date) {
  const days = SKIES.length / ROUNDS;
  const first = ((dayNumber(date) - 1) % days) * ROUNDS;
  return SKIES.slice(first, first + ROUNDS).map(read);
}

/** Play a day's calls again: 'in' to bring the washing in, 'out' to leave it. */
export function replay(date, calls) {
  const right = skiesFor(date).slice(0, calls.length).map((sky, i) => (calls[i] === 'in') === sky.wet);
  return { over: calls.length === ROUNDS, right, score: right.filter(Boolean).length, outOf: ROUNDS };
}
