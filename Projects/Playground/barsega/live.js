/* Barsega: your own sky. Any place on Earth, as it is now, from Open-Meteo.com.
 * Nothing is asked of it until the player looks for a place.
 */

import { sunHeight } from '/Projects/Playground/barsega/sun.js?v=e2f5b418';

const HOUR = 3600;
const WET = 1;

const ask = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error(response.status);
  return response.json();
};

export async function places(name) {
  const { results = [] } = await ask(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=${encodeURIComponent(name)}`);
  return results.map((r) => ({
    place: r.name,
    country: r.country || '',
    where: [...new Set([r.admin1, r.country])].filter((x) => x && x !== r.name).join(', '),
    lat: r.latitude,
    lon: r.longitude,
  }));
}

/** The sky there now, in the shape the daily skies have, and the three whole hours the call is about. */
export async function skyNow({ place, country, lat, lon }) {
  const now = Math.floor(Date.now() / 1000);
  const data = await ask(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=auto&timeformat=unixtime&past_days=1&forecast_days=1`
    + '&current=temperature_2m,relative_humidity_2m,cloud_cover_low,cloud_cover_mid,cloud_cover_high,wind_speed_10m,pressure_msl&hourly=pressure_msl');
  const c = data.current;
  const then = data.hourly.time.findLastIndex((t) => t <= now - 3 * HOUR);
  const from = Math.ceil(now / HOUR) * HOUR;
  return {
    place, country, lat, lon,
    offset: data.utc_offset_seconds,
    at: now, from, until: from + 3 * HOUR,
    heat: Math.round(c.temperature_2m),
    damp: Math.round(c.relative_humidity_2m),
    low: c.cloud_cover_low, mid: c.cloud_cover_mid, high: c.cloud_cover_high,
    wind: Math.round(c.wind_speed_10m),
    falling: Math.round((c.pressure_msl - (data.hourly.pressure_msl[then] ?? c.pressure_msl)) * 10) / 10,
    sun: sunHeight(now * 1000, lat, lon),
  };
}

/** What fell between two times, in mm; null until the record has it. */
export async function fallen({ lat, lon, from, until }) {
  if (Date.now() / 1000 < until + 600) return null;
  const days = Math.min(90, Math.ceil((Date.now() / 1000 - from) / 86400) + 1);
  const { hourly } = await ask(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timeformat=unixtime&past_days=${days}&forecast_days=1&hourly=precipitation`);
  // Each figure is what fell in the hour before it.
  const hours = hourly.time.flatMap((t, i) => (t > from && t <= until ? [hourly.precipitation[i]] : []));
  if (hours.length < 3 || hours.some((mm) => mm === null)) return null;
  const fell = Math.round(hours.reduce((a, b) => a + b, 0) * 10) / 10;
  return { fell, wet: fell >= WET };
}
