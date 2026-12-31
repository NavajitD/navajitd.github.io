/* Kumir Danga: the rules. No DOM, clock or chance, so a server can check a score.
 *
 * Five children step into the crocodile's river; you are the one in the middle.
 * While you stand there you muddy his water, three times as fast when he is
 * under. If you can see him, he can't bite. When he goes under he comes up
 * somewhere else, or he bites somebody. Get your feet out first and your mud
 * counts; get caught and that dip's mud is gone.
 *
 * Everybody gets the same river on the same day.
 */

import { generator } from '../shared/day.js?v=8a3af3d9';

export const DIPS = 3;
export const ME = 2;            // your place among the five, counting from 0
export const FRIENDS = ['Bapi', 'Mithu', null, 'Tuktuki', 'Bubai'];
export const UNDER = 3;         // how much faster the water muddies while he is under
export const GRACE = 60;        // ms: what you see on a screen is already about this old

const between = (roll, a, b) => a + roll() * (b - a);

/** One dip: what the crocodile does, when each friend runs, whom he bites and when. All times in ms. */
function dip(roll, { dives, mine }) {
  const moves = [];
  let at = { x: between(roll, 0.6, 3.4), y: between(roll, 0.6, 0.85) };
  let t = 0;
  const target = mine ? ME : [0, 1, 3, 4][Math.floor(roll() * 4)];
  for (let i = 0; i <= dives; i++) {
    const last = i === dives;
    const drift = { x: Math.min(3.8, Math.max(0.2, at.x + between(roll, -0.9, 0.9))), y: Math.min(0.9, Math.max(0.35, at.y + between(roll, -0.12, 0.12))) };
    const seen = between(roll, i ? 1100 : 1500, i ? 2300 : 2400);
    moves.push({ kind: 'seen', start: t, end: t += seen, from: at, to: drift });
    // Under he goes. Half the feints come up right at somebody's toes.
    const close = roll() < 0.55;
    const lane = close ? (roll() < 0.55 ? ME : Math.floor(roll() * 5)) : null;
    const to = last ? { x: target, y: 0 }
      : close ? { x: lane, y: 0.1 } : { x: between(roll, 0.3, 3.7), y: between(roll, 0.4, 0.85) };
    const under = last || close ? between(roll, 1300, 2700) : between(roll, 800, 1900);
    moves.push({ kind: 'under', start: t, end: t += under, from: drift, to, bend: between(roll, -1.2, 1.2) });
    at = to.y < 0.35 && !last ? { x: to.x, y: 0.12 } : to;
  }
  const bite = Math.round(t);
  // Friends lose their nerve at one dive or another. Whoever he bites was still in.
  const dark = moves.filter((m) => m.kind === 'under');
  const friends = FRIENDS.map((name, lane) => {
    if (lane === ME) return null;
    if (lane === target) return bite;
    const when = dark[Math.floor(roll() * dark.length)];
    return roll() < 0.2 ? bite + 1 : Math.round(when.start + between(roll, 250, Math.max(300, when.end - when.start - 150)));
  });
  return { moves, friends, target, bite };
}

/** A day's river: three dips. In one of them he is after somebody else. */
export function river(seed) {
  const roll = generator(`kumir ${seed}`);
  const safe = Math.floor(roll() * DIPS);
  return Array.from({ length: DIPS }, (_, i) => dip(roll, { dives: 1 + Math.floor(roll() * 3), mine: i !== safe }));
}

/** Where he is at `t` ms: across the five places (0 to 4), and how far off (1 the far bank, 0 your toes). */
export function where({ moves }, t) {
  const move = moves.find((m) => t < m.end) || moves.at(-1);
  const u = Math.min(1, Math.max(0, (t - move.start) / (move.end - move.start)));
  const x = move.from.x + (move.to.x - move.from.x) * (move.kind === 'under' ? u ** 1.5 : u) + (move.bend || 0) * Math.sin(Math.PI * u) * (1 - u);
  return { kind: move.kind, u, x: Math.min(4.1, Math.max(-0.1, x)), y: move.from.y + (move.to.y - move.from.y) * u, age: t - move.start };
}

/** Mud stirred up by standing in a dip until `t` ms. */
export function mudAt({ moves }, t) {
  return moves.reduce((sum, m) => sum + Math.max(0, Math.min(t, m.end) - m.start) * (m.kind === 'under' ? UNDER : 1), 0) / 1000;
}

/** How a dip went for someone who took their feet out at `out` ms (null: never). */
export function judge(one, out) {
  const stayed = out === null || out > one.bite + GRACE;
  const caught = stayed && one.target === ME;
  const full = mudAt(one, one.bite);
  return { caught, stayed, mud: caught ? 0 : mudAt(one, stayed ? one.bite : out), full };
}

/** Play a day's dips again from when the feet came out of the water. The score is a percentage of his river. */
export function replay(seed, outs) {
  const dips = river(seed).slice(0, outs.length).map((one, i) => judge(one, outs[i]));
  const full = river(seed).reduce((sum, one) => sum + mudAt(one, one.bite), 0);
  return { over: outs.length === DIPS, dips, score: Math.round((100 * dips.reduce((sum, d) => sum + d.mud, 0)) / full), outOf: 100 };
}
