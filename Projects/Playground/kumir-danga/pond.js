/* Kumir Danga: the picture. Flat colour and thick black line, after the scroll
 * painters of Bengal. You stand on a red floor and look down at your own feet.
 * Everything is drawn on a sheet 390 wide and up to 470 high. On a short screen
 * the pond is shallower (`cut`), but all of it is still there.
 */

export const W = 390;
export const FULL = 470;
const BANK = 60;
let H = FULL;
let SHORE = FULL - 104;
const INK = '#17120E';
const RICE = '#FBF3E2';
const SKINS = ['#8A5A3C', '#B5774A', '#C98B5B', '#9A6240', '#A9704A'];

const laneX = (lane) => 39 + lane * 78;
const depthY = (y) => SHORE - 34 - (SHORE - BANK - 58) * y;
const size = (y) => 1.12 - 0.74 * y;

let c;

const shape = (d, fill, line = 2.6, stroke = INK) => {
  const path = typeof d === 'string' ? new Path2D(d) : d;
  if (fill) { c.fillStyle = fill; c.fill(path); }
  if (line) { c.strokeStyle = stroke; c.lineWidth = line; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(path); }
};
const dot = (x, y, r, fill, line = 0) => {
  const path = new Path2D();
  path.arc(x, y, r, 0, 7);
  shape(path, fill, line);
};
const at = (x, y, s, turn, draw) => {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(s, Math.abs(s));
  draw();
  c.restore();
};
const words = (text, x, y, px, fill, edge, weight = 700) => {
  c.font = `${weight} ${px}px Atma, 'Atma Beng', 'Kohinoor Bangla', sans-serif`;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  if (edge) { c.strokeStyle = edge; c.lineWidth = px / 5; c.strokeText(text, x, y); }
  c.fillStyle = fill;
  c.fillText(text, x, y);
};

/* ── The river ──────────────────────────────────────────────────────────── */

function farBank() {
  c.fillStyle = '#F4E2B8';
  c.fillRect(0, 0, W, BANK);
  dot(318, 24, 13, '#D8452B', 2.4);
  shape(`M-5 ${BANK}V47Q60 38 130 45T270 43 395 46V${BANK}Z`, '#C98A2E');
  for (const [x, s] of [[34, 1], [92, 0.8], [222, 0.9], [366, 1.05]]) {
    at(x, 48, s, 0, () => {
      shape('M0 2Q3 -14 -1 -27', null, 4);
      shape('M-1 -27Q-14 -36 -23 -24 -12 -28 -1 -26 -15 -24 -17 -12 -8 -22 0 -25 -3 -16 1 -9 6 -18 1 -26 14 -22 17 -11 18 -24 1 -28 14 -30 21 -26 14 -39 -1 -27Z', '#2F6B3A', 2);
    });
  }
  at(156, 49, 1, 0, () => {
    shape('M-22 2V-14H22V2Z', '#E7C98B', 2.2);
    shape('M-29 -12Q0 -40 29 -12 0 -20 -29 -12Z', '#8E5A2A', 2.2);
    shape('M-5 2V-9H5V2Z', INK, 0);
  });
}

function waves(time, dark, light) {
  for (let row = 0, y = BANK + 12; y < SHORE + 20; row++, y += 11 + row * 1.7) {
    const w = 15 + row * 2.3;
    const shift = (((time / 1000) * (row % 2 ? 7 : -5)) % (w * 2)) - w * 2;
    const path = new Path2D();
    for (let x = shift; x < W + w * 2; x += w * 2) {
      path.moveTo(x, y);
      path.quadraticCurveTo(x + w / 2, y - w * 0.42, x + w, y);
      path.quadraticCurveTo(x + w * 1.5, y + w * 0.3, x + w * 2, y);
    }
    shape(path, null, 1.3 + row * 0.13, row % 3 === 1 ? light : dark);
  }
}

/** Mud from the shore up. `level` is how much of the river, 0 to 1. */
function mudEdge(level, time, wobble) {
  const y = SHORE + 6 - (SHORE + 4 - BANK) * level;
  const path = new Path2D();
  path.moveTo(-10, SHORE + 30);
  path.lineTo(-10, y);
  for (let x = -10; x < W + 40; x += 34) {
    const lift = 9 + 4 * Math.sin(time / 420 + x * 1.7 + wobble);
    path.bezierCurveTo(x + 4, y - lift, x + 28, y - lift, x + 34, y + 2 * Math.sin(time / 600 + x));
  }
  path.lineTo(W + 40, SHORE + 30);
  path.closePath();
  return path;
}

function river(time, banked, fresh) {
  c.save();
  c.beginPath();
  c.rect(0, BANK, W, SHORE - BANK + 12);
  c.clip();
  c.fillStyle = '#2F8576';
  c.fillRect(0, BANK, W, H);
  waves(time, '#1F6357', '#86C9AA');
  if (fresh > banked) {
    const path = mudEdge(fresh, time, 2);
    c.save();
    c.clip(path);
    c.fillStyle = '#B9803F';
    c.fillRect(0, BANK, W, H);
    waves(time, '#9A6730', '#D9A866');
    c.restore();
    shape(path, null, 2.2, '#7A4E20');
  }
  if (banked > 0) {
    const path = mudEdge(banked, time, 0);
    c.save();
    c.clip(path);
    c.fillStyle = '#8C5A2A';
    c.fillRect(0, BANK, W, H);
    waves(time, '#6E4319', '#B07A40');
    c.restore();
    shape(path, null, 2.4, '#5A3512');
  }
  c.restore();
  shape(`M-5 ${BANK}Q100 ${BANK + 4} 200 ${BANK}T395 ${BANK + 1}`, null, 2.6);
}

function lily(x, y, s, time) {
  at(x, y + Math.sin(time / 900 + x) * 1.5, s, 0, () => {
    shape('M-24 4Q-22 -8 0 -8 22 -8 24 4 20 13 0 13L4 4 -7 12Q-22 11 -24 4Z', '#3F7E3B', 2.2);
    shape('M0 -2Q-14 -4 -15 -16 -8 -14 -6 -9 -8 -20 0 -26 8 -20 6 -9 8 -14 15 -16 14 -4 0 -2Z', '#D93A5E', 2.2);
    shape('M-6 -9Q-4 -4 0 -2 4 -4 6 -9', null, 1.6);
  });
}

/* ── Him ────────────────────────────────────────────────────────────────── */

/** Head on, coming at you. `up` is how far he is out of the water, 0 to 1. */
function crocodile(x, y, s, up, { look = 0, glum = false, back = true } = {}) {
  if (up <= 0) return;
  c.save();
  c.globalAlpha = Math.min(1, up * 1.6);
  at(x, y + (1 - up) * 14 * s, s * (0.75 + up * 0.25), 0, () => {
    shape('M-52 20Q0 44 52 20 64 8 40 6 0 -2 -40 6 -64 8 -52 20Z', 'rgba(23, 60, 52, 0.55)', 0);
    if (back) for (const [ry, rs] of [[-74, 0.5], [-58, 0.7], [-41, 0.95]]) at(0, ry, rs, 0, () => shape('M-26 10Q-24 -10 -15 -2 -11 -20 0 -8 11 -20 15 -2 24 -10 26 10Z', '#4E8237'));
    shape('M-31 -14Q-34 -36 -18 -36 -8 -36 -6 -26 0 -30 6 -26 8 -36 18 -36 34 -36 31 -14 30 4 22 22 18 36 0 37 -18 36 -22 22 -30 4 -31 -14Z', '#629A41');
    shape('M-12 -14Q0 -8 12 -14M-10 -4Q0 2 10 -4M-9 6Q0 12 9 6', null, 1.8, '#345F2A');
    dot(-6, 26, 2.6, INK);
    dot(6, 26, 2.6, INK);
    shape('M-24 14 -28 24 -20 20 -19 31 -12 26M24 14 28 24 20 20 19 31 12 26', RICE, 1.8);
    for (const side of [-1, 1]) {
      shape(`M${side * 18 - 11} -25Q${side * 18} -37 ${side * 18 + 11} -25 ${side * 18} -13 ${side * 18 - 11} -25Z`, '#F9D44B', 2.4);
      c.fillStyle = INK;
      c.beginPath();
      c.ellipse(side * 18 + look * 4, -25 + (glum ? 3 : 0), 2.6, 5.4, 0, 0, 7);
      c.fill();
      if (glum) shape(`M${side * 30} -30L${side * 8} -36`, null, 3);
    }
  });
  c.restore();
}

function bubbles(one, t, where) {
  for (let i = 0; i < 9; i++) {
    const past = t - i * 75;
    const p = where(one, past);
    if (p.kind !== 'under' || p.u < 0.02) break;
    const s = size(p.y);
    const wander = Math.sin(past / 37 + i * 2.1) * 9 * s;
    c.globalAlpha = 1 - i / 10;
    dot(laneX(p.x) + wander, depthY(p.y) - i * 1.5 * s, (6.2 - i * 0.45) * s, 'rgba(251, 243, 226, 0.5)', 0);
    c.strokeStyle = RICE;
    c.lineWidth = 1.7;
    c.beginPath();
    c.arc(laneX(p.x) + wander, depthY(p.y) - i * 1.5 * s, (6.2 - i * 0.45) * s, 0, 7);
    c.stroke();
  }
  c.globalAlpha = 1;
}

/** Up out of the water with his mouth open, and shut again. `age` in ms since the bite. */
function jaws(lane, age, still) {
  const shut = Math.min(1, age / 130);
  const sink = Math.max(0, Math.min(1, (age - 1150) / 500));
  if (sink >= 1) return;
  const gap = 78 * (1 - shut) ** 1.5 + 5;
  const shake = still ? 0 : Math.max(0, 1 - age / 600) * 5 * Math.sin(age / 18);
  const teeth = (y, down) => Array.from({ length: 7 }, (_, i) => `${i ? 'L' : 'M'}${-54 + i * 18} ${y}L${-45 + i * 18} ${y + down * 19}`).join('') + `L54 ${y}`;
  at(laneX(lane) + shake, SHORE + 6 + sink * 60, 1.12, 0, () => {
    c.globalAlpha = 1 - sink;
    shape(`M-60 ${-gap}V${gap}H60V${-gap}Z`, '#8E1717', 0);
    shape(teeth(-gap, 1), RICE, 2.4);
    shape(teeth(gap, -1), RICE, 2.4);
    shape(`M-62 ${-gap + 1}Q-70 ${-gap - 34} -44 ${-gap - 52} -36 ${-gap - 72} -20 ${-gap - 56} 0 ${-gap - 64} 20 ${-gap - 56} 36 ${-gap - 72} 44 ${-gap - 52} 70 ${-gap - 34} 62 ${-gap + 1}Z`, '#629A41', 3);
    for (const side of [-1, 1]) {
      shape(`M${side * 30 - 14} ${-gap - 47}Q${side * 30} ${-gap - 62} ${side * 30 + 14} ${-gap - 47} ${side * 30} ${-gap - 32} ${side * 30 - 14} ${-gap - 47}Z`, '#F9D44B', 2.6);
      dot(side * 30, -gap - 46, 4.5, INK);
      dot(side * 10, -gap - 16, 3.4, INK);
    }
    shape(`M-62 ${gap - 1}Q-62 ${gap + 34} 0 ${gap + 38} 62 ${gap + 34} 62 ${gap - 1}Z`, '#4E8237', 3);
    c.globalAlpha = 1;
  });
}

/* ── Feet ───────────────────────────────────────────────────────────────── */

const FOOT = new Path2D('M-7 23Q-10 10 -9 0 -12 -9 -10 -16 0 -19 9 -11 12 -2 9 8 8 19 6 23 0 28 -7 23Z');
const TOES = [[-7, -20.5, 4.7], [-0.5, -20.5, 3.4], [4, -17.8, 3.1], [7.6, -14.4, 2.8], [10.3, -10.2, 2.5]];

function foot(lane, side, mine, croc) {
  const skin = croc ? '#629A41' : SKINS[lane];
  shape(`M-7 14Q-8 40 -9 110H9Q8 40 7 14Z`, skin, 2.6);
  shape(FOOT, skin, 2.6);
  if (croc) {
    for (const x of [-8, 0, 8]) shape(`M${x - 4} -15L${x} -30 ${x + 4} -15Z`, RICE, 2.2);
    shape('M-5 -4Q0 0 5 -4M-5 5Q0 9 5 5', null, 1.6, '#345F2A');
    return;
  }
  for (const [x, y, r] of TOES) dot(x, y, r, mine ? '#D3202A' : skin, 2.2);
  if (!mine) return;
  // Alta: red round the edge of the foot, and a flower on top.
  c.save();
  c.clip(FOOT);
  shape(FOOT, null, 9, '#D3202A');
  c.restore();
  shape(FOOT, null, 2.6);
  dot(0, 0, 3.4, '#D3202A');
  for (let i = 0; i < 6; i++) dot(Math.cos(i * 1.047) * 6.2, Math.sin(i * 1.047) * 6.2, 1.2, '#D3202A');
  shape('M-9 29Q0 34 9 29', null, 5.5);
  shape('M-9 29Q0 34 9 29', null, 2.8, '#F2B632');
}

/** A pair of feet. `wet` is 0 on the step and 1 in the river. */
function feet(lane, wet, { mine = false, croc = false, time = 0 } = {}) {
  const s = mine ? 1.2 : 0.98;
  const y = SHORE + 58 - wet * 68;
  const x = laneX(lane);
  const pair = () => {
    for (const side of [-1, 1]) at(x + side * 14 * s, y + (side > 0 ? 2 : 0), s * side, 0, () => foot(lane, side, mine, croc));
  };
  // Below the edge of the step they stand in the water, and you see them through it.
  for (const [top, height, alpha] of [[BANK, SHORE + 6 - BANK, 1 - 0.38 * wet], [SHORE + 6, H, 1]]) {
    c.save();
    c.beginPath();
    c.rect(x - 60, top, 120, height);
    c.clip();
    c.globalAlpha = alpha;
    pair();
    c.restore();
  }
  if (wet <= 0.05) return;
  c.globalAlpha = wet;
  for (const k of [0, 1]) {
    const r = ((time / 900 + k / 2 + lane * 0.21) % 1);
    c.globalAlpha = wet * (1 - r) * 0.9;
    c.strokeStyle = RICE;
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(x, y - 6, 26 * s + r * 16, 24 + r * 13, 0, Math.PI * 1.04, Math.PI * 1.96);
    c.stroke();
  }
  c.globalAlpha = 1;
}

function step() {
  c.fillStyle = '#A32A1C';
  c.fillRect(0, SHORE + 6, W, H);
  c.fillStyle = '#7E1D13';
  c.fillRect(0, SHORE + 6, W, 9);
  shape(`M-5 ${SHORE + 6}H395`, null, 3);
  // Alpona, painted in rice paste
  for (let x = 0; x <= W; x += 78) {
    shape(`M${x - 26} ${SHORE + 34}Q${x - 13} ${SHORE + 20} ${x} ${SHORE + 34} ${x + 13} ${SHORE + 20} ${x + 26} ${SHORE + 34}`, null, 2.6, RICE);
    dot(x, SHORE + 25, 2.6, RICE);
    for (const k of [-1, 1]) dot(x + k * 13, SHORE + 35, 1.9, RICE);
  }
}

/* ── The whole picture ──────────────────────────────────────────────────── */

/** state: { time, dip, t, where, banked, fresh, wet[5], crocs, names, bite, bitten, still, end, cut } */
export function paint(context, scale, state) {
  c = context;
  H = FULL - (state.cut || 0);
  SHORE = H - 104;
  const down = (share) => BANK + (SHORE - BANK) * share;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, W, H);
  const { time, dip, t, bite } = state;
  farBank();
  river(time, state.banked, state.fresh);
  lily(34, down(0.17), 0.62, time);
  lily(352, down(0.26), 0.75, time);
  lily(20, down(0.54), 0.95, time);

  if (state.end) {
    const clean = state.banked <= 0;
    const big = 2.3 * Math.min(1, (SHORE - BANK) / 300);
    crocodile(195, down(0.6), big, 1, { glum: !clean, back: false });
    words(clean ? 'আহা!' : 'ঘোলা জল খা!', 195, down(0.21), 42, RICE, INK);
  } else if (dip && !(bite >= 0)) {
    const p = state.where(dip, t);
    if (p.kind === 'under') {
      if (p.y < 0.42) {
        c.globalAlpha = Math.min(0.5, (0.42 - p.y) * 1.6);
        c.fillStyle = '#10362F';
        c.beginPath();
        c.ellipse(laneX(p.x), depthY(p.y) + 8, 44 * size(p.y), 25 * size(p.y), 0, 0, 7);
        c.fill();
        c.globalAlpha = 1;
      }
      bubbles(dip, t, state.where);
    }
    const up = p.kind === 'seen' ? Math.min(1, p.age / 170) : Math.max(0, 1 - p.age / 260);
    const spot = p.kind === 'seen' ? p : state.where(dip, t - p.age - 1);
    crocodile(laneX(spot.x), depthY(spot.y), size(spot.y), t < 200 && p.kind === 'seen' ? 1 : up, { look: (2 - spot.x) / 2 });
  } else if (!dip) {
    crocodile(laneX(state.idle?.x ?? 2.6), depthY(0.62), size(0.62), 1, { look: Math.sin(time / 1300) });
  }

  step();
  state.wet.forEach((wet, lane) => {
    if (bite >= 0 && dip.target === lane && state.bitten) return;
    if (lane !== 2) feet(lane, wet, { croc: state.crocs.has(lane), time });
  });
  if (!(bite >= 0 && dip.target === 2 && state.bitten)) feet(2, state.wet[2], { mine: true, time });
  state.names.forEach((name, lane) => words(name, laneX(lane), H - 9, 15, RICE, '#A32A1C', 600));

  if (bite >= 0) {
    jaws(dip.target, bite, state.still);
    if (bite < 1500) {
      const pop = Math.min(1, bite / 160);
      const x = Math.min(W - 92, Math.max(92, laneX(dip.target)));
      at(x, down(0.5), 0.6 + 0.4 * pop, -0.09, () => words(state.bitten ? 'খপ!' : 'ফসকে গেল!', 0, 0, state.bitten ? 92 : 52, state.bitten ? '#F9D44B' : RICE, INK));
    }
  }
}
