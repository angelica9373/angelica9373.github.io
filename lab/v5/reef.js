// ============================================================
// The reef: sand and rock terrain, then corals planted on it.
// Everything repeats every PERIOD units along x.
// ============================================================
import * as T from "./vendor/three.js";
import { PERIOD, SAND, BAKED_VERT, BAKED_FRAG, baked, shared, WATER, rng, vnoise, lerp, smooth } from "./kit.js";

const N = (x, z, cell, s) => vnoise(x / cell, z / cell, PERIOD / cell, 4096, s);
export const mound = (x, z) => smooth(0.42, 0.72, N(x, z + 500, 16, 5) * 0.7 + N(x, z + 500, 8, 6) * 0.3);
export function height(x, z) {
  const m = mound(x, z), back = smooth(-9, -44, z), lane = 1 - 0.75 * Math.exp(-((z - 1) * (z - 1)) / 22);
  return -22.5 + m * (3.6 + back * 5) * lane + back * 7.5 * (0.45 + N(x, z + 500, 32, 9))
    + (N(x, z + 500, 4, 7) - 0.5) * (0.5 + m * 1.5) + (N(x, z + 500, 2, 8) - 0.5) * m * 0.8 - smooth(4, 30, z) * 5;
}

const FRAG = /* glsl */`
  precision highp float;
  ${WATER}
  varying vec3 vP, vN, vO, vTint; varying float vA;
  #ifdef FIXED
    ${BAKED_FRAG}
  #endif
  #if KIND == 0   // the market's sand, seen from above
    uniform sampler2D uFloor; uniform float uBaked; float floorAt(vec2 u, float k) { float v = texture2D(uFloor, vec2(u.x, (clamp(u.y, .004, .996) + k) / 5.)).r; return v * v; }
  #endif
  #if KIND == 5
    uniform sampler2D uFan; varying vec2 vUv;
  #endif
  vec4 tri(vec3 p, vec3 n) { // noise wrapped around a shape without stretching
    vec3 w = pow(abs(n), vec3(3.)); w /= w.x + w.y + w.z;
    return texture2D(uNoise, p.zy) * w.x + texture2D(uNoise, p.xz) * w.y + texture2D(uNoise, p.xy) * w.z;
  }
  uniform sampler2D uSlope;
  #if KIND == 0
    uniform vec4 uBlob[4]; uniform sampler2D uCast;
  #endif
  // slope of that noise in 3D: xyz for the soft part (a) or the round cells (b)
  void slopes(vec3 p, vec3 n, out vec3 a, out vec3 b) {
    vec3 w = pow(abs(n), vec3(3.)); w /= w.x + w.y + w.z;
    vec4 x = texture2D(uSlope, p.zy) * 2. - 1., y = texture2D(uSlope, p.xz) * 2. - 1., z = texture2D(uSlope, p.xy) * 2. - 1.;
    a = vec3(0., x.y, x.x) * w.x + vec3(y.x, 0., y.y) * w.y + vec3(z.xy, 0.) * w.z;
    b = vec3(0., x.w, x.z) * w.x + vec3(y.z, 0., y.w) * w.y + vec3(z.zw, 0.) * w.z;
  }
  vec3 bump(vec3 n, vec3 g) { return normalize(n - (g - n * dot(g, n))); }
  void main() {
    vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 n0 = n;
    vec3 alb = vTint; float alpha = 1., ao = 1., thin = 0., wet = .12;
    vec4 t = tri(vO * .16, n), f = tri(vO * .62, n); vec3 sa, sb, ta, tb; slopes(vO * .62, n, sa, sb); slopes(vO * .16, n, ta, tb);
    #if KIND == 0 // sand and rock
      float rock = smoothstep(.16, .5, vA + (t.r - .5) * .7) ;
      float rip = sin(vO.z * 3.4 + vO.x * 1.3 + t.r * 11.) * .5 + .5;
      vec4 wide = texture2D(uNoise, vO.xz * .045); vec3 sand = mix(vec3(.50, .42, .29), vec3(.74, .66, .49), rip * .35 + f.a * .3 + wide.r * .35); sand = mix(sand, vec3(.30, .27, .17), smoothstep(.50, .72, wide.g) * smoothstep(.35, .65, f.r) * .55);   // darker drifts of silt and algae
      vec3 stone = mix(vec3(.10, .13, .11), vec3(.34, .29, .24), f.r);
      stone = mix(stone, vec3(.36, .17, .20), smoothstep(.50, .70, t.g + (f.r - .5) * .35) * .60);       // pink crust
      stone = mix(stone, vec3(.13, .17, .07), smoothstep(.48, .66, 1. - t.r + (f.g - .5) * .4) * .8);   // algae
      stone = mix(stone, vec3(.46, .30, .13), smoothstep(.60, .74, tri(vO * .11 + .3, n).g + (f.r - .5) * .3) * .55); { vec4 pit = tri(vO * 1.7, n); stone *= .55 + .75 * smoothstep(.05, .45, pit.b) * (.6 + .6 * pit.a); }
      vec4 g1 = texture2D(uNoise, vO.xz * .55), g2 = texture2D(uNoise, vO.zx * .83 + .4); sand *= .90 + .20 * g1.a; sand = mix(sand, vec3(.30, .25, .20), smoothstep(.17, .10, g1.b) * smoothstep(.45, .6, g2.r) * .75); sand = mix(sand, vec3(.98, .90, .82), smoothstep(.15, .09, g2.b) * smoothstep(.5, .62, g1.g) * .8);   // pebbles and bits of shell
      alb = mix(sand, stone, rock);
      n = bump(n, mix(vec3(1.3, 0., 3.4) * cos(vO.z * 3.4 + vO.x * 1.3 + t.r * 11.) * .055 + sa * .12, sa * .9 + ta * .5 + sb * .25, rock)); ao = mix(1., .55 + .6 * f.r, rock);
    #elif KIND == 1 // loose rock
      alb = mix(vec3(.10, .12, .11), vec3(.36, .31, .26), f.r);
      alb = mix(alb, mix(vTint, vec3(.38, .32, .26), .68) * .75, smoothstep(.48, .66, t.g + (f.g - .5) * .4) * .7); alb *= .7 + .6 * texture2D(uNoise, vO.xz * .9 + vO.y).a; alb = mix(alb, vec3(.12, .17, .07), smoothstep(.50, .68, 1. - t.r + (f.g - .5) * .3) * .8); vec4 pit = tri(vO * 1.9, n); alb *= .55 + .75 * smoothstep(.04, .42, pit.b) * (.6 + .6 * pit.a); vec3 pa, pb; slopes(vO * 1.9, n, pa, pb);
      n = bump(n, sa * .9 + ta * .4 + sb * .22 + pb * .45); ao = (.55 + .6 * f.r) * mix(.45, 1., vA);
    #elif KIND == 2 // brain coral: narrow winding valleys between soft ridges
      float wind = (tri(vO * .95, n).r * 2.2 + f.g * 2.6 + t.g * 2.) * 13., sn = sin(wind), show = smoothstep(2.2, .6, fwidth(wind)), g = abs(sn), gr = mix(.72, smoothstep(.0, .75, g), show); vec3 ka, kb; slopes(vO * .95, n, ka, kb);
      alb = mix(vTint * vec3(.42, .50, .40), mix(vTint, vec3(.52, .44, .30), .25) * 1.05, gr) * (.72 + .5 * t.r); n = bump(n, (ka + sa * .6) * cos(wind) * sign(sn) * .85 * show); ao = mix(.35, 1., vA) * mix(.62, 1., gr);
    #elif KIND == 3 // branching coral: pale growing tips
      vec4 po = tri(vO * 2.6, n); vec3 pa, pb; slopes(vO * 2.6, n, pa, pb); alb = mix(vTint * vec3(.40, .38, .34), vTint, smoothstep(.0, .65, vA)) * (.75 + .5 * f.r); alb = mix(alb, mix(vTint, vec3(.86, .80, .68), .65), smoothstep(.78, 1., vA) * .65);
      alb *= .74 + .50 * smoothstep(.34, .10, po.b); n = bump(n, sb * .2 - pb * .55);      // tiny polyps all over the skin
      ao = mix(.35, 1., smoothstep(0., .6, vA)); thin = .25;
    #elif KIND == 4 // tube sponge
      vec4 po = tri(vO * 1.5, n); vec3 pa, pb; slopes(vO * 1.5, n, pa, pb); alb = vTint * (.45 + .6 * f.r + .25 * t.g) * (.70 + .45 * smoothstep(.02, .40, po.b)); n = bump(n, sb * .2 + sa * .5 + pb * .6); ao = mix(.3, 1., vA); if (!gl_FrontFacing) ao *= .28; thin = .2;
    #elif KIND == 5 // sea fan
      float a = texture2D(uFan, vUv).r; alpha = clamp((a - .42) / max(fwidth(a), .02) + .5, 0., 1.); if (alpha < .04) discard; alb = vTint * (.50 + .45 * vA) * (.7 + .6 * f.r); thin = .7; ao = mix(.5, 1., vA);
    #elif KIND == 7 // kelp: leathery, golden where the sun comes through
      alb = vTint * (.55 + .75 * f.r) * (.55 + .7 * vA); thin = .75; wet = .3; n = normalize(n + sa * .2);
    #elif KIND == 8 // the market's rock: pale limestone with patches of living crust
      vec4 p1 = tri(vO * .085 + .2, n), p2 = tri(vO * .21 + .6, n); alb = mix(vec3(.30, .24, .20), vec3(.62, .52, .42), f.r) * (.8 + .4 * t.r);
      alb = mix(alb, vec3(.78, .30, .38), smoothstep(.50, .70, p1.r + (f.r - .5) * .3) * .36); alb = mix(alb, vec3(.42, .24, .58), smoothstep(.54, .74, p1.g + (f.g - .5) * .3) * .34); alb = mix(alb, vec3(.16, .46, .42), smoothstep(.58, .74, p2.r) * .40); alb = mix(alb, vec3(.86, .56, .20), smoothstep(.62, .76, p2.g) * .40); alb = mix(alb, vec3(.90, .84, .74), smoothstep(.17, .09, f.b) * .35);
      n = bump(n, sa * .8 + ta * .4 + sb * .3); ao = (.6 + .5 * f.r) * mix(.10, 1., vA);
    #elif KIND == 6 // soft coral and sea grass
      alb = mix(vTint * .30, vTint * 1.05, vA) * (.7 + .6 * f.r); alb = mix(alb, vec3(.34, .28, .15), smoothstep(.55, .75, f.g) * smoothstep(.4, 1., vA) * .5); thin = .8; ao = mix(.3, 1., vA);
    #endif
    #if KIND != 0 && KIND != 8
      alb = max(mix(vec3(dot(alb, vec3(.3, .5, .2))), alb, 1.30), 0.);
    #endif
    vec3 v = normalize(cameraPosition - vP); float dl = dot(n, uSun), c = caustics(vP, .8), d = down(vP);
    float sun = max(dl, 0.) * (1. - thin * .4) + thin * (.18 + .5 * max(-dl, 0.));
    vec3 amb = mix(vec3(.05, .09, .11), vec3(.17, .33, .39), n.y * .5 + .5);
    #if KIND == 0
      vec2 gr = texture2D(uCast, vec2(vO.x / PERIOD_, (vO.z - Z0_) / (Z1_ - Z0_))).rg * (1. - market(vP.xz)); sun *= 1. - gr.r; ao *= 1. - gr.g;
      for (int i = 0; i < 4; i++) { vec2 q = (vP.xz - uBlob[i].xy) / uBlob[i].z; float k = exp(-dot(q, q) * 1.6) * uBlob[i].w; sun *= 1. - k; ao *= 1. - k * .55; }
    #endif
    vec3 lit;
    #ifdef FIXED
      if (uBaked < .5)
    #endif
    lit = lamps(vP, n, thin) * ao;
    #if KIND == 0
      float mk = market(vP.xz); if (uBaked > .5 && mk > 0.) { vec2 u = vec2((vP.x - uMk.x + 104.) / 120., (vP.z + 14.) / 24.); if (u.x > 0. && u.x < 1. && u.y < 1.) { float e = mk * smoothstep(1., .85, u.y); sun *= mix(1., floorAt(u, 4.) * 1.2, e); ao *= mix(1., min(floorAt(u, 3.) * 1.15, 1.), e); lit = mix(lit, vec3(floorAt(u, 0.), floorAt(u, 1.), floorAt(u, 2.)) * 3.4 * uMk.z, e); } } else sun *= 1. - .55 * mk * smoothstep(-2.2, -4.2, vP.z);
    #endif
    #ifdef FIXED
      if (uBaked > .5) { float o = min(vOpen.x * 1.25, 1.); ao = o * mix(1., ao, .35) * bumps(n, n0, vec3(0., .5, .87)); sun = vOpen.y * bumps(n, n0, uSun) * 1.15 + thin * .2 * vOpen.x; lit = vGlow / (1. + .5 * max(vGlow.r, vGlow.g)) * GAIN * uMk.z * bumps(n, n0, vec3(0., .5, .87)); }
    #endif
    vec3 col = alb * (amb * ao + vec3(1., .94, .78) * sun * mix(ao, 1., .5) * (.56 + c * 1.55)) * d * 1.32;
    col += alb * lit;
    col += waterColor(vec3(0., .6, 0.), cameraPosition.y) * pow(1. - max(dot(n, v), 0.), 3.) * wet * ao;
    col *= mix(vec3(.34, .80, 1.35), vec3(1.), smoothstep(.30, .95, uDeep.x));      // only blue light reaches the deep
    #if KIND >= 2 && KIND != 8 // living light, stronger the deeper you are
      if (uDeep.y > .01) {
        vec3 hue = pow(vTint / max(max(vTint.r, vTint.g), vTint.b), vec3(2.8)); hue = mix(hue, vec3(.0, .72, 1.), .22 + .40 * fract(vTint.r * 37.)); float m;
        #if KIND == 2
          m = (1. - gr) * .75 * vA;
        #elif KIND == 3
          m = smoothstep(.62, 1., vA) * 1.1 + smoothstep(.17, .06, po.b) * .5 * vA;
        #elif KIND == 4
          m = smoothstep(.80, 1., vA) * (gl_FrontFacing ? 1.1 : .5) + smoothstep(.16, .06, po.b) * .7;
        #elif KIND == 5
          m = .20 + .55 * smoothstep(.45, 1., vA);
        #elif KIND == 7
          m = smoothstep(.13, .05, texture2D(uNoise, vO.xy * .55 + vO.z * .3).b) * .8; hue = vec3(.55, 1., .25);
        #else
          m = smoothstep(.55, 1., vA) * .8;
        #endif
        col += hue * m * alive(vP) * .95; }
    #endif
    gl_FragColor = vec4(inWater(col, vP), alpha);
  }`;

const PROP_VERT = /* glsl */`
  ${WATER} attribute float aA; varying vec3 vP, vN, vO, vTint; varying float vA; uniform float uSway;
  #ifdef FIXED
    ${BAKED_VERT}
  #endif
  #if KIND == 5
    varying vec2 vUv;
  #endif
  void main() {
    vec4 root = instanceMatrix[3]; vA = aA; vTint = instanceColor;
    vec3 p = mat3(instanceMatrix) * position;
    #if KIND == 5
      vUv = uv;
    #endif
    vO = p + root.xyz;
    float w = uT * 1.1 + root.x * .7 + root.z * .5;
    p.xz += vec2(sin(w) + .4 * sin(w * 2.3 + p.y * 2.), cos(w * .8) * .6) * uSway * aA * aA;
    #ifdef FIXED       // part of the market, moves with it
      float x = root.x + uMk.x; readLight();
    #else
      float x = mod(root.x + uOff + ${(PERIOD * 0.5 + 18).toFixed(1)}, ${PERIOD.toFixed(1)}) - ${(PERIOD * 0.5 + 18).toFixed(1)};
      if (market(vec2(x, root.z)) > .25) { p = vec3(0.); root.y = -60.; }   // the market's street is swept clean
    #endif
    vP = p + vec3(x, root.yz); vN = normalize(mat3(instanceMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
  }`;

const GROUND_VERT = /* glsl */`
  ${WATER} attribute float aA; varying vec3 vP, vN, vO, vTint; varying float vA;
  void main() { vTint = vec3(1.); vO = position; vec4 p = modelMatrix * vec4(position, 1.); float m = market(p.xz); p.y = mix(p.y, ${SAND.toFixed(1)}, m); vA = aA * (1. - m); vP = p.xyz; vN = mix(normal, vec3(0., 1., 0.), m); gl_Position = projectionMatrix * viewMatrix * p; }`;

// ---------- shapes ----------
export class Shape {
  constructor() { this.p = []; this.n = []; this.a = []; this.i = []; this.uv = []; }
  // a tube along a list of [point, radius, a]
  tube(path, sides = 6, cap = true) {
    const base = this.p.length / 3, dir = new T.Vector3(), X = new T.Vector3(), Z = new T.Vector3(), up = new T.Vector3();
    path.forEach(([c, r, a], k) => {
      dir.subVectors(path[Math.min(k + 1, path.length - 1)][0], path[Math.max(k - 1, 0)][0]).normalize();
      up.set(0, 0, 1); if (Math.abs(dir.z) > 0.9) up.set(1, 0, 0); X.crossVectors(up, dir).normalize(); Z.crossVectors(dir, X);
      for (let j = 0; j < sides; j++) { const t = (j / sides) * Math.PI * 2, s = Math.sin(t), q = Math.cos(t), nx = X.x * q + Z.x * s, ny = X.y * q + Z.y * s, nz = X.z * q + Z.z * s; this.p.push(c.x + nx * r, c.y + ny * r, c.z + nz * r); this.n.push(nx, ny, nz); this.a.push(a); }
    });
    for (let k = 0; k < path.length - 1; k++) for (let j = 0; j < sides; j++) { const a = base + k * sides + j, b = base + k * sides + ((j + 1) % sides); this.i.push(a, b, a + sides, b, b + sides, a + sides); }
    if (cap) { const [c, r, a] = path[path.length - 1], m = this.p.length / 3, last = base + (path.length - 1) * sides; this.p.push(c.x + dir.x * r * 0.7, c.y + dir.y * r * 0.7, c.z + dir.z * r * 0.7); this.n.push(dir.x, dir.y, dir.z); this.a.push(a); for (let j = 0; j < sides; j++) this.i.push(last + j, last + ((j + 1) % sides), m); }
  }
  geometry(smoothNormals = false) {
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(this.p), 3)); g.setIndex(this.i);
    if (smoothNormals) g.computeVertexNormals(); else g.setAttribute("normal", new T.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute("aA", new T.BufferAttribute(new Float32Array(this.a), 1));
    if (this.uv.length) g.setAttribute("uv", new T.BufferAttribute(new Float32Array(this.uv), 2));
    return g;
  }
}
export const V = (x, y, z) => new T.Vector3(x, y, z);

// a lumpy ball: rocks (whole) and brain corals (flat underneath)
function lump(seed, rough, squash) {
  const s = new Shape(), nu = 26, nv = 34;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const a = (i / nu) * Math.PI, b = (j / nv) * Math.PI * 2, x = Math.sin(a) * Math.cos(b), y = Math.cos(a), z = Math.sin(a) * Math.sin(b);
    const q = (f, k) => vnoise(x * f + 20, y * f + 20 + z * f * 0.7, 4096, 4096, seed + k) + vnoise(z * f + 20, y * f - x * f * 0.6 + 20, 4096, 4096, seed + k + 9) - 1;
    const r = 1 + rough * (q(1.3, 0) + 0.45 * q(3.1, 1) + 0.18 * q(7, 2));
    s.p.push(x * r, Math.max(y * r, -0.45) * squash, z * r); s.a.push(Math.min(1, Math.max(0, y * 0.8 + 0.4)));
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; s.i.push(a, b, c, b, d, c); }
  return s.geometry(true);
}
function staghorn(seed, spread, depth) {
  const s = new Shape(), r = rng(seed);
  const grow = (p, d, len, rad, lvl) => {
    const bend = V(r() - 0.5, r() * 0.4, r() - 0.5).multiplyScalar(0.5), path = [], q = p.clone(), dir = d.clone(), a0 = 1 - (lvl + 1) / (depth + 1), a1 = 1 - lvl / (depth + 1);
    for (let k = 0; k <= 3; k++) { path.push([q.clone(), rad * lerp(1, 0.68, k / 3), lerp(a0, a1, k / 3)]); q.addScaledVector(dir, len / 3); dir.addScaledVector(bend, 0.3).normalize(); }
    s.tube(path, lvl ? 6 : 4, lvl === 0); if (!lvl) return;
    const end = path[3][0], kids = r() < 0.45 ? 3 : 2;
    for (let i = 0; i < kids; i++) grow(end, dir.clone().add(V((r() - 0.5) * 1.7, r() * 0.7, (r() - 0.5) * 1.7)).normalize(), len * (0.7 + r() * 0.25), rad * 0.7, lvl - 1);
  };
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + r(); grow(V(Math.cos(a) * 0.09, -0.1, Math.sin(a) * 0.09), V(Math.cos(a) * spread, 1, Math.sin(a) * spread).normalize(), 0.4, 0.075, depth); }
  return s.geometry();
}
// table coral: a wide ruffled plate on a short stem
function table(seed) {
  const s = new Shape(), r = rng(seed), rings = 9, seg = 44, ph = r() * 6;
  const edge = (t) => 1 + 0.13 * Math.sin(t * 3 + ph) + 0.08 * Math.sin(t * 7 + ph * 2);
  for (const side of [0, 1]) {
    const base = s.p.length / 3;
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) { const k = i / rings, t = (j / seg) * Math.PI * 2, R = k * edge(t); s.p.push(Math.cos(t) * R, 0.55 + 0.16 * k * k + 0.03 * Math.sin(t * 9 + k * 8) * k - side * 0.07 * (1.02 - k), Math.sin(t) * R); s.a.push(side ? 0.1 : 0.35 + 0.65 * k * k); }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; if (side) s.i.push(a, c, b, b, c, d); else s.i.push(a, b, c, b, d, c); }
  }
  s.tube([[V(0, -0.2, 0), 0.26, 0], [V(0, 0.2, 0), 0.15, 0.1], [V(0, 0.52, 0), 0.3, 0.15]], 10, false);
  return s.geometry(true);
}
function sponge(seed) {
  const s = new Shape(), r = rng(seed);
  for (let i = 0; i < 7; i++) { const a = r() * 6.28, d = r() * 0.3, h = 0.6 + r() * 0.8, l = 0.22 * d * 3, R = 0.085 + r() * 0.05, P = (k) => V(Math.cos(a) * (d + l * k), h * k - 0.1, Math.sin(a) * (d + l * k)); s.tube([[P(0), R * 0.7, 0], [P(0.4), R, 0.4], [P(0.85), R * 1.12, 0.85], [P(1), R * 1.05, 1], [P(0.97), R * 0.74, 0.8], [P(0.6), R * 0.62, 0.1]], 12, false); }
  return s.geometry(true);
}
function fan() {
  const s = new Shape(), n = 8;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const u = i / n, v = j / n; s.p.push((u - 0.5) * 2, v * 1.8 - 0.05, Math.cos((u - 0.5) * 3) * 0.22 - 0.2); s.a.push(v); s.uv.push(u, v); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + 1, c = a + n + 1, d = c + 1; s.i.push(a, c, b, b, c, d); }
  return s.geometry(true);
}
export function grass(seed, count, w, spread) {
  const s = new Shape(), r = rng(seed);
  for (let i = 0; i < count; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * spread, h = 0.45 + r() * 0.75, b = r() * 6.28, lean = 0.12 + r() * 0.3, base = s.p.length / 3, x = Math.cos(a) * d, z = Math.sin(a) * d;
    for (let k = 0; k <= 5; k++) { const t = k / 5, ww = w * (1 - t * t * 0.85), ox = Math.cos(b) * lean * t * t, oz = Math.sin(b) * lean * t * t; for (const e of [-1, 1]) { s.p.push(x + ox - Math.sin(b) * ww * e, h * t - 0.05, z + oz + Math.cos(b) * ww * e); s.a.push(t); } if (k) { const q = base + k * 2; s.i.push(q - 2, q - 1, q, q - 1, q + 1, q); } }
  }
  return s.geometry(true);
}
// the lacy web of a sea fan, drawn once on a 2D canvas
function fanTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d"), r = rng(8);
  g.fillStyle = "#000"; g.fillRect(0, 0, 512, 512); g.strokeStyle = "#fff"; g.lineCap = "round";
  const grow = (x, y, a, w, n) => {
    for (let i = 0; i < 6; i++) { const X = x + Math.cos(a) * 11, Y = y + Math.sin(a) * 11; if (Math.hypot(X - 256, (Y - 262) * 1.02) > 246) return; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); x = X; y = Y; a += (r() - 0.5) * 0.24; a += (Math.atan2(y - 520, x - 256) - a) * 0.05; }
    if (n) { grow(x, y, a - 0.2 - r() * 0.25, Math.max(2.6, w * 0.8), n - 1); grow(x, y, a + 0.2 + r() * 0.25, Math.max(2.6, w * 0.8), n - 1); }
  };
  for (let i = -2; i <= 2; i++) grow(256 + i * 4, 510, -Math.PI / 2 + i * 0.36, 9, 7);
  const t = new T.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}

// ---------- plant it ----------
export const PALETTE = {
  warm: [[0.62, 0.23, 0.15], [0.68, 0.36, 0.13], [0.62, 0.20, 0.27], [0.70, 0.50, 0.20]],
  cool: [[0.33, 0.21, 0.45], [0.20, 0.30, 0.52], [0.48, 0.23, 0.42], [0.18, 0.40, 0.36]],
  moss: [[0.32, 0.38, 0.14], [0.50, 0.42, 0.20], [0.20, 0.32, 0.17], [0.50, 0.33, 0.19]],
};
export function buildReef(light) {
  const objs = [], ground = [], blocks = [], BLOCK = 16;
  const cast = document.createElement("canvas"), cw = (cast.width = light ? 1024 : 2048), ch = (cast.height = light ? 512 : 1024), pen = cast.getContext("2d"), uCast = { value: new T.CanvasTexture(cast) }; pen.fillStyle = "#000"; pen.fillRect(0, 0, cw, ch); pen.globalCompositeOperation = "lighten";
  uCast.value.wrapS = T.RepeatWrapping; uCast.value.flipY = false; uCast.value.minFilter = T.LinearFilter;
  const material = (kind, sway = 0, extra = {}, more = {}) => new T.ShaderMaterial({ vertexShader: kind ? PROP_VERT : GROUND_VERT, fragmentShader: FRAG, defines: { KIND: kind, PERIOD_: PERIOD.toFixed(1), Z0_: "(-62.)", Z1_: "26.", ...more }, side: kind ? T.DoubleSide : 0, alphaToCoverage: kind === 5, uniforms: { ...shared, ...baked, uSway: { value: sway }, uCast, ...extra } });

  // ground: one tile, drawn three times in a row
  const nx = light ? 160 : 256, nz = light ? 72 : 112, z0 = -62, z1 = 26, p = [], a = [], idx = [], nrm = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = (i / nx) * PERIOD, z = lerp(z0, z1, j / nz), h = height(x, z), e = 0.4;
    p.push(x, h, z); a.push(mound(x, z) * 0.8 + smooth(-14, -34, z) * 0.35);
    const n = V(h - height(x + e, z), e, h - height(x, z + e)).normalize(); nrm.push(n.x, n.y, n.z);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * (nx + 1) + i; idx.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute("normal", new T.BufferAttribute(new Float32Array(nrm), 3)); g.setAttribute("aA", new T.BufferAttribute(new Float32Array(a), 1)); g.setIndex(idx);
  const gm = material(0); for (let k = 0; k < 3; k++) { const m = new T.Mesh(g, gm); ground.push(m); objs.push(m); }

  const r = rng(2024), m4 = new T.Matrix4(), rot = new T.Matrix4(), q = (o) => o[(r() * o.length) | 0];
  // every rock and coral leaves a soft shadow on the sand (red: from the sun, green: where it touches the ground)
  const drawCast = (x, z, rad, tallness, dense) => {
    const X = (v) => (v / PERIOD) * cw, Z = (v) => ((v - z0) / (z1 - z0)) * ch, blob = (cx, cz, rx, col) => { for (const o of [-PERIOD, 0, PERIOD]) { if (cx + o < -8 || cx + o > PERIOD + 8) continue; pen.save(); pen.translate(X(cx + o), Z(cz)); pen.scale(X(rx), (rx / (z1 - z0)) * ch); const f = pen.createRadialGradient(0, 0, 0, 0, 0, 1); f.addColorStop(0, col); f.addColorStop(0.55, col); f.addColorStop(1, "#000"); pen.fillStyle = f; pen.fillRect(-1, -1, 2, 2); pen.restore(); } };
    const a = Math.round(dense * 205); for (let k = 0; k < 3; k++) { const h = (k / 2) * tallness; blob(x + h * 0.54, z - h * 0.41, rad * (1.12 - k * 0.12), `rgb(${a},0,0)`); } blob(x, z, rad * 1.35, `rgb(0,${Math.round(dense * 150)},0)`);
  };
  // where = how much this kind likes the mounds (1) or the sand (0)
  const plant = (geo, mat, count, where, size, colors, sink = 0, cover = [0.5, 1, 0.6]) => {
    count = Math.round(count * (light ? 0.5 : 1));
    const bins = {};       // sorted into blocks, so the ones out of view are skipped (see cull below)
    for (let i = 0; i < count; i++) {
      let x, z, tries = 0;
      do { x = r() * PERIOD; z = lerp(-40, 7, Math.pow(r(), 0.75)); } while (tries++ < 40 && (Math.abs(mound(x, z) - where) > 0.42 || N(x, z + 500, 8, geo.id % 7) < 0.4));
      const s = lerp(size[0], size[1], Math.pow(r(), 1.7)) * (z > 2 ? 0.7 : 1);
      rot.makeRotationY(r() * 6.28); m4.makeScale(s * (0.85 + r() * 0.3), s * (0.8 + r() * 0.4), s * (0.85 + r() * 0.3)).premultiply(rot).setPosition(x, height(x, z) - sink * s, z);
      drawCast(x, z, cover[0] * s, cover[1] * s, cover[2]);  const c = q(colors), v = 0.8 + r() * 0.4; (bins[`${(x / BLOCK) | 0} ${z > -12.9 ? 1 : 0}`] ||= []).push([m4.clone(), c.map((e) => e * v)]);
    }
    for (const key in bins) { const list = bins[key], [i, near] = key.split(" ").map(Number), mesh = new T.InstancedMesh(geo, mat, list.length), col = new Float32Array(list.length * 3); mesh.frustumCulled = false; list.forEach(([m, c], j) => { mesh.setMatrixAt(j, m); col.set(c, j * 3); }); mesh.instanceColor = new T.InstancedBufferAttribute(col, 3); objs.push(mesh); blocks.push([mesh, (i + 0.5) * BLOCK, near]); }
  };
  const web = { uFan: { value: fanTexture() } }, flora = { rock: [lump(3, 0.62, 0.8), 1, 0], staghorn: [staghorn(5, 0.9, 3), 3, 0], antler: [staghorn(9, 1.5, 3), 3, 0], table: [table(4), 3, 0], brain: [lump(57, 0.12, 0.72), 2, 0], sponge: [sponge(6), 4, 0], fan: [fan(), 5, 0.1, web], soft: [grass(2, 34, 0.028, 0.34), 6, 0.22], grass: [grass(7, 60, 0.014, 0.5), 6, 0.22] };
  const { warm, cool, moss } = PALETTE, any = [...warm, ...cool], rock = material(1), brain = material(2), branch = material(3), fans = material(5, 0.1, web), soft = material(6, 0.22);
  plant(flora.rock[0], rock, 90, 0.85, [0.6, 2.6], any, 0.24, [1.15, 0.7, 1]);
  plant(lump(31, 0.7, 0.7), rock, 110, 0.4, [0.25, 1.2], any, 0.24, [1.15, 0.6, 1]);
  plant(flora.brain[0], brain, 130, 0.8, [0.3, 1.25], [...moss, warm[1]], 0.05, [1.05, 0.6, 1]);
  plant(flora.staghorn[0], branch, 130, 0.9, [0.8, 1.9], [...warm, cool[0], cool[1]], 0, [0.75, 0.9, 0.6]);
  plant(flora.antler[0], branch, 120, 0.8, [0.6, 1.5], [...warm, cool[2]], 0, [0.8, 0.8, 0.55]);
  plant(flora.table[0], branch, 90, 0.95, [0.8, 2.3], [moss[1], warm[3], cool[3], cool[0]], 0, [1.0, 1.0, 0.85]);
  plant(flora.sponge[0], material(4), 110, 0.8, [0.7, 1.7], [cool[2], cool[0], warm[3], warm[2]], 0, [0.5, 1.0, 0.8]);
  plant(flora.fan[0], fans, 120, 0.9, [0.7, 1.9], [warm[2], cool[2], warm[1], cool[0]]);
  plant(flora.soft[0], soft, 210, 0.7, [0.5, 1.3], [moss[0], moss[2], warm[2], cool[2]]);
  plant(flora.grass[0], soft, 150, 0.2, [0.5, 1.2], [moss[0], moss[2]]);
  // kelp: tall strands in loose groves, from the sand almost up to the surface
  const kelp = new Shape(), kr = rng(77); kelp.tube(Array.from({ length: 25 }, (_, i) => [V(Math.sin(i * 0.5) * 0.10, i / 24, Math.cos(i * 0.4) * 0.10), 0.05 * (1.1 - i / 30), i / 24]), 5, true);
  for (let k = 0; k < 40; k++) { const y0 = 0.05 + (k / 40) * 0.93, t = k * 2.2 + kr(), l = (1.5 + kr() * 0.9) * (y0 > 0.85 ? 0.75 : 1), w = 0.17 + kr() * 0.07, base = kelp.p.length / 3, c = Math.cos(t), d = Math.sin(t); for (let j = 0; j <= 6; j++) { const u = j / 6, ww = w * Math.sin(Math.min(1, 0.1 + u * 0.95) * 3.0) ** 0.8, out = l * u, rise = (0.45 * u - 0.75 * u * u) * 0.065 * l; for (const e of [-1, 1]) { kelp.p.push(c * out - d * ww * e + Math.sin(u * 9 + k) * 0.05, y0 + rise + Math.sin(u * 8 + k + e) * 0.0028, d * out + c * ww * e); kelp.a.push(y0 * (0.96 + u * 0.06)); } if (j) { const q0 = base + j * 2; kelp.i.push(q0 - 2, q0 - 1, q0, q0 - 1, q0 + 1, q0); } } }
  { const count = light ? 44 : 84, mesh = new T.InstancedMesh(kelp.geometry(true), material(7, 1.7), count), col = new Float32Array(count * 3); mesh.frustumCulled = false; const groves = Array.from({ length: 7 }, (_, i) => [(i + r() * 0.6) * PERIOD / 7, -13 - r() * 17]);
    for (let i = 0; i < count; i++) { const g0 = groves[i % 7], x = (g0[0] + (r() + r() - 1) * 7 + PERIOD) % PERIOD, z = Math.min(-9, g0[1] + (r() + r() - 1) * 7), y = height(x, z), h = (-1.2 - r() * 4 - y), w = 0.9 + r() * 0.5; rot.makeRotationY(r() * 6.28); m4.makeScale(w, h, w).premultiply(rot).setPosition(x, y - 0.2, z); mesh.setMatrixAt(i, m4); const v = 0.8 + r() * 0.5; col.set([0.40 * v, 0.40 * v, 0.07 * v], i * 3); }
    mesh.instanceColor = new T.InstancedBufferAttribute(col, 3); objs.push(mesh); }
  uCast.value.needsUpdate = true;
  // skip the blocks that are off to the side, lost in the haze, or swept clean for the market's street (which starts at x = street)
  const p3 = new T.Vector3(), cull = (camera, off, street) => {
    const t = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect, k = 1 / Math.hypot(1, t);
    for (const [mesh, x, near] of blocks) { const w = PERIOD * 0.5 + 18, wx = ((((x + off + w) % PERIOD) + PERIOD) % PERIOD) - w, r = near ? 14 : 17; p3.set(wx, -20, near ? -3 : -26).applyMatrix4(camera.matrixWorldInverse); mesh.visible = -p3.z > -r && p3.length() - r < 52 && (Math.abs(p3.x) + p3.z * t) * k < r && !(near && street !== null && wx < street + 1 && wx > street - 87); }
  };
  return { objs, ground, flora, material, cull };
}
