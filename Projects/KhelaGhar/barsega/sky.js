/* Barsega: the sky, painted from the weather record.
 *
 * Three sheets of cloud hang over your head at their own heights, each covering
 * as much of the sky as the record says: low heaps, middle ripples, high wisps.
 * The sun stands where it stood. A graphics card paints it; without one the page
 * keeps a plain gradient, and the numbers under the sky still tell you enough.
 */

const SHADER = `
precision highp float;
uniform vec2 size;
uniform float time, low, mid, high, sun, damp, rain, seed, wind, night;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21) + seed); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p) {
  float sum = 0.0, part = 0.5;
  for (int i = 0; i < 5; i++) { sum += part * noise(p); p = p * 2.03 + 17.3; part *= 0.5; }
  return sum / 0.97;
}
// How much noise must pass for this share of the sky to be cloud.
float bar(float share) { return mix(0.76, 0.24, pow(share, 0.85)); }
// Broad flat strokes, like poster paint.
float steps(float v, float n) { float x = v * n; return (floor(x) + smoothstep(0.3, 0.7, fract(x))) / n; }

void main() {
  vec2 uv = gl_FragCoord.xy / size;
  float y = uv.y;
  float up = clamp(sun / 90.0, -0.2, 1.0);
  float day = smoothstep(-0.08, 0.12, up);
  float dusk = smoothstep(0.34, 0.03, abs(up - 0.03));

  vec3 zenith = mix(vec3(0.05, 0.08, 0.19), mix(vec3(0.20, 0.47, 0.78), vec3(0.13, 0.42, 0.80), up), day);
  vec3 rim = mix(vec3(0.11, 0.15, 0.27), mix(vec3(0.70, 0.86, 0.92), vec3(0.62, 0.83, 0.93), up), day);
  rim = mix(rim, vec3(0.99, 0.66, 0.36), dusk * 0.85 * (0.35 + 0.65 * day));
  zenith = mix(zenith, vec3(0.36, 0.44, 0.66), dusk * 0.4 * day);
  rim = mix(rim, vec3(0.86, 0.86, 0.82) * (0.25 + 0.75 * day), damp * damp * 0.45);
  vec3 col = mix(rim, zenith, steps(pow(y, 0.72), 9.0));

  // The sun, or at night the moon
  vec2 at = vec2(0.70, mix(0.10, 0.90, clamp(sun / 75.0, 0.0, 1.0)));
  if (sun < 0.0) at = vec2(0.72, 0.76);
  float away = length((uv - at) * vec2(size.x / size.y, 1.0));
  vec3 lamp = mix(vec3(0.95, 0.95, 0.84), mix(vec3(1.0, 0.70, 0.30), vec3(1.0, 0.97, 0.82), smoothstep(4.0, 34.0, sun)), day);
  col += lamp * 0.30 * exp(-away * 5.5) * (0.35 + 0.65 * day);
  col = mix(col, lamp, smoothstep(0.052, 0.046, away));

  // Where this line of sight meets a sheet of cloud
  vec3 ray = normalize(vec3((uv.x - 0.5) * size.x / size.y * 1.15, y * 1.02 + 0.045, 0.82));
  vec2 sheet = ray.xz / ray.y;
  float far = smoothstep(0.02, 0.16, y);
  float drift = time * (0.010 + wind * 0.0011);
  vec2 toSun = normalize(vec2(at.x - 0.5, 0.6)) * 0.16;
  float gloom = clamp(low * 0.75 + mid * 0.35, 0.0, 1.0) * smoothstep(0.45, 1.0, damp) ;
  vec3 lit = mix(vec3(0.24, 0.28, 0.42), mix(vec3(1.0, 0.80, 0.62), vec3(1.0, 0.99, 0.95), smoothstep(3.0, 28.0, sun)), day);
  vec3 shade = mix(vec3(0.09, 0.11, 0.20), mix(vec3(0.60, 0.66, 0.74), vec3(0.27, 0.31, 0.38), gloom), day);

  if (high > 0.02) {
    vec2 p = sheet * vec2(0.42, 1.7) + vec2(drift * 0.5, 0.0);
    p += noise(sheet * 0.8) * 0.7;
    float d = cloud(p + 40.0);
    float a = smoothstep(bar(high) - 0.06, bar(high) + 0.20, d);
    col = mix(col, mix(lit, col, 0.18), steps(a, 4.0) * 0.72 * mix(0.55, 1.0, far));
  }
  if (mid > 0.02) {
    vec2 p = sheet * vec2(1.25, 1.55) + vec2(drift, 3.7);
    float d = cloud(p + 11.0) * 0.72 + noise(p * 4.2) * 0.28;
    float a = smoothstep(bar(mid) - 0.015, bar(mid) + 0.045, d);
    float l = clamp((d - (cloud(p + 11.0 + toSun) * 0.72 + noise((p + toSun) * 4.2) * 0.28)) * 5.0 + 0.62, 0.0, 1.0);
    col = mix(col, mix(mix(shade, lit, 0.42), lit, steps(l, 4.0)), a * 0.90);
  }
  if (low > 0.02) {
    vec2 p = sheet * 0.80 + vec2(drift * 1.9, 0.0);
    float d = cloud(p);
    float a = smoothstep(bar(low) - 0.012, bar(low) + 0.035, d);
    float thick = smoothstep(bar(low), bar(low) + 0.26, d);
    float l = clamp((d - cloud(p + toSun)) * 4.6 + 0.66 - thick * (0.30 + 0.45 * gloom), 0.0, 1.0);
    col = mix(col, mix(shade, mix(lit, shade, gloom * 0.35), steps(l, 5.0)), a);
  }
  // Haze over the roofs; everything darkens while it rains
  col = mix(col, rim * mix(1.0, 0.72, gloom), (1.0 - smoothstep(0.0, 0.17, y)) * 0.55);
  col = mix(col, vec3(0.34, 0.39, 0.45) * (0.3 + 0.7 * day), rain * 0.42);
  gl_FragColor = vec4(col, 1.0);
}`;

const NAMES = ['size', 'time', 'low', 'mid', 'high', 'sun', 'damp', 'rain', 'seed', 'wind'];

/** A painter for one canvas: call it with a sky and a time. Null when the browser can't. */
export function painter(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, 'attribute vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }'], [gl.FRAGMENT_SHADER, SHADER]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(program, 'at'));
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'at'), 2, gl.FLOAT, false, 0, 0);
  const slot = Object.fromEntries(NAMES.map((name) => [name, gl.getUniformLocation(program, name)]));

  const dot = new Uint8Array(4);
  let sharp = 1; // fewer dots on a device that needs long for a picture
  let painted = 0;

  return (sky) => {
    const box = canvas.getBoundingClientRect();
    const scale = Math.min(1.5, devicePixelRatio || 1) * sharp;
    const width = Math.round(box.width * scale);
    const height = Math.round(box.height * scale);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    gl.viewport(0, 0, width, height);
    gl.uniform2f(slot.size, width, height);
    for (const name of NAMES.slice(1)) gl.uniform1f(slot[name], sky[name] || 0);
    const from = performance.now();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (painted > 3) return;
    // Wait for the first few pictures to see how long one takes. The very first also
    // prepares the painter, so it does not count. Clouds are soft: fewer dots hardly show.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
    const took = performance.now() - from;
    if (painted && took > 20) sharp = Math.max(0.35, sharp * Math.sqrt(20 / took));
    painted += 1;
  };
}

/** What the painter needs, from a line of the record. */
export function paints({ low, mid, high, sun, damp, wind, place = '', date = '' }) {
  const seed = [...`${place}${date}`].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 997, 7) / 997;
  return { low: low / 100, mid: mid / 100, high: high / 100, sun, damp: damp / 100, wind, rain: 0, seed };
}
