// ============================================================
// Shared pieces: seeded noise, baked textures, and the GLSL that
// makes everything look like it sits in the same water.
// ============================================================
import * as T from "./vendor/three.js";

export const PERIOD = 128;      // the reef repeats every 128 units, so the fish can swim forever
export const SURFACE = 0;       // height of the water surface
export const SUN = new T.Vector3(-0.44, 0.82, 0.34).normalize();

export const SKY_SUN = new T.Vector3(0.18, 0.165, -0.97).normalize(); // the sun over the sea, low enough to light up the ripples, for the scene above water
export const WATERISH = 0, SKY = 1;                                 // the two places light can come from
export const SAND = -22.5;                                          // the flat street of the reef market
export const LAMP = { every: 8.5, y: SAND + 7.6, z: -1.1 };         // its lanterns: spacing, height, distance from you

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function rng(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// value noise that repeats every `px` cells in x and `py` in y
export function vnoise(x, y, px, py, s = 1) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = (n, p) => ((n % p) + p) % p;
  const x0 = w(xi, px), x1 = w(xi + 1, px), y0 = w(yi, py), y1 = w(yi + 1, py);
  return lerp(lerp(hash(x0, y0, s), hash(x1, y0, s), u), lerp(hash(x0, y1, s), hash(x1, y1, s), u), v);
}

// Slopes of the noise above, ready to use as surface bumps.
// R, G: slope of the soft noise. B, A: slope of the round cells.
export function slopeTexture(noise) {
  const n = noise.image.width, src = noise.image.data, out = new Uint8Array(n * n * 4), at = (i, j, c) => src[(((j + n) % n) * n + ((i + n) % n)) * 4 + c];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = (j * n + i) * 4, s = (c, g) => { out[k + c] = clamp(127.5 + (at(i + 1, j, c / 2 ? 2 : 0) - at(i - 1, j, c / 2 ? 2 : 0)) * g, 0, 255); out[k + c + 1] = clamp(127.5 + (at(i, j + 1, c / 2 ? 2 : 0) - at(i, j - 1, c / 2 ? 2 : 0)) * g, 0, 255); };
    s(0, 7); s(2, 2);
  }
  return dataTexture(out, n);
}

// Wind ripples: 90 small sharp-crested waves, mostly rolling the same way. The tile repeats.
// R, G: how steep the water is. B, A: the same squared, so ripples too small to see still spread the sunlight.
export function rippleTexture(n = 512) {
  const r = rng(31), waves = [], m = n - 1, steep = new Float32Array(n); let power = 0;
  for (let i = 0; i < 90; i++) {
    const f = 2.5 * Math.pow(18, r()), a = Math.PI / 2 + (r() + r() + r() - 1.5) * 1.15, kx = Math.round(Math.cos(a) * f), ky = Math.round(Math.sin(a) * f), k = Math.hypot(kx, ky); if (!k) continue;
    const s = 1 / Math.pow(k, 0.12); waves.push([kx, ky, (r() * n) | 0, (s * kx) / k, (s * ky) / k]); power += s * s;
  }
  for (let i = 0; i < n; i++) { const x = (i / n) * Math.PI * 2; steep[i] = Math.cos(x) * Math.exp(1.1 * (Math.sin(x) - 1)); }
  const g = (0.30 / RIPPLE) / Math.sqrt(power * steep.reduce((v, x) => v + x * x, 0) / n), out = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let x = 0, y = 0; for (let q = 0; q < waves.length; q++) { const w = waves[q], v = steep[(w[0] * i + w[1] * j + w[2]) & m]; x += v * w[3]; y += v * w[4]; }
    x = clamp(x * g, -1, 1); y = clamp(y * g, -1, 1); const k = (j * n + i) * 4; out[k] = 127.5 + x * 127.5; out[k + 1] = 127.5 + y * 127.5; out[k + 2] = 255 * x * x; out[k + 3] = 255 * y * y;
  }
  const t = dataTexture(out, n); t.anisotropy = 6; return t;
}
export const RIPPLE = 0.9;      // the steepest slope the tile can hold

function dataTexture(data, n) {
  const t = new T.DataTexture(data, n, n, T.RGBAFormat, T.UnsignedByteType);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// R, G: soft cloudy noise. B: round cells (coral polyps, spots). A: fine grain.
export function noiseTexture(n = 256) {
  const out = new Uint8Array(n * n * 4), cells = 24;
  const fbm = (x, y, f, s) => { let a = 0.5, v = 0; for (let o = 0; o < 4; o++) { v += a * vnoise(x * f, y * f, f, f, s + o); f *= 2; a *= 0.5; } return v / 0.9375; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n, y = j / n, cx = x * cells, cy = y * cells, k = (j * n + i) * 4;
    let d = 9;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const gx = Math.floor(cx) + a, gy = Math.floor(cy) + b, wx = (gx + cells) % cells, wy = (gy + cells) % cells;
      d = Math.min(d, Math.hypot(gx + 0.15 + 0.7 * hash(wx, wy, 41) - cx, gy + 0.15 + 0.7 * hash(wx, wy, 42) - cy));
    }
    out[k] = 255 * fbm(x, y, 4, 3); out[k + 1] = 255 * fbm(x, y, 6, 17);
    out[k + 2] = 255 * clamp(d); out[k + 3] = 255 * vnoise(x * 64, y * 64, 64, 64, 77);
  }
  return dataTexture(out, n);
}

// Real caustics: bend a grid of light rays through a wavy surface and count where they land.
export function causticTexture(n = 512) {
  const r = rng(12), waves = [];
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2, f = 2 + r() * 7, kx = Math.round(Math.cos(a) * f), ky = Math.round(Math.sin(a) * f), k = Math.hypot(kx, ky);
    if (k) waves.push([kx, ky, (r() * n) | 0, 1 / Math.pow(k, 0.75)]);
  }
  const sin = new Float32Array(n); for (let i = 0; i < n; i++) sin[i] = Math.sin((i / n) * Math.PI * 2);
  const acc = new Float32Array(n * n), m = n - 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let gx = 0, gy = 0;
    for (const [kx, ky, ph, a] of waves) { const s = sin[(kx * i + ky * j + ph) & m] * a; gx += s * kx; gy += s * ky; }
    const x = i + gx * 3.1, y = j + gy * 3.1, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    acc[(yi & m) * n + (xi & m)] += (1 - fx) * (1 - fy); acc[(yi & m) * n + ((xi + 1) & m)] += fx * (1 - fy);
    acc[((yi + 1) & m) * n + (xi & m)] += (1 - fx) * fy; acc[((yi + 1) & m) * n + ((xi + 1) & m)] += fx * fy;
  }
  const out = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let v = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) v += acc[((j + b) & m) * n + ((i + a) & m)] * (a && b ? 1 : a || b ? 2 : 4);
    const k = (j * n + i) * 4; out[k] = out[k + 1] = out[k + 2] = clamp((v / 16) * 0.3) * 255; out[k + 3] = 255;
  }
  return dataTexture(out, n);
}

// Uniforms every material shares. ocean.js updates them once per frame.
export const shared = {
  uT: { value: 0 }, uOff: { value: 0 }, uSun: { value: SUN.clone() }, uAir: { value: 0 }, uCaus: { value: null }, uNoise: { value: null }, uSlope: { value: null }, uRipple: { value: null },
  uMk: { value: [0, 0, 0, 0] },             // the reef market: where it is, 1 while it is there, how dark its street is
  uSea: { value: [0, 1, 2].map(() => new T.Vector3()) },   // the water's colour looking down, ahead and up (each page's world is in WORLDS)
  uDeep: { value: new T.Vector3(1, 0, 1) }, // how much sunlight is left, how strongly living things glow, strength of the sunbeams
  uTouch: { value: [0, 0, -1, 0] },         // where the cursor or finger points from the camera, and how much it counts
  uSwim: { value: new T.Vector3() },        // where the fish is: plants light up as it passes
  uBlob: { value: new Float32Array(16) },   // soft shadows on the sand under the crabs and the fish: x, z, size, strength
};

// Light worked out in Blender (blender/bake.py): five grey pictures stacked in one file. bake/market.webp has one
// pixel per point of the market's shapes, bake/floor.webp is its sand seen from above. uBaked turns 1 once they are in.
export const baked = { uLit: { value: null }, uFloor: { value: null }, uBaked: { value: 0 } };
export const BAKED = { points: 387918, w: 640, h: 607 };
export const BAKED_VERT = /* glsl */`
  uniform highp sampler2D uLit; uniform float uBaked; attribute float aBase; varying vec3 vGlow; varying vec2 vOpen;
  float litAt(ivec2 c, int k) { float v = texelFetch(uLit, c + ivec2(0, k * ${BAKED.h}), 0).r; return v * v; }
  void readLight() { vGlow = vec3(0.); vOpen = vec2(1.); if (uBaked < .5) return; int k = int(aBase + .5) + gl_VertexID; ivec2 c = ivec2(k % ${BAKED.w}, k / ${BAKED.w}); vGlow = vec3(litAt(c, 0), litAt(c, 1), litAt(c, 2)) * 4.; vOpen = vec2(litAt(c, 3), litAt(c, 4)); }`;
export const BAKED_FRAG = /* glsl */`
  uniform float uBaked; varying vec3 vGlow; varying vec2 vOpen;
  // the baked light knows the smooth shape; this adds the fine bumps back
  float bumps(vec3 n, vec3 n0, vec3 l) { return clamp(1. + (dot(n, l) - dot(n0, l)) * 1.3, .15, 2.2); }`;
// Wind ripples: adds their slopes to s and, in v, how rough the water is below what the picture can show.
export const RIPPLES = /* glsl */`
  uniform sampler2D uRipple;
  void ripples(vec2 q, float size, float turn, vec2 drift, float amp, inout vec2 s, inout vec2 v) {
    float c = cos(turn), k = sin(turn); mat2 m = mat2(c, k, -k, c); vec4 t = texture2D(uRipple, m * q / size + drift * uT / size, .9);      // a little soft on purpose: ripples finer than a pixel would flicker
    vec2 g = (t.rg * 2. - 1.) * ${RIPPLE.toFixed(2)};
    s += (g * m) * amp; v += max(t.ba * ${(RIPPLE * RIPPLE).toFixed(3)} - g * g, 0.) * amp * amp; }`;
export const WATER = /* glsl */`
  uniform float uT, uOff, uAir; uniform vec4 uMk, uTouch; uniform vec3 uSun, uSea[3], uDeep, uSwim; uniform sampler2D uCaus, uNoise;
  // colour of open water when you look in direction d
  vec3 waterColor(vec3 d, float camY) {
    vec3 c = mix(uSea[1], uSea[0], smoothstep(.10, -.42, d.y));
    c = mix(c, uSea[2], smoothstep(.0, .55, d.y));
    float s = max(dot(d, uSun), 0.);
    return (c + uSea[2] * vec3(1.6, 1.1, 1.05) * uDeep.z * (pow(s, 5.) * .28 + pow(s, 28.) * .5)) * mix(vec3(1.), vec3(.42, .40, .58), uMk.z);
  }
  // a bright day: pale haze at the horizon, deep blue overhead, sunlit white clouds
  float cloud(vec2 q) { return texture2D(uNoise, q * .8).r * .60 + (1. - texture2D(uNoise, q * .55 + .3).b) * .16 + (1. - texture2D(uNoise, q * 1.3 + .1).b) * .10 + (1. - texture2D(uNoise, q * 3.1 + .5).b) * .06 + .05; }
  vec3 skyColor(vec3 d) {
    float y = max(d.y, 0.), s = max(dot(d, uSun), 0.);
    vec3 c = mix(vec3(.24, .50, .66), vec3(.045, .24, .56), smoothstep(0., .22, y)); c = mix(c, vec3(.012, .085, .34), smoothstep(.16, .75, y));
    // heaped clouds: more of them low down, bright on top, blue-grey underneath
    vec2 q = vec2(atan(d.x, -d.z) * .62 + uT * .0008, y * 1.15); float n = cloud(q), up = cloud(q + vec2(.004, .030)), cl = smoothstep(.505, .565, n - max(y - .12, 0.) * .32) * smoothstep(.0, .035, y);
    c = mix(c, mix(vec3(.46, .62, .80), vec3(1.85, 1.90, 1.88), clamp(.70 + (n - up) * 6.5, 0., 1.)) * (.80 + .5 * pow(s, 8.)), cl * mix(.55, .95, smoothstep(.02, .12, y)));
    return c + vec3(.78, .86, .82) * (pow(s, 16.) * .10 + pow(s, 140.) * .50) + vec3(8., 7.6, 6.6) * smoothstep(.99945, .99962, s);
  }
  // the same sky as rough water mirrors it: no sun disc and no crisp cloud edges, which would only flicker on the ripples
  vec3 skySoft(vec3 d) {
    float y = max(d.y, 0.), s = max(dot(d, uSun), 0.); vec3 c = mix(vec3(.24, .50, .66), vec3(.045, .24, .56), smoothstep(0., .22, y)); c = mix(c, vec3(.012, .085, .34), smoothstep(.16, .75, y));
    float n = textureLod(uNoise, vec2(atan(d.x, -d.z) * .62 + uT * .0008, y * 1.15), 3.).r; c = mix(c, vec3(.62, .74, .80), smoothstep(.40, .68, n) * smoothstep(.0, .10, y) * smoothstep(.75, .25, y) * .60);
    return c + vec3(.78, .86, .82) * (pow(s, 16.) * .16 + pow(s, 60.) * .22); }
  vec3 surround(vec3 d) { return uAir < .5 ? waterColor(d, cameraPosition.y) : skyColor(d); }
  // light pattern cast by the surface, moving with the waves
  float caustics(vec3 p, float lod) {
    if (uAir > .5) return .32;
    vec2 q = p.xz + uSun.xz / uSun.y * (${SURFACE.toFixed(1)} - p.y); q.x -= uOff;
    float a = textureLod(uCaus, q / 8. + vec2(.021, .013) * uT, lod).r;
    float b = textureLod(uCaus, q.yx / 9.85 - vec2(.017, .024) * uT, lod).r;
    return min(a, b) * 2.6 + a * b * 3.2;
  }
  // red light is lost first, then everything fades into the water colour
  vec3 inWater(vec3 c, vec3 p) {
    vec3 v = p - cameraPosition; float d = length(v);
    if (uAir > .5) return mix(c, vec3(.26, .52, .68), 1. - exp(-d * .004));
    c *= exp(-d * vec3(.028, .008, .006));
    return mix(waterColor(v / d, cameraPosition.y), c, exp(-pow(d * .030, 1.5)));
  }
  float down(vec3 p) { return uAir > .5 ? 1. : exp(p.y * .020) * (1. - .50 * uMk.z) * uDeep.x; } // sunlight left at this depth
  // living light: a slow pulse, brighter where you point and where the fish swims past
  float alive(vec3 p) {
    vec3 v = p - cameraPosition, f = p - uSwim; float t = dot(v, uTouch.xyz), r = length(v - uTouch.xyz * t) / (.6 + .10 * t);
    return uDeep.y * (.55 + .30 * sin(uT * .9 + p.x * .35 - uOff * .35 + p.z * .5) + 3.6 * exp(-r * r) * uTouch.w * step(0., t) + 1.1 * exp(-dot(f, f) * .16)); }
  // 1 on the market's street, 0 out on the reef
  float market(vec2 p) { float x = p.x - uMk.x; return uMk.y * smoothstep(15., 11., x) * smoothstep(-102., -97., x) * smoothstep(-13., -9., p.y) * smoothstep(34., 26., p.y); }
  // warm light from the two nearest lanterns
  vec3 lamps(vec3 p, vec3 n, float wrap) {
    if (uMk.y < .01 || uAir > .5) return vec3(0.); float x = p.x - uMk.x - LX, k = floor(x / LE), s = 0.;
    for (int i = 0; i < 2; i++) { float c = clamp(k + float(i), -12., 0.); vec3 l = vec3(c * LE - x, LY - p.y, LZ - p.z); float d = dot(l, l); s += max(mix(dot(n, l) / sqrt(d + .01), 1., .22 + wrap * .4), 0.) / (1. + d * .085); }
    return vec3(1.40, .74, .32) * s * uMk.y * uMk.z; }
  vec3 lampShine(vec3 p, vec3 r, float gloss) { if (uMk.z < .01 || uAir > .5) return vec3(0.); float x = p.x - uMk.x - LX; vec3 l = normalize(vec3(clamp(floor(x / LE + .5), -12., 0.) * LE - x, LY - p.y, LZ - p.z)); return vec3(1.9, 1.15, .55) * pow(max(dot(l, r), 0.), gloss * .35) * uMk.z; }
`.replaceAll("LX", (LAMP.every * 1.5).toFixed(2)).replaceAll("LE", LAMP.every.toFixed(2)).replaceAll("LY", `(${LAMP.y.toFixed(2)})`).replaceAll("LZ", `(${LAMP.z.toFixed(2)})`);
