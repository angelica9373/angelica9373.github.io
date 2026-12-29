// ============================================================
// The AI sidekick on the Tools page: an octopus in a dive mask,
// with pixel eyes, holding up cards about the AI skills.
// Change the words on the cards in LINES. Tap it for a surprise.
// Its feet are at y = 0; about 2.5 tall and 4 wide with the cards.
// ============================================================
import * as T from "./vendor/three.js";
import { shared, WATER } from "./kit.js";
import { sculpt, geometry, ball, limb, blend } from "./sculpt.js";

const Obj = Object.getPrototypeOf(T.Mesh), { sin, cos, PI, max, min, abs, hypot } = Math;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

// the words on the little cards: [skill, while working, when done]
export const LINES = [
  ["Claude Skills", "Learning a new trick", "Trick learned"], ["Copilot Studio", "One agent per arm", "Still has arms free"], ["Classification", "Fish or not a fish?", "It's a boot"],
];

/* ---------- material: glossy skin, metal, shell and pixel screen ---------- */
const GLSL = `${WATER}
  float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float ns(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  vec3 room(vec3 d, float r) { // what shiny things mirror: water light above, lanterns to the left, the purple jars to the right
    vec3 c = mix(vec3(.03, .07, .10), vec3(.16, .50, .60), smoothstep(-.3, 1., d.y));
    c += vec3(1., .97, .88) * 3.4 * (1. - r * .7) * smoothstep(.90 - r * .5, .955 + r * .04, dot(d, normalize(vec3(-.38, .80, .52))));
    c += vec3(1., .62, .24) * 1.1 * smoothstep(.45, 1., dot(d, normalize(vec3(-.95, .1, .25)))) + vec3(.62, .30, 1.) * 1.2 * smoothstep(.45, 1., dot(d, normalize(vec3(.95, -.05, .15)))); return c; }
`;
const FACE = `uniform sampler2D uFace; const vec2 GRID = vec2(28., 14.);
  vec3 leds(vec2 u) { vec2 c = u * GRID, id = floor(c), f = abs(fract(c) - .5); vec3 on = texture2D(uFace, (id + .5) / GRID).rgb, g = vec3(0.); for (int i = 0; i < 8; i++) { float a = float(i) * .785; g += texture2D(uFace, u + vec2(cos(a), sin(a)) * 1.1 / GRID).rgb + texture2D(uFace, u + vec2(cos(a), sin(a)) * 2.2 / GRID).rgb * .5; }
    float in2 = step(0., u.x) * step(u.x, 1.) * step(0., u.y) * step(u.y, 1.), dotm = smoothstep(.47, .38, max(f.x, f.y)); return (on * on * dotm * 2.1 + g * g / 144. * .8 + vec3(.012, .03, .035) * dotm) * in2; }`;
// kind stored per point: 0 skin, 1 metal, 2 screen, 3 pearly shell, 4 rubber or plastic
function material(u, frag = "", opt = {}, vert = "") {
  return new T.ShaderMaterial({ side: T.DoubleSide, ...opt, uniforms: u,
    vertexShader: `attribute vec3 aC; attribute vec2 aK; varying vec3 vP, vN, vO, vC; varying vec2 vK, vU; void main() { vO = position; vC = aC; vK = aK; vU = uv; vec3 q = position, nn = normal; ${vert} vec4 p = modelMatrix * vec4(q, 1.); vP = p.xyz; vN = mat3(modelMatrix) * nn; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `precision highp float; ${GLSL} ${FACE} varying vec3 vP, vN, vO, vC; varying vec2 vK, vU; void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vP); if (dot(n, v) < 0.) n = -n; vec3 base = pow(vC, vec3(2.0)), alb = base, glow = vec3(0.); float rough = .38, spec = .05, sss = .35, ao = 1., alpha = 1.;
      if (vK.x > .5 && vK.x < 1.5) { rough = .16; spec = .75; sss = 0.; } else if (vK.x > 2.5 && vK.x < 3.5) { rough = .22; spec = .10; sss = .15; } else if (vK.x > 3.5) { rough = .34; spec = .05; sss = 0.; }
      ao = vK.y;
      ${frag}
      vec3 l = normalize(vec3(-.38, .80, .52)); float d = dot(n, l), wrap = max((d + sss) / (1. + sss), 0.), fr = pow(1. - max(dot(n, v), 0.), 5.);
      vec3 sky = mix(vec3(.13, .16, .20), vec3(.36, .62, .68), n.y * .5 + .5) * ao + vec3(1., .60, .30) * .42 * max(dot(n, normalize(vec3(-.95, .1, .35))), 0.) * ao + vec3(.60, .36, 1.) * .55 * max(dot(n, normalize(vec3(.95, -.1, .25))), 0.) * ao;
      vec3 col = alb * (sky + vec3(1.25, 1.16, .98) * wrap * mix(ao, 1., .5)); col += alb * alb * sss * .5 * pow(1. - max(dot(n, v), 0.), 2.) * vec3(1.2, .8, .8);
      col += room(reflect(-v, n), rough) * (mix(vec3(1.), alb, step(.5, spec)) * spec + (1. - rough) * .6 * fr) * mix(ao, 1., .3);
      col *= .80 + caustics(vP, 1.) * .30; col = mix(col * .82, inWater(col, vP), .4); gl_FragColor = vec4(col * .74 + glow * .62, alpha); }` });
}
const tagged = (m, paint) => { const c = [], k = [], uv = []; for (let i = 0; i < m.pos.length; i += 3) { const p = paint(m.pos[i], m.pos[i + 1], m.pos[i + 2], m.nor[i], m.nor[i + 1], m.nor[i + 2]); c.push(...p[0]); k.push(p[1], p[2] ?? 1); uv.push(0, 0); } m.c = c; m.k = k; m.uv = uv; return m; };
function join(list) { const o = { pos: [], nor: [], idx: [], c: [], k: [], uv: [] }; for (const m of list) { const b = o.pos.length / 3; for (const q of ["pos", "nor", "c", "k", "uv"]) for (const v of m[q]) o[q].push(v); for (const i of m.idx) o.idx.push(i + b); } return geometry(o, { aC: [o.c, 3], aK: [o.k, 2], uv: [o.uv, 2] }); }
const mesh = (g, m) => { const o = new T.Mesh(g, m); o.frustumCulled = false; return o; };
const paintAll = (c, k, ao = 1) => () => [c, k, ao];
const move = (m, x, y, z, s = 1) => { for (let i = 0; i < m.pos.length; i += 3) { m.pos[i] = m.pos[i] * s + x; m.pos[i + 1] = m.pos[i + 1] * s + y; m.pos[i + 2] = m.pos[i + 2] * s + z; } return m; };
/* ---------- a bendy tube whose path is set every frame ---------- */
class Tube {
  constructor(n, m, mat, color, kind = 0) {
    this.n = n; this.m = m; const c = (n + 1) * (m + 1), g = (this.g = new T.BufferGeometry()); this.p = new Float32Array(c * 3); this.o = new Float32Array(c * 3);
    const uv = [], col = [], k = [], idx = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { uv.push(i / n, j / m); col.push(...(typeof color === "function" ? color(i / n, j / m) : color)); k.push(kind, 1); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = i * (m + 1) + j; idx.push(q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1); }
    g.setAttribute("position", (this.ap = new T.BufferAttribute(this.p, 3))); g.setAttribute("normal", (this.an = new T.BufferAttribute(this.o, 3))); g.setAttribute("uv", new T.BufferAttribute(new Float32Array(uv), 2)); g.setAttribute("aC", new T.BufferAttribute(new Float32Array(col), 3)); g.setAttribute("aK", new T.BufferAttribute(new Float32Array(k), 2)); g.setIndex(idx); this.mesh = mesh(g, mat);
  }
  // at(t) gives [x, y, z]; ref is the side that faces away from the suckers
  set(at, rad, ref = [0, 1, 0]) {
    const { n, m, p, o } = this, P = []; for (let i = 0; i <= n; i++) P.push(at(i / n)); let R = ref, w = 0;
    for (let i = 0; i <= n; i++) { const a = P[max(i - 1, 0)], b = P[min(i + 1, n)]; let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...t) || 1; t = t.map((v) => v / l); let d = R[0] * t[0] + R[1] * t[1] + R[2] * t[2], u = [R[0] - t[0] * d, R[1] - t[1] * d, R[2] - t[2] * d]; l = hypot(...u) || 1; u = u.map((v) => v / l); R = u; const s = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], r = rad(i / n);
      for (let j = 0; j <= m; j++, w += 3) { const a2 = (j / m) * PI * 2, c = cos(a2), e = sin(a2); for (let q = 0; q < 3; q++) { const v = u[q] * c + s[q] * e; o[w + q] = v; p[w + q] = P[i][q] + v * r; } } }
    this.ap.needsUpdate = this.an.needsUpdate = true;
  }
}
const spline = (P) => (t) => { const n = P.length - 1, x = min(t * n, n - 1e-6), i = x | 0, f = x - i, a = P[max(i - 1, 0)], b = P[i], c = P[i + 1], d = P[min(i + 2, n)]; return [0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * f + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * f * f + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * f * f * f)); };

/* ---------- pixel eyes ---------- */
const EYES = {
  open: ["0110", "1111", "1111", "1111", "1111", "0110"], blink: ["0000", "0000", "0000", "1111", "0000", "0000"],
  happy: ["001100", "011110", "110011", "100001"], heart: ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"],
};
class Face {
  constructor(tint) { this.d = new Uint8Array(28 * 14 * 4); this.t = new T.DataTexture(this.d, 28, 14, T.RGBAFormat, T.UnsignedByteType); this.t.magFilter = this.t.minFilter = T.LinearFilter; this.tint = tint; this.key = ""; }
  draw(eye, lx, ly, mouth) {
    const key = [eye, lx, ly, mouth].join(); if (key === this.key) return; this.key = key; this.d.fill(0);
    const put = (x, y, c) => { if (x >= 0 && x < 28 && y >= 0 && y < 14) { const i = ((13 - y) * 28 + x) * 4; this.d.set([...c, 255], i); } }, c = eye === "heart" ? [255, 70, 110] : this.tint, e = EYES[eye] || EYES.open;
    if (eye === "load") for (let i = 0; i < 3; i++) { const up = i === mouth ? 1 : 0; for (const [x, y] of [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]]) put(7 + i * 5 + x, 6 - up * 2 + y, c.map((v) => v * (up ? 1 : 0.6))); }
    else { for (const s of [-1, 1]) e.forEach((row, y) => [...row].forEach((b, x) => { const w = row.length; if (b === "1") put(14 + s * 6 + (s < 0 ? x : w - 1 - x) - (w >> 1) + (s < 0 ? 0 : w % 2 ? 0 : 0) + lx, 6 - (e.length >> 1) + y + ly, c); }));
      const M = { smile: [[-2, 0], [-1, 1], [0, 1], [1, 1], [2, 0]], o: [[0, 0], [-1, 1], [1, 1], [0, 2]], flat: [[-1, 1], [0, 1], [1, 1]] }[mouth]; if (M) for (const [x, y] of M) put(14 + x + (lx >> 1), 10 + y, c); }
    this.t.needsUpdate = true;
  }
}

/* ---------- the little cards ---------- */
const CW = 1.36, CH = 0.74;
class Card {
  constructor(u, ink) {
    this.c = document.createElement("canvas"); this.c.width = 680; this.c.height = 370; this.t = new T.CanvasTexture(this.c); this.t.generateMipmaps = true; this.t.minFilter = T.LinearMipmapLinearFilter; this.t.anisotropy = 8; this.ink = ink; this.key = "";
    const g = new T.PlaneGeometry(CW, CH, 12, 6), n = g.attributes.position.count; for (let i = 0; i < n; i++) { const x = g.attributes.position.getX(i); g.attributes.position.setZ(i, 0.05 * cos(x * 1.9)); }
    this.mesh = mesh(g, new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, uniforms: { ...shared, uArt: { value: this.t } }, vertexShader: `varying vec2 vU; varying vec3 vN, vP; void main() { vU = uv; vN = mat3(modelMatrix) * normal; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: `precision highp float; ${WATER} uniform sampler2D uArt; varying vec2 vU; varying vec3 vN, vP; void main() { vec2 q = abs(vU - .5) * vec2(${CW}, ${CH}) - vec2(${CW / 2 - 0.13}, ${CH / 2 - 0.13}); float d = length(max(q, 0.)) - .13, a = smoothstep(.004, -.004, d); if (a < .02) discard; vec3 c = texture2D(uArt, gl_FrontFacing ? vU : vec2(1. - vU.x, vU.y), -.6).rgb; c *= .90 + .10 * dot(normalize(vN), normalize(vec3(-.3, .6, .7))); c = c * c * .92; gl_FragColor = vec4(mix(c, inWater(c, vP), .3), a); }` }));
    this.mesh.renderOrder = 4;
  }
  show(line, done, p) {
    const step = done ? 99 : (p * 24) | 0, key = line[0] + done + step; if (key === this.key) return; this.key = key;
    const g = this.c.getContext("2d"), W = 680, H = 370, fit = (s, w, px, max) => { g.font = `${w} ${px}px Archivo, system-ui, sans-serif`; const k = Math.min(1, max / g.measureText(s).width); g.font = `${w} ${px * k}px Archivo, system-ui, sans-serif`; };
    g.fillStyle = "#fff6e2"; g.fillRect(0, 0, W, H); g.textBaseline = "alphabetic"; g.fillStyle = this.ink; fit(line[0], 800, 70, 590); g.fillText(line[0], 46, 104);
    g.fillStyle = "#2c2a26"; fit(done ? line[2] : line[1], 600, 62, 590); g.fillText(done ? line[2] : line[1], 46, 202);
    if (done) { g.fillStyle = "#12805a"; g.beginPath(); g.arc(78, 286, 34, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 10; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(62, 287); g.lineTo(74, 299); g.lineTo(95, 273); g.stroke(); g.fillStyle = "#12805a"; fit("Done", 750, 52, 300); g.fillText("Done", 128, 304); }
    else { g.fillStyle = "#e5d7b6"; g.beginPath(); g.roundRect(46, 268, 588, 34, 17); g.fill(); g.fillStyle = this.ink; g.beginPath(); g.roundRect(46, 268, 40 + 548 * p, 34, 17); g.fill(); }
    this.t.needsUpdate = true;
  }
}

/* ---------- the octopus ---------- */
function body(u, root) {
    const skin = [0.93, 0.25, 0.17], pale = [1.0, 0.68, 0.54], brass = [0.95, 0.62, 0.22], rubber = [0.035, 0.05, 0.065];
    const M = [0, 1.10, 0.50], box = (x, y, z, a, b, c, r) => { const X = max(abs(x) - a + r, 0), Y = max(abs(y) - b + r, 0), Z = max(abs(z) - c + r, 0); return hypot(X, Y, Z) - r; };
    const head = (x, y, z) => { let d = ball(x, y, z, 0, 1.72, -0.10, 0.80, 0.74, 0.74); d = blend(d, ball(x, y, z, 0, 1.08, 0.0, 0.62, 0.46, 0.56), 0.42); d = blend(d, ball(x, y, z, 0, 0.55, 0, 0.56, 0.30, 0.50), 0.3); const s = abs(y - 1.12 - max(-z, 0) * 0.15) - 0.075; return s < 0 && y < 1.5 ? d - 0.022 * smooth(0, 0.03, -s) : d; };
    const mask = (x, y, z) => box(x - M[0], y - M[1], z - M[2] + x * x * 0.32, 0.60, 0.38, 0.20, 0.17);
    const H = tagged(sculpt(head, [-0.95, 0.2, -0.95], [0.95, 2.55, 0.8], 0.042), (x, y, z) => { const s = abs(y - 1.12 - max(-z, 0) * 0.15); if (s < 0.075) return [rubber, 4, 1]; return [mix3(skin, pale, smooth(0.95, 0.35, y) * 0.55), 0, 0.45 + 0.55 * smooth(0.3, 0.9, y)]; });
    const K = tagged(sculpt(mask, [-0.7, 0.62, 0.02], [0.7, 1.58, 0.82], 0.028), (x, y, z) => { const qx = abs(x) / 0.60, qy = abs(y - M[1]) / 0.38, e = (qx ** 5 + qy ** 5) ** 0.2; return [e > 0.80 || z < 0.40 + 0 * x ? brass : rubber, e < 0.80 ? 2 : 1, 1]; });
    const frag = `if (vK.x < .5) { float m = ns(vO * 5.) * .6 + ns(vO * 13.) * .4; alb *= .72 + .55 * m; float sp = smoothstep(.70, .78, ns(vO * 6.3 + 9.)); alb = mix(alb, vec3(1., .42, .16), sp * .7 * smoothstep(1.2, 1.7, vO.y)); n = normalize(n + (vec3(ns(vO * 24.), ns(vO * 24. + 7.), ns(vO * 24. + 13.)) - .5) * .14); }
      vec2 f = (vO.xy - vec2(0., ${M[1]})) / vec2(.60, .38); float e = pow(pow(abs(f.x), 5.) + pow(abs(f.y), 5.), .2);
      if (vK.x > .5 && vK.x < 2.5 && vN.z > -.2 && vO.z > .3) { float scr = smoothstep(.83, .80, e); if (scr > .5) { alb = vec3(.012, .022, .028); rough = .08; spec = .05; sss = 0.; glow = leds(vec2(f.x, f.y) / 1.5 + .5); } else { alb = vec3(.95, .62, .22); rough = .2; spec = .8; alb *= mix(1., .45, smoothstep(.045, .0, abs(e - .83))); } }`;
    root.add(mesh(join([H, K]), material(u, frag)));
    // a snorkel, for an animal that breathes water
    const pipe = new Tube(26, 12, material(u), (t) => (t > 0.86 ? [1.0, 0.36, 0.05] : [0.06, 0.32, 0.42]), 4); pipe.set(spline([[0.50, 0.98, 0.52], [0.74, 0.96, 0.34], [0.86, 1.25, 0.06], [0.90, 1.8, -0.06], [0.93, 2.34, -0.10], [0.93, 2.5, -0.10]]), (t) => (t > 0.997 ? 0.001 : t > 0.86 ? 0.092 : 0.066), [0, 0, 1]); root.add(pipe.mesh);
    const arm = `float un = cos(vU.y * 6.2832), m = ns(vO * 6.) * .6 + ns(vO * 15.) * .4; alb *= .72 + .55 * m; alb = mix(alb, vec3(1., .70, .56), smoothstep(-.35, -.75, un)); { vec2 s = vec2(vU.x * 19., (vU.y - .5) * 9.); s.y -= sign(s.y) * .62; s.x += step(0., vU.y - .5) * .5; vec2 q = fract(s * vec2(1., 1.)) - .5; q.y = s.y; float r = length(vec2(q.x, q.y * .9)); float on = smoothstep(.0, -.3, un) * smoothstep(1., .86, vU.x); alb = mix(alb, vec3(1., .86, .76), smoothstep(.42, .34, r) * on); alb = mix(alb, vec3(.62, .16, .16), smoothstep(.22, .12, r) * on); }`;
    const am = material(u, arm), arms = Array.from({ length: 8 }, () => { const t = new Tube(38, 14, am, skin); root.add(t.mesh); return t; }), rad = (t) => 0.165 * (1 - t) ** 0.8 + 0.028;
    const rest = [[-0.55, 0.9], [0.55, 0.9], [-1.15, 0.45], [1.15, 0.45], [-2.2, 0.5], [2.2, 0.5]];
    let wave = 0, ink = 0;   // update() says whether it is squirting ink right now
    return { tint: [96, 246, 214], ink: "#a3230f", places: [[-1.27, 1.42, 0.42, 0.10], [1.34, 1.06, 0.56, -0.10]], poke() { wave = 1; ink = 1; },
      update(t, dt, s) {
        wave = max(0, wave - dt * 0.55); const bob = sin(t * 1.7) * 0.02;
        rest.forEach(([a, len], i) => { const w = i < 2 ? 0.75 : 1, tap = i === 1 ? max(0, sin(t * 5.2)) * 0.10 * s.work : 0; arms[i].set((k) => { const r = 0.34 + 1.02 * w * k, th = a + sin(t * 1.1 + i * 1.7 + k * 3) * 0.16 * k, curl = smooth(0.55, 1, k), c2 = curl * 4.6 + sin(t * 1.3 + i) * 0.35 * curl, x = sin(th) * r, z = cos(th) * r * 0.72; return [x - sin(th) * 0.16 * (1 - cos(c2)) * curl * 1.2, 0.09 + 0.46 * smooth(0.42, 0, k) + 0.24 * curl * (1 - cos(c2)) * 0.5 + tap * smooth(0.4, 1, k), z + 0.05 * sin(c2) * curl]; }, rad); });
        for (const [i, sd] of [[6, -1], [7, 1]]) { const [cx, cy, cz] = s.at[i - 6], lift = wave * 0.35 * abs(sin(t * 9)); arms[i].set(spline([[sd * 0.38, 0.52, 0.10], [sd * 0.78, 0.36, 0.34], [cx + sd * -0.06, cy - 0.78 + lift * 0.3, cz - 0.04], [cx + sd * 0.10, cy - 0.55, cz + 0.02], [cx + sd * 0.12, cy - 0.38, cz + 0.15], [cx + sd * 0.06, cy - 0.31, cz + 0.17]]), rad, [sd * 0.2, 0, 1]); }
        root.scale.set(1 + bob * 0.5, 1 - bob, 1 + bob * 0.5); s.cardUp = wave; return ink > 0 && (ink -= dt * 1.4) > 0; } };
}

// its counter: driftwood with the AI sign on the front, standing on the sand (legs is how tall)
const TOP = { w: 3.1, d: 1.9, h: 0.5, z: 0.1 };
function counter(legs) {
  const c = document.createElement("canvas"); c.width = 1200; c.height = 200; const art = new T.CanvasTexture(c), g = c.getContext("2d"); art.generateMipmaps = true; art.minFilter = T.LinearMipmapLinearFilter; art.anisotropy = 8;
  const paint = () => { g.fillStyle = "#5b3722"; g.fillRect(0, 0, 1200, 200); for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${i % 2 ? "30,14,6" : "170,112,70"},.24)`; g.lineWidth = 1 + (i % 4); const y = (i * 37) % 200; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(400, y + 14 * sin(i), 800, y - 14 * cos(i), 1200, y + 6); g.stroke(); } g.fillStyle = "#ffe9bd"; g.font = "800 140px Archivo, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("AI", 600, 108); art.needsUpdate = true; }; paint(); document.fonts?.load('800 100px "Archivo"').then(paint, () => {});
  const wood = (uvs, tone) => new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...shared, uA: { value: art } }, vertexShader: `varying vec2 vU; varying vec3 vP; void main() { vU = uv; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `precision highp float; ${WATER} uniform sampler2D uA; varying vec2 vU; varying vec3 vP; void main() { vec3 a = texture2D(uA, ${uvs}).rgb; a *= a * (.75 + .5 * texture2D(uNoise, vP.xy * .35 + vP.z * .2).r); vec3 c = a * ${tone}; gl_FragColor = vec4(mix(c, inWater(c, vP), .5), 1.); }` });
  const o = new Obj(), put = (w, h, m, x, y, z, rx = 0, ry = 0) => { const p = mesh(new T.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.set(rx, ry, 0); o.add(p); }, { w, d, h, z } = TOP, edge = wood("vec2(vU.x * .3, vU.y)", "vec3(.55, .6, .7)");
  put(w, h, wood("vU", "mix(vec3(.55, .5, .7), vec3(1.7, 1.6, 1.5), vU.y)"), 0, -h / 2, z + d / 2); put(w, d, wood("vec2(vU.x, .04 + vU.y * .2)", "(vec3(1.5, 1.6, 1.6) + caustics(vP, 1.) * 2.2)"), 0, 0, z, -PI / 2); for (const s of [-1, 1]) put(d, h, edge, (s * w) / 2, -h / 2, z, 0, PI / 2);
  const post = wood("vec2(vU.x * 2., .1 + .12 * abs(vU.y - .5))", "vec3(1.0, 1.0, 1.1) * mix(1., .35, vU.x) * (.35 + .65 * abs(cos(vU.y * 6.283 - .7)))"); for (const [x, q] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const t = new Tube(6, 10, post, [1, 1, 1]); t.set((k) => [x * (w / 2 - 0.22) + 0.05 * sin(k * 5 + x), -h + 0.05 - k * (legs - h + 0.2), z + q * (d / 2 - 0.22)], (k) => 0.13 + 0.02 * sin(k * 9 + q), [0, 0, 1]); o.add(t.mesh); }
  return o;
}
// a puff of ink
class Ink {
  constructor(n = 26) {
    const g = new T.BufferGeometry(); this.a = new T.BufferAttribute(new Float32Array(n * 3).fill(-99), 3); this.b = new T.BufferAttribute(new Float32Array(n * 2), 2); g.setAttribute("position", this.a); g.setAttribute("aB", this.b); this.i = 0;
    this.q = Array.from({ length: n }, () => ({ p: [0, 0, 0], v: [0, 0], r: 0, life: 0 })); this.size = { value: 1 };
    this.mesh = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uS: this.size }, vertexShader: `attribute vec2 aB; uniform float uS; varying float vA; void main() { vA = aB.y; vec4 p = viewMatrix * modelMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = aB.x * uS / -p.z; }`, fragmentShader: `precision highp float; varying float vA; void main() { float r = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4(.010, .004, .022, smoothstep(1., 0., r) * .75 * vA); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  update(dt, on) {
    if (on && Math.random() < dt * 40) Object.assign(this.q[this.i++ % this.q.length], { p: [(Math.random() - 0.5) * 0.7, 0.5, 0.75], v: [(Math.random() - 0.5) * 2, 0.3 + Math.random() * 0.6], r: 0.25 + Math.random() * 0.4, life: 1 });
    this.q.forEach((b, i) => { if (b.life > 0) { b.life -= dt * 0.7; b.p[0] += b.v[0] * dt; b.p[1] += b.v[1] * dt; b.v[0] *= 1 - dt * 1.5; b.r += dt * 0.5; } this.a.array.set(b.p, i * 3); this.b.array.set([b.r, max(b.life, 0)], i * 2); }); this.a.needsUpdate = this.b.needsUpdate = true;
  }
}

export function buildOctopus(legs) {
  const group = new Obj(), root = new Obj(); group.add(root); const u = { ...shared, uFace: { value: null } }, me = body(u, root), face = new Face(me.tint); u.uFace.value = face.t;
  const lines = LINES, cards = me.places.map((p, i) => { const c = new Card(u, me.ink); group.add(c.mesh); c.clock = i ? 1.9 : 0; c.pop = 1; return c; });
  const shade = mesh(new T.PlaneGeometry(3.6, 1.7), new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: `varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }`, fragmentShader: `precision highp float; varying vec2 vU; void main() { float d = length(vU - .5) * 2.; gl_FragColor = vec4(.01, .03, .06, smoothstep(1., .15, d) * .72); }` })); shade.rotation.x = -PI / 2; shade.position.y = 0.012; shade.renderOrder = -1; group.add(shade);
  const ink = new Ink(); group.add(ink.mesh, counter(legs));
  const s = { work: 1, p: 0, at: me.places.map((p) => [...p]), lx: 0, ly: 0, cardUp: 0 }; let mood = "", moodT = 0, blink = 2, WORK = 3.4, DONE = 2.6;
  return { group, inkSize: ink.size, poke() { me.poke(); mood = "heart"; moodT = 1.5; },
    update(t, dt, look) {
      s.lx += (look.x - s.lx) * (1 - Math.exp(-dt * 6)); s.ly += (look.y - s.ly) * (1 - Math.exp(-dt * 6));
      cards.forEach((c, i) => { const was = c.clock % (WORK + DONE); c.clock += dt; const now = c.clock % (WORK + DONE), round = (c.clock / (WORK + DONE)) | 0; if (was < WORK && now >= WORK) { if (moodT <= 0) { mood = "happy"; moodT = 1; } } if (now < was) c.pop = 0; c.pop = min(1, c.pop + dt * 3.2);
        if (!i) { s.work = now < WORK ? 1 : 0; s.p = now / WORK; } c.show(lines[(round + i) % 3], now >= WORK, clamp(now / WORK));
        const [x, y, z, r] = me.places[i], k = 1 - (1 - c.pop) ** 3; s.at[i] = [x, y + sin(t * 1.3 + i * 2) * 0.045 + s.cardUp * 0.12 * abs(sin(t * 9 + i)), z]; c.mesh.position.set(...s.at[i]); c.mesh.rotation.set(0, r * 1.6 + (1 - k) * 1.4, r * 0.5 + sin(t * 1.1 + i) * 0.03); c.mesh.scale.setScalar(0.75 + 0.25 * k); });
      ink.update(dt, me.update(t, dt, s)); moodT -= dt; blink -= dt; if (blink < -0.12) blink = 1.4 + Math.random() * 3;
      if (moodT > 0) face.draw(mood, 0, 0, "smile"); else if (s.work && s.p > 0.5 && s.p < 0.78) face.draw("load", 0, 0, ((t * 4) | 0) % 3); else face.draw(blink < 0 ? "blink" : "open", Math.round(s.lx * 3), Math.round(-s.ly * 2), "smile");
    } };
}
