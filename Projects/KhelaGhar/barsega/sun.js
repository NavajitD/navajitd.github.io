/** How high the sun stands, in degrees, at a time in ms. Good to about a degree. */
export function sunHeight(utc, latitude, longitude) {
  const rad = Math.PI / 180;
  const days = utc / 86400000 - 10957.5;
  const g = (357.529 + 0.98560028 * days) * rad;
  const l = (280.459 + 0.98564736 * days + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const e = 23.439 * rad;
  const declination = Math.asin(Math.sin(e) * Math.sin(l));
  const ascension = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
  const sidereal = (280.46061837 + 360.98564736629 * days + longitude) * rad;
  const hour = sidereal - ascension;
  return Math.asin(Math.sin(latitude * rad) * Math.sin(declination) + Math.cos(latitude * rad) * Math.cos(declination) * Math.cos(hour)) / rad;
}
