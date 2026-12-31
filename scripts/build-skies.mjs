// Builds the skies for Barsega (Projects/Playground/barsega/skies.js): real
// afternoons and mornings from all over the world, and whether it rained in the
// three hours that followed. Run it by hand to get a new set; the site never does.
//
//   node scripts/build-skies.mjs [cache folder]
//
// Weather: ERA5 and ECMWF records through Open-Meteo (CC BY 4.0).

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sunHeight } from '../Projects/Playground/barsega/sun.js';

const cache = process.argv[2];
const OUT = new URL('../Projects/Playground/barsega/skies.js', import.meta.url);

const PLACES = {
  IN: 'Cherrapunjee,Mumbai,Kolkata,Chennai,Bengaluru,Delhi,Jaipur,Jaisalmer,Leh,Kochi,Thiruvananthapuram,Guwahati,Shillong,Agartala,Imphal,Kohima,Aizawl,Gangtok,Darjeeling,Siliguri,Patna,Gaya,Varanasi,Lucknow,Bhopal,Indore,Nagpur,Pune,Mahabaleshwar,Panaji,Mangaluru,Hubballi,Hyderabad,Vijayawada,Visakhapatnam,Puri,Bhubaneswar,Ranchi,Raipur,Ahmedabad,Bhuj,Srinagar,Shimla,Manali,Dehradun,Port Blair,Madurai,Kodaikanal,Rameswaram,Amritsar',
  BD: 'Dhaka,Sylhet,Chittagong', NP: 'Kathmandu,Pokhara', BT: 'Thimphu', LK: 'Colombo,Kandy', MV: 'Male', PK: 'Karachi,Lahore', AF: 'Kabul',
  MM: 'Yangon', TH: 'Bangkok,Chiang Mai', VN: 'Hanoi,Ho Chi Minh City', KH: 'Phnom Penh', MY: 'Kuala Lumpur', SG: 'Singapore', ID: 'Jakarta,Denpasar', PH: 'Manila',
  HK: 'Hong Kong', TW: 'Taipei', JP: 'Tokyo,Kyoto', KR: 'Seoul', CN: 'Beijing', UZ: 'Tashkent', IR: 'Tehran', AE: 'Dubai', OM: 'Salalah', EG: 'Cairo',
  ET: 'Addis Ababa', KE: 'Nairobi', UG: 'Kampala', RW: 'Kigali', NG: 'Lagos', GH: 'Accra', SN: 'Dakar', CM: 'Douala', CD: 'Kinshasa', ZA: 'Cape Town', MG: 'Antananarivo', MU: 'Port Louis',
  GB: 'London', IE: 'Dublin', NO: 'Bergen', IS: 'Reykjavik', FR: 'Paris', PT: 'Lisbon', IT: 'Rome', TR: 'Istanbul', GR: 'Athens',
  US: 'New York,Miami,New Orleans,Seattle,Hilo', CA: 'Vancouver', MX: 'Mexico City', CU: 'Havana', CO: 'Bogota,Quibdo', EC: 'Quito', PE: 'Lima', BR: 'Manaus,Rio de Janeiro', AR: 'Buenos Aires,Ushuaia',
  WS: 'Apia', FJ: 'Suva', NZ: 'Auckland,Wellington', AU: 'Sydney,Darwin,Cairns', PG: 'Port Moresby',
};
const HOURLY = ['temperature_2m', 'relative_humidity_2m', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'wind_speed_10m', 'pressure_msl', 'precipitation'];
// How the site spells names the place search knows differently.
const SPELLED = { Cherrapunjee: 'Cherrapunji', Male: 'Malé', Bogota: 'Bogotá', Quibdo: 'Quibdó' };
const WET = 1; // mm in three hours that soak a shirt

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function get(name, url) {
  const file = cache && join(cache, `${name.replace(/[^\w-]+/g, '_')}.json`);
  if (file) {
    try { return JSON.parse(await readFile(file, 'utf8')); } catch { /* not fetched yet */ }
  }
  for (let attempt = 1; ; attempt++) {
    await wait(attempt === 1 ? 250 : 20000);
    try {
      const response = await fetch(url);
      const data = await response.json();
      if (!response.ok) throw new Error(data.reason || response.status);
      if (file) { await mkdir(cache, { recursive: true }); await writeFile(file, JSON.stringify(data)); }
      return data;
    } catch (error) {
      if (attempt === 4) throw new Error(`${name}: ${error.message}`, { cause: error });
    }
  }
}

function generator(seed) {
  let a = [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ── Every daytime moment that was dry when the washing went out ─────────── */

const moments = [];
for (const [code, names] of Object.entries(PLACES)) {
  for (const name of names.split(',')) {
    const found = await get(`place-${code}-${name}`, `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&countryCode=${code}&count=10&format=json`);
    const place = (found.results || []).filter((r) => r.country_code === code).sort((a, b) => (b.population || 0) - (a.population || 0))[0];
    if (!place) { console.warn('not found:', name, code); continue; }
    const roll = generator(name);
    for (let season = 0; season < 4; season++) {
      const from = new Date(Date.UTC(2023 + Math.floor(roll() * 3), 0, 1 + season * 91 + Math.floor(roll() * 70)));
      const to = new Date(+from + 13 * 86400000);
      const day = (d) => d.toISOString().slice(0, 10);
      const weather = await get(`sky-${code}-${name}-${season}`, 'https://archive-api.open-meteo.com/v1/archive'
        + `?latitude=${place.latitude}&longitude=${place.longitude}&start_date=${day(from)}&end_date=${day(to)}&hourly=${HOURLY}&timezone=auto`);
      const [heat, damp, low, mid, high, wind, pressure, rain] = HOURLY.map((key) => weather.hourly[key]);
      weather.hourly.time.forEach((time, i) => {
        const hour = Number(time.slice(11, 13));
        if (![7, 10, 13, 16].includes(hour) || i < 3 || rain[i + 3] == null || heat[i] < 4 || rain[i] > 0) return;
        const hours = [rain[i + 1], rain[i + 2], rain[i + 3]];
        const total = hours.reduce((a, b) => a + b, 0);
        if (total > 0 && total < WET) return;
        const sun = sunHeight(Date.parse(`${time}:00Z`) - weather.utc_offset_seconds * 1000, place.latitude, place.longitude);
        if (sun < 3) return;
        const falling = pressure[i] - pressure[i - 3];
        moments.push({
          wet: total >= WET, features: [1, low[i] / 100, mid[i] / 100, high[i] / 100, damp[i] / 100, (damp[i] / 100) ** 2, falling / 3, heat[i] / 30, hour >= 13 ? 1 : 0],
          place: name, country: place.country, india: code === 'IN',
          row: [SPELLED[name] || name, code === 'HK' || code === 'SG' ? '' : place.country, time.slice(0, 10), hour,
            Math.round(heat[i]), Math.round(damp[i]), Math.round(low[i]), Math.round(mid[i]), Math.round(high[i]), Math.round(wind[i]), Math.round(falling * 10) / 10, Math.round(sun), ...hours.map((mm) => Math.round(mm * 10) / 10)],
        });
      });
    }
  }
}
const wet = moments.filter((m) => m.wet).length;
console.log(`${moments.length} moments, rain followed ${wet} of them`);

/* ── How far a careful reader could get: a plain logistic fit ────────────── */

const weights = new Array(moments[0].features.length).fill(0);
const roll = generator('fit');
const chance = (m) => 1 / (1 + Math.exp(-m.features.reduce((sum, x, i) => sum + x * weights[i], 0)));
const lift = (moments.length - wet) / wet; // count wet and dry alike
for (let step = 0; step < 1500000; step++) {
  const m = moments[Math.floor(roll() * moments.length)];
  const error = ((m.wet ? 1 : 0) - chance(m)) * (m.wet ? Math.min(lift, 8) : 1);
  const rate = 0.02 / (1 + step / 300000);
  m.features.forEach((x, i) => { weights[i] += rate * error * x; });
}
for (const m of moments) m.chance = chance(m);

/* ── Up to four skies a place: neither obvious nor hopeless ──────────────── */

const chosen = [];
for (const all of Map.groupBy(moments, (m) => m.place).values()) {
  for (const isWet of [true, false, true, false]) {
    // Four skies in five go the way they look; the fifth surprises you.
    const surprise = roll() < 0.2;
    const wanted = isWet !== surprise ? 0.8 : 0.3;
    const near = all.filter((m) => m.wet === isWet && !m.used && m.chance > 0.1 && m.chance < 0.95)
      .sort((x, y) => Math.abs(x.chance - wanted) - Math.abs(y.chance - wanted));
    if (!near.length) continue;
    const pick = near[Math.floor(roll() * Math.min(4, near.length))];
    chosen.push(pick);
    // The next sky of this place comes from another spell of weather.
    for (const m of all) if (Math.abs(Date.parse(m.row[2]) - Date.parse(pick.row[2])) < 5 * 86400000) m.used = true;
  }
}
const fair = chosen.filter((m) => (m.chance > 0.5) === m.wet).length / chosen.length;

/* ── Days of five: one to four of them wet, no place twice, India in each ── */

for (let i = chosen.length - 1; i > 0; i--) {
  const j = Math.floor(roll() * (i + 1));
  [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
}
const left = [...chosen];
const days = [];
while (left.length >= 5) {
  const day = [];
  const wet = 1 + Math.floor(roll() * 4);
  const take = (test) => {
    const i = left.findIndex((m) => test(m) && !day.some((d) => d.place === m.place));
    if (i >= 0) day.push(left.splice(i, 1)[0]);
  };
  take((m) => m.india);
  while (day.length < 5) {
    const before = day.length;
    take((m) => m.wet === (day.filter((d) => d.wet).length < wet) && (!m.india || day.filter((d) => d.india).length < 2));
    if (day.length === before) take(() => true);
    if (day.length === before) break;
  }
  if (day.length < 5) break;
  if (!day.some((m) => m.wet) || day.every((m) => m.wet)) continue;
  for (let i = 4; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [day[i], day[j]] = [day[j], day[i]]; }
  days.push(day);
}
// The first day opens on the wettest place there is.
days.sort((a, b) => b.some((m) => m.place === 'Cherrapunjee' && m.wet) - a.some((m) => m.place === 'Cherrapunjee' && m.wet));
const final = days.flat();
const mix = days.map((day) => day.filter((m) => m.wet).length);
console.log(`${final.length} skies from ${new Set(final.map((m) => m.place)).size} places make ${days.length} days, ${final.filter((m) => m.wet).length} wet, ${final.filter((m) => m.india).length} in India`);
console.log(`wet skies a day: ${[0, 1, 2, 3, 4, 5].map((n) => `${n}: ${mix.filter((x) => x === n).length}`).join(', ')}; a careful reader gets ${Math.round(fair * 100)}% right`);

await mkdir(new URL('.', OUT), { recursive: true });
await writeFile(OUT, `/* Barsega: the skies. Built by scripts/build-skies.mjs; don't edit by hand.
 *
 * Real moments from the weather record (ERA5 and ECMWF through Open-Meteo.com,
 * CC BY 4.0), each dry when it starts. In order: place, country, date, hour,
 * °C, humidity %, low, middle and high cloud %, wind km/h, pressure change over
 * the last three hours (hPa), height of the sun (degrees), and the rain that
 * fell in each of the next three hours (mm). Every five in a row are one day.
 */
export const SKIES = [
${final.map((m) => `  ${JSON.stringify(m.row)},`).join('\n')}
];
`);
