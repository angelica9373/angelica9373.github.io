// ============================================================
// The fish. Bodies are lofted from side and top outlines, then
// swum in the vertex shader. HERO is a mahi-mahi (dorado).
// The nose points toward -x.
// ============================================================
import * as T from "./vendor/three.js";
import { shared, WATER, clamp, lerp } from "./kit.js";

// smooth curve through [x, y] points
function curve(pts) {
  return (x) => {
    let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++;
    const p = (k) => pts[clamp(k, 0, pts.length - 1)], [x1, y1] = p(i), [x2, y2] = p(i + 1), h = x2 - x1, t = clamp((x - x1) / h);
    const m1 = i ? (y2 - p(i - 1)[1]) / (x2 - p(i - 1)[0]) : (y2 - y1) / h, m2 = i + 2 < pts.length ? (p(i + 2)[1] - y1) / (p(i + 2)[0] - x1) : (y2 - y1) / h;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y1 + (t3 - 2 * t2 + t) * h * m1 + (3 * t2 - 2 * t3) * y2 + (t3 - t2) * h * m2;
  };
}

// PART ids used by the shader
const BODY = 0, DORSAL = 1, TAIL = 2, PECTORAL = 3, EYE = 4, ANAL = 5;

class Builder {
  constructor() { this.pos = []; this.uv = []; this.part = []; this.idx = []; }
  // a grid of points; f(u, v) returns [x, y, z, s, t]
  grid(nu, nv, part, f, wrap = false) {
    const base = this.pos.length / 3, w = wrap ? nv : nv + 1;
    for (let i = 0; i <= nu; i++) for (let j = 0; j < w; j++) { const [x, y, z, s, t] = f(i / nu, j / nv); this.pos.push(x, y, z); this.uv.push(s, t); this.part.push(part); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = base + i * w + j, b = base + i * w + ((j + 1) % w), c = a + w, d = b + w;
      this.idx.push(a, b, c, b, d, c);
    }
  }
  done() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute("uv", new T.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute("aPart", new T.BufferAttribute(new Float32Array(this.part), 1));
    g.setIndex(this.idx); g.computeVertexNormals();
    return g;
  }
}

function buildFish(o) {
  const b = new Builder(), L = o.length, X = (s) => (s - 0.5) * L, top = curve(o.top), bot = curve(o.bottom), wid = curve(o.width);
  b.grid(o.nu, o.nv, BODY, (u, v) => {
    const s = Math.pow(u, 1.45), a = v * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), t = top(s), d = bot(s), m = (t + d) / 2, h = (t - d) / 2;
    // slightly pinched toward the back, fuller at the belly
    const w = wid(s) * Math.sign(n) * Math.pow(Math.abs(n), 0.86) * (1 - 0.2 * Math.max(c, 0) * Math.max(c, 0));
    return [X(s), m + h * c, w, s, c];
  }, true);
  const ray = curve(o.dorsal.h), [d0, d1] = o.dorsal.span;
  b.grid(o.fine ? 120 : 8, o.fine ? 6 : 1, DORSAL, (u, v) => { const s = lerp(d0, d1, u), h = ray(u); return [X(s) + v * h * 0.62, top(s) - 0.03 + v * h, 0, u, v]; });
  const an = curve(o.anal.h), [a0, a1] = o.anal.span;
  b.grid(o.fine ? 50 : 4, o.fine ? 4 : 1, ANAL, (u, v) => { const s = lerp(a0, a1, u), h = an(u); return [X(s) + v * h * 0.7, bot(s) + 0.025 - v * h, 0, u, v]; });
  // forked tail: u runs from the top lobe to the bottom lobe
  b.grid(o.fine ? 40 : 8, o.fine ? 12 : 2, TAIL, (u, v) => {
    const k = u * 2 - 1, lobe = Math.pow(Math.abs(k), 1.5), len = o.tail.notch + (o.tail.len - o.tail.notch) * lobe;
    return [X(1) - 0.05 + v * len, k * lerp(top(1) * 0.95, o.tail.spread, Math.pow(v, 0.85)), 0, u, v];
  });
  if (o.pectoral) for (const side of [-1, 1]) {
    const p = o.pectoral, w = wid(p.s) * 0.93;
    b.grid(12, 14, PECTORAL, (u, v) => {
      const chord = p.chord * (0.32 + 0.68 * Math.sin(Math.PI * Math.min(1, 0.18 + v * 0.62))) * (1 - 0.55 * v * v), along = v * p.len;
      return [X(p.s) + along * 0.8 + (u - 0.5) * chord * 0.45, p.y - along * 0.38 - (u - 0.5) * chord, side * (w + along * 0.52), u, v];
    });
  }
  const e = o.eye, ez = wid(e.s) * e.out;
  for (const side of [-1, 1]) b.grid(o.fine ? 14 : 5, o.fine ? 20 : 6, EYE, (u, v) => {
    const a = u * Math.PI * 0.5, p = v * Math.PI * 2, r = Math.sin(a) * e.r;
    return [X(e.s) + Math.cos(p) * r, e.y + Math.sin(p) * r, side * (ez + Math.cos(a) * e.r * 0.42), u, v];
  }, true);
  return b.done();
}

export const heroGeometry = () => buildFish({
  fine: true, length: 4.2, nu: 110, nv: 44,
  top: [[0, -0.1], [0.012, 0.03], [0.035, 0.2], [0.07, 0.37], [0.12, 0.475], [0.2, 0.51], [0.32, 0.49], [0.5, 0.395], [0.7, 0.265], [0.87, 0.145], [0.96, 0.095], [1, 0.1]],
  bottom: [[0, -0.12], [0.015, -0.19], [0.04, -0.25], [0.09, -0.32], [0.18, -0.4], [0.3, -0.42], [0.5, -0.345], [0.7, -0.235], [0.87, -0.13], [0.96, -0.088], [1, -0.09]],
  width: [[0, 0.02], [0.015, 0.07], [0.045, 0.125], [0.1, 0.185], [0.18, 0.228], [0.3, 0.238], [0.5, 0.195], [0.7, 0.125], [0.87, 0.068], [0.96, 0.042], [1, 0.03]],
  dorsal: { span: [0.085, 0.93], h: [[0, 0.02], [0.05, 0.2], [0.13, 0.4], [0.24, 0.46], [0.45, 0.35], [0.7, 0.24], [0.92, 0.16], [1, 0.1]] },
  anal: { span: [0.5, 0.93], h: [[0, 0.02], [0.08, 0.23], [0.2, 0.2], [0.6, 0.13], [1, 0.07]] },
  tail: { len: 0.95, notch: 0.24, spread: 0.72 }, pectoral: { s: 0.215, y: -0.13, len: 0.62, chord: 0.24 },
  eye: { s: 0.08, y: 0, r: 0.074, out: 0.86 },
});

export const smallGeometry = () => buildFish({
  fine: false, length: 0.72, nu: 12, nv: 10,
  top: [[0, 0], [0.08, 0.055], [0.3, 0.12], [0.6, 0.09], [0.9, 0.03], [1, 0.025]],
  bottom: [[0, -0.01], [0.08, -0.05], [0.3, -0.105], [0.6, -0.08], [0.9, -0.028], [1, -0.025]],
  width: [[0, 0.008], [0.08, 0.032], [0.3, 0.052], [0.6, 0.038], [0.9, 0.012], [1, 0.008]],
  dorsal: { span: [0.25, 0.85], h: [[0, 0.01], [0.25, 0.06], [1, 0.02]] }, anal: { span: [0.55, 0.88], h: [[0, 0.01], [0.3, 0.05], [1, 0.015]] },
  tail: { len: 0.2, notch: 0.06, spread: 0.14 }, eye: { s: 0.12, y: 0.018, r: 0.018, out: 0.95 },
});

const VERT = /* glsl */`
  attribute float aPart;
  uniform float uPhase, uAmp, uTurn, uLen, uT;
  #ifdef SCHOOL
    attribute vec3 aSwim;   // phase, colour, turn
    varying float vTint;
  #endif
  varying vec3 vP, vN, vL; varying vec2 vUv; varying float vPart;
  void main() {
    vec3 p = position, n = normal; vUv = uv; vPart = aPart; vL = p;
    float s = p.x / uLen + .5, ph = uPhase, turn = uTurn;
    #ifdef SCHOOL
      ph = aSwim.x; vTint = aSwim.y; turn = aSwim.z;
    #endif
    if (aPart > .5 && aPart < 1.5) p.z += sin(s * 24. - ph * 1.25) * .055 * uv.y * uv.y * uLen * .24;   // dorsal ripple
    if (aPart > 2.5 && aPart < 3.5) { float f = sin(uT * 2.1 + 1.) * .24 * uv.y; p.y += f * .55; p.z += sign(p.z) * f * .3; p.x += uv.y * uv.y * uAmp * .12; }
    // a wave that runs down the body and grows toward the tail
    float k = 5.0, e = max(s - .10, 0.), amp = (.016 + .045 * e + .175 * e * e) * uLen * uAmp, damp = (.045 + .35 * e) * uLen * uAmp;
    float w = k * s - ph, c = s - .32;
    p.z += amp * sin(w) + turn * c * c * uLen * .55;
    float slope = (damp * sin(w) + amp * k * cos(w)) / uLen + turn * c * 1.1;
    n = normalize(vec3(n.x - slope * n.z, n.y, n.z + slope * n.x));
    p.x += slope * slope * -.12;
    mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = m * instanceMatrix;
    #endif
    vec4 wp = m * vec4(p, 1.); vP = wp.xyz; vN = normalize(mat3(m) * n);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const LIGHT = /* glsl */`
  // sun, sky light, bounce from the sand, wet highlight and reflection
  vec3 shade(vec3 alb, vec3 n, float gloss, float spec, float thin) {
    vec3 v = normalize(cameraPosition - vP), h = normalize(v + uSun);
    float dl = dot(n, uSun), sun = max(dl, 0.) * (1. - thin * .5) * .95 + thin * (.3 + .55 * max(-dl, 0.)) , c = caustics(vP, 1.2), d = down(vP);
    vec3 amb = mix(vec3(.10, .16, .17), vec3(.34, .52, .56), smoothstep(-.8, 1., n.y));
    vec3 col = alb * (amb * .85 + vec3(1., .95, .80) * sun * (.48 + c * 1.7)) * d;
    if (uAir > .5) col += alb * (vec3(.42, .46, .50) * max(dot(n, normalize(vec3(-.35, .45, .85))), 0.) + vec3(.95, .90, .74) * pow(1. - max(dot(n, v), 0.), 2.) * .6);   // daylight: light from your side and a sunny edge
    col += alb * lamps(vP, n, thin) + lampShine(vP, reflect(-v, n), gloss) * spec * .5;
    float fr = pow(1. - max(dot(n, v), 0.), 4.);
    col += surround(reflect(-v, n)) * (fr * .75 + .05) * spec;
    col += vec3(1., .97, .86) * pow(max(dot(n, h), 0.), gloss) * spec * (.6 + c) * (thin > 0. ? .25 : 1.) * d;
    return col;
  }`;

const HERO = /* glsl */`
  precision highp float;
  ${WATER}
  varying vec3 vP, vN, vL; varying vec2 vUv; varying float vPart;
  ${LIGHT}
  void main() {
    vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(cameraPosition - vP), alb, col;
    float alpha = 1., grain = texture2D(uNoise, vL.xy * .9).r, side = sign(vL.z);
    if (vPart < .5) {
      float s = vUv.x, y = vUv.y;
      // back: electric blue green, flanks: gold, belly: pale
      float yy = y + (grain - .5) * .35 + s * .12;
      vec3 back = mix(vec3(.004, .100, .290), vec3(.000, .300, .330), smoothstep(1., .55, yy));
      vec3 gold = mix(vec3(1., .58, .015), vec3(.90, .66, .03), smoothstep(.0, .55, yy));
      vec3 belly = vec3(.96, .90, .58);
      alb = mix(belly, gold, smoothstep(-.92, -.42, yy));
      alb = mix(alb, vec3(.10, .56, .25), smoothstep(.16, .48, yy));
      alb = mix(alb, back, smoothstep(.36, .78, yy));
      // head: greener, with blue washes around the eye
      float head = smoothstep(.2, .06, s);
      alb = mix(alb, vec3(.03, .33, .40), head * smoothstep(-.35, .5, y) * .75);
      alb = mix(alb, vec3(.02, .30, .75), head * smoothstep(.56, .70, texture2D(uNoise, vL.xy * vec2(1.6, 2.4)).g) * .8);
      // scattered blue speckles
      vec4 cell = texture2D(uNoise, vL.xy * vec2(.42, .50) + side * .31);
      float big = smoothstep(.27, .13, cell.b), sm = smoothstep(.25, .12, texture2D(uNoise, vL.yx * .95 + .4).b) * smoothstep(.47, .56, cell.g);
      float dots = max(big * smoothstep(.40, .52, cell.r), sm * .8) * smoothstep(.10, .24, s);
      alb = mix(alb, vec3(.0, .20, .72), dots * smoothstep(-1., -.6, y) * .85);
      // real scales: small rounded plates, each overlapping the next one toward the tail
      vec2 q = vec2(vL.y * 25., -vL.x * 21.), id = vec2(0.), f = id; float e = .5;
      for (int i = 1; i >= 0; i--) { float row = floor(q.y * 2.) + float(i); vec2 k = vec2(floor(q.x + .5 * mod(row, 2.)) + .5 - .5 * mod(row, 2.), row * .5); float d = length(q - k); if (d < .5) { e = d; id = vec2(k.x * 2., row); f = q - k; break; } }
      float show = smoothstep(.62, .14, max(fwidth(q.x), fwidth(q.y))) * smoothstep(.13, .27, s) * smoothstep(1., .93, s), each = texture2D(uNoise, id * .173 + .07).a - .5;
      alb *= 1. + (each * .34 - smoothstep(.34, .5, e) * .34) * show;
      n = normalize(n + vec3(-f.y * .55 + each * .16, f.x * .42, 0.) * show * .62 + (grain - .5) * .05);
      float lateral = abs(y - .20 + .16 * smoothstep(.45, .18, s)); alb *= 1. - .22 * smoothstep(.030, .010, lateral) * smoothstep(.2, .3, s);
      // gill cover and mouth
      // the gill cover is a soft plate that lifts off the body; the jaw and cheek have their own gentle folds
      vec2 gp = (vL.xy - vec2(-1.70, -.05)) * vec2(1., .74); float gr = length(gp) + .012 * sin(vL.y * 11. + .6), open = smoothstep(.42, .25, abs(vL.y + .04)) * step(-1.66, vL.x), lip = smoothstep(.030, .0, abs(gr - .345)) * open;
      alb *= 1. - .50 * smoothstep(.0, .055, gr - .335) * smoothstep(.085, .035, gr - .335) * open; n = normalize(n + vec3(gp.x, gp.y, 0.) * lip * 1.1); alb *= 1. + lip * .12;
      float cheek = smoothstep(.028, .0, abs(length((vL.xy - vec2(-1.80, -.05)) * vec2(1., .8)) - .185)) * smoothstep(-.02, -.12, vL.y); alb *= 1. - cheek * .16;
      float my = -.165 - (vL.x + 2.1) * .24 + .05 * smoothstep(-1.95, -1.86, vL.x) * -1., mouth = smoothstep(.013, .002, abs(vL.y - my)) * smoothstep(-1.85, -1.90, vL.x); alb *= 1. - .80 * mouth; n = normalize(n + vec3(0., 1., 0.) * smoothstep(.045, .010, my - vL.y) * step(vL.y, my) * smoothstep(-1.85, -1.92, vL.x) * .5);
      alb *= 1. - .45 * smoothstep(.135, .072, length(vL.xy - vec2(-1.772, -.005)));   // eye socket
      alb *= mix(.74, 1.08, smoothstep(-1., .1, n.y));
      col = shade(alb, n, 120., .95, 0.);
      // pearly sheen that shifts with the angle
      float fr = 1. - max(dot(n, v), 0.);
      col += (0.5 + 0.5 * cos(6.283 * (fr * 1.1 + s * .7 + vec3(.0, .33, .60)))) * vec3(.10, .26, .32) * pow(fr, 1.6) * (.6 + caustics(vP, 2.));
    } else if (vPart > 3.5 && vPart < 4.5) {
      float r = vUv.x;
      alb = mix(vec3(.004), mix(vec3(.95, .66, .12), vec3(.30, .28, .05), smoothstep(.6, .9, r)), smoothstep(.50, .56, r));
      alb = mix(alb, vec3(.01, .03, .05), smoothstep(.88, .97, r));
      col = shade(alb, n, 420., 1.6, 0.);
      col += smoothstep(.17, .09, length(vec2(r * cos(vUv.y * 6.283) + .20, r * sin(vUv.y * 6.283) - .34))) * vec3(1.3, 1.5, 1.45) * down(vP);
    } else {
      // fins: thin, lit from behind, with visible rays
      float rays, u = vUv.x, t = vUv.y; vec3 a, b;
      if (vPart < 1.5) { rays = u * 62. ; a = vec3(.0, .10, .55); b = vec3(.02, .52, .88); }
      else if (vPart < 2.5) { rays = u * 38.; a = vec3(.10, .42, .30); b = vec3(.98, .74, .05); }
      else if (vPart < 3.5) { rays = u * 13.; a = vec3(.10, .45, .55); b = vec3(.12, .62, .90); }
      else { rays = u * 26.; a = vec3(.60, .62, .12); b = vec3(.15, .55, .70); }
      float r = abs(fract(rays) - .5) * 2., line = smoothstep(.45, .95, r);
      float rim = .95 + .035 * r - .05 * texture2D(uNoise, vec2(rays * .07, .5)).r; alpha = clamp((rim - t) / max(fwidth(t), .001) + .5, 0., 1.); if (alpha < .03) discard;   // soft, slightly worn edge
      alb = mix(a, b, smoothstep(.0, .95, t)) * (.80 + .34 * line);
      if (vPart < 1.5) alb = mix(alb, vec3(.0, .05, .30), smoothstep(.26, .16, texture2D(uNoise, vL.xy * vec2(.5, .6)).b) * .6);
      n = normalize(n + vec3((fract(rays) - .5) * .5, 0., 0.));
      col = shade(alb, n, 40., .55, 1.); col += alb * alb * vec3(.9, 1.1, 1.) * pow(max(dot(-v, uSun), 0.) * .6 + .28, 1.5) * (1. - line * .55) * smoothstep(.1, .9, t) * down(vP) * .8;   // light glowing through the skin of the fin
    }
    gl_FragColor = vec4(inWater(col, vP), alpha);
  }`;

const SMALL = /* glsl */`
  precision highp float;
  ${WATER}
  varying vec3 vP, vN, vL; varying vec2 vUv; varying float vPart, vTint;
  ${LIGHT}
  void main() {
    vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
    bool warm = vTint > .5; float t = fract(vTint * 2.), y = vPart < .5 ? vUv.y : 0.;
    vec3 back = warm ? mix(vec3(.95, .20, .06), vec3(.95, .12, .28), t) : mix(vec3(.01, .16, .55), vec3(.02, .34, .62), t);
    vec3 belly = warm ? vec3(1., .55, .20) : vec3(.62, .82, .86);
    vec3 alb = mix(belly, back, smoothstep(-.5, .35, y));
    if (!warm) alb = mix(alb, vec3(.98, .80, .10), smoothstep(.10, .0, abs(y - .28)) * step(vPart, .5));
    if (vPart > 1.5 && vPart < 2.5) alb = warm ? vec3(.98, .42, .10) : vec3(.98, .78, .08);
    if (vPart > 3.5 && vPart < 4.5) alb = vUv.x < .62 ? vec3(.004) : vec3(.8, .8, .6);
    vec3 col = shade(alb, n, 40., .7, vPart > .5 && (vPart < 3.5 || vPart > 4.5) ? 1. : 0.);
    gl_FragColor = vec4(inWater(col, vP), 1.);
  }`;

// the hero can be half in the water and half out (uAir 2): each point then takes the light of the side it is on
const BOTH = HERO.replace(/\buAir\b/g, "air").replace("uOff, air;", "uOff, uAir; float air;").replace("void main() {", "void main() { air = uAir > 1.5 ? smoothstep(-.12, .12, vP.y) > .5 ? 1. : 0. : uAir;");

export function fishMaterial(school) {
  return new T.ShaderMaterial({
    vertexShader: VERT, fragmentShader: school ? SMALL : BOTH, side: T.DoubleSide, alphaToCoverage: !school, defines: school ? { SCHOOL: 1 } : {},
    uniforms: { ...shared, ...(school ? {} : { uAir: { value: 0 } }), uPhase: { value: 0 }, uAmp: { value: 1 }, uTurn: { value: 0 }, uLen: { value: school ? 0.72 : 4.2 } },
  });
}
