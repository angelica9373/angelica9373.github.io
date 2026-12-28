// ============================================================
// The journey: puts the fish in each place, moves the camera and
// adds the lens effects. main.js tells it which page you are on
// (a number, 0 = first page) and where the cursor is.
// ============================================================
import * as T from "./vendor/three.js";
import { PERIOD, SUN, SKY_SUN, WATERISH, SKY, STORE, shared, WATER, causticTexture, noiseTexture, slopeTexture, clamp, lerp, smooth, rng } from "./kit.js";
import { heroGeometry, smallGeometry, fishMaterial } from "./fish.js";
import { buildReef, height, mound, Shape, V } from "./reef.js";
import { buildSurface, swell } from "./surface.js";
import { buildCrabs } from "./crab.js";
import { buildStore, AISLE, COUNTER_X } from "./store.js";

// ---------- camera shots: one per page, blended by scroll ----------
// y: how deep. dist / around / lift: camera distance, angle around the fish
// (negative = in front, positive = behind) and height. at / tall: where the
// fish rests on wide and tall screens (-1 to 1). T: changes for tall screens.
const SHOTS = [
  { y: 0.5, dist: 5.4, around: 0.0, lift: 0.13, at: [0.42, -0.16], tall: [0.0, 0.22], blur: 0.75, T: { dist: 5.8 } },         // 0 surface, otter
  { y: -8.0, dist: 8.8, around: -0.36, lift: -0.06, at: [0.38, 0.04], tall: [-0.05, 0.46], blur: 0.6 },                       // 1 open ocean, About
  { y: -17.0, dist: 8.8, around: 0.24, lift: 0.15, at: [0.38, 0.12], tall: [-0.10, 0.52], blur: 0.35 },                       // 2 reef, experience
  { y: -16.4, dist: 9.4, around: -0.40, lift: 0.20, at: [0.40, 0.10], tall: [-0.02, 0.52], blur: 0.35 },                      // 3 reef, earlier roles
  { y: -8.5, dist: 10.2, around: 0.10, lift: -0.10, at: [0.48, 0.0], tall: [0.18, 0.44], blur: 0.7 },                          // 4 the catch
  { y: 3.7, dist: 13.0, around: 0.30, lift: 0.10, at: [0.42, -0.24], tall: [0.0, 0.28], blur: 0.5, T: { dist: 14.5 } },       // 5 to 9 grocery store
  { y: 3.7, dist: 12.2, around: -0.34, lift: 0.13, at: [0.44, -0.22], tall: [0.0, 0.28], blur: 0.5, T: { dist: 14.5 } },
  { y: 3.7, dist: 13.4, around: 0.20, lift: 0.20, at: [0.42, -0.20], tall: [0.0, 0.28], blur: 0.5, T: { dist: 14.5 } },
  { y: 3.7, dist: 12.4, around: -0.22, lift: 0.08, at: [0.44, -0.24], tall: [0.0, 0.28], blur: 0.5, T: { dist: 14.5 } },
  { y: 3.7, dist: 13.0, around: 0.34, lift: 0.14, at: [0.42, -0.22], tall: [0.0, 0.28], blur: 0.5, T: { dist: 14.5 } },
  { y: 4.3, dist: 9.8, around: -0.16, lift: 0.24, at: [0.42, -0.12], tall: [0.0, 0.34], blur: 0.6, T: { dist: 12 } },         // 10 seafood counter
  { y: -21.0, dist: 9.6, around: 0.0, lift: 0.17, at: [0.40, 0.46], tall: [-0.05, 0.70], blur: 0.3, T: { y: -24.0, lift: 0.42, dist: 10.5 } }, // 11 ocean floor, crabs
  { y: -7.0, dist: 8.2, around: 0.42, lift: -0.30, at: [0.42, 0.10], tall: [0.0, 0.44], blur: 0.5 },                          // 12 home
];
const LAST = SHOTS.length - 1, CATCH = 4, SHOP = 5, COUNTER = 10, FLOOR = 11;
// between the ocean and the store the camera leaves one place and enters the other
const LEAVE = { [CATCH]: { y: -1.2, around: 0.25, lift: -0.3 }, [COUNTER]: { y: 6.5, dist: 7.5 } };
const ENTER = { [SHOP]: { dist: 17, around: 0.95 }, [FLOOR]: { y: -10, lift: -0.1 } };

const QUAD = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export function createOcean(canvas, { light, reduced }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.autoClear = false;
  shared.uCaus.value = causticTexture(); shared.uNoise.value = noiseTexture(); shared.uSlope.value = slopeTexture(shared.uNoise.value);

  const scene = new T.Scene(), camera = new T.PerspectiveCamera(42, 1, 0.15, 700);
  const add = (geo, mat, opts = {}) => { const m = new T.Mesh(geo, mat); m.frustumCulled = false; Object.assign(m, opts); scene.add(m); return m; };
  const mat = (o) => new T.ShaderMaterial({ ...o, uniforms: { ...shared, ...o.uniforms } });

  // ---------- open water behind everything ----------
  add(new T.PlaneGeometry(2, 2), mat({
    depthWrite: false, depthTest: false, uniforms: { uInv: { value: new T.Matrix4() } },
    vertexShader: `varying vec3 vD; uniform mat4 uInv; void main() { vec4 p = uInv * vec4(position.xy, 1., 1.); vD = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `precision highp float; ${WATER} varying vec3 vD; void main() { gl_FragColor = vec4(surround(normalize(vD)), 1.); }`,
  }), { renderOrder: -10, onBeforeRender(r, s, c) { this.material.uniforms.uInv.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse); } });

  // ---------- the surface, seen from below ----------
  const surface = add(new T.PlaneGeometry(260, 260).rotateX(Math.PI / 2), mat({
    side: T.DoubleSide,
    vertexShader: `varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `precision highp float; ${WATER} varying vec3 vP;
      float h(vec2 p) { return texture2D(uNoise, p * .013 + uT * vec2(.010, .006)).r * 1.6 + texture2D(uNoise, p.yx * .031 - uT * vec2(.013, .017)).g * .8 + texture2D(uNoise, p * .085 + uT * vec2(-.02, .024)).r * .28; }
      void main() {
        vec2 q = vP.xz - vec2(uOff, 0.); float e = .22, a = h(q);
        vec3 n = normalize(vec3((a - h(q + vec2(e, 0.))) / e, 1.4, (a - h(q + vec2(0., e))) / e));
        vec3 v = normalize(vP - cameraPosition); float c = dot(v, n);
        // looking up through the bright window, or seeing the deep reflected
        float win = smoothstep(.52, .74, c); vec3 r = reflect(v, -n);
        vec3 sky = vec3(.42, .86, .92) + vec3(1.6, 1.5, 1.1) * pow(max(dot(normalize(v + (n - vec3(0., 1., 0.)) * .55), uSun), 0.), 60.);
        vec3 col = mix(waterColor(normalize(vec3(r.x, -abs(r.y), r.z)), cameraPosition.y) * 1.25, sky, win);
        col += vec3(.5, .9, .85) * pow(clamp(a - 1.28, 0., 1.), 2.) * 3.;
        float d = length(vP - cameraPosition);
        gl_FragColor = vec4(mix(waterColor(v, cameraPosition.y), col, exp(-pow(d * .026, 1.4))), 1.);
      }`,
  }), { renderOrder: -5 });

  // ---------- above the water ----------
  const above = buildSurface(light); above.group.forEach((o) => scene.add(o));

  // ---------- reef ----------
  const reef = buildReef(light); reef.objs.forEach((o) => scene.add(o));

  // ---------- the hero ----------
  const heroMat = fishMaterial(false), hero = add(heroGeometry(), heroMat); hero.matrixAutoUpdate = false;
  const pos = new T.Vector3(0, -5, 0), vel = new T.Vector3(), head = new T.Vector3(-1, 0, 0);
  let phase = 0, turn = 0, roll = 0, dart = 0;

  // ---------- the lure: a shiny spoon with a hook, on a long line ----------
  const lure = (() => {
    const s = new Shape(), k = (pts, r, a) => s.tube(pts.map((p, i) => [V(...p), Array.isArray(r) ? r[i] : r, a]), 10, true);
    k([[0, 40, 0], [0, 0.42, 0]], 0.008, 0); k([[0, 0.44, 0], [0, 0.34, 0], [0, 0.18, 0], [0, 0, 0], [0, -0.16, 0], [0, -0.24, 0]], [0.02, 0.06, 0.115, 0.13, 0.08, 0.02], 1);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.28 + 0.5, c = Math.cos(a), d = Math.sin(a); k(Array.from({ length: 9 }, (_, j) => { const t = (j / 8) * 3.7, q = 0.1 - Math.cos(t) * 0.1; return j === 0 ? [0, -0.24, 0] : [c * q, -0.40 - Math.sin(t) * 0.1, d * q]; }), [0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.016, 0.012, 0.004], 2); }
    const g = s.geometry(), m = add(g, mat({
      side: T.DoubleSide, vertexShader: `attribute float aA; varying vec3 vP, vN, vO; varying float vA; void main() { vA = aA; vO = position; vec3 q = position; if (aA > .5 && aA < 1.5) q.z *= .32; vec4 p = modelMatrix * vec4(q, 1.); vP = p.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: `precision highp float; ${WATER} varying vec3 vP, vN, vO; varying float vA; void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vP), r = reflect(-v, n);
        vec3 a = vA < .5 ? vec3(.8, .95, 1.) : vA < 1.5 ? mix(vec3(1., .20, .05), vec3(1., .72, .10), smoothstep(-.1, .25, vO.y)) : vec3(.75, .8, .82); float s = pow(max(dot(r, uSun), 0.), 14.);
        vec3 c = a * (.35 + .8 * max(dot(n, uSun), 0.) * (.6 + caustics(vP, 1.)) + surround(r) * 1.4 + s * 3.); if (vA < .5) c = a * .75; gl_FragColor = vec4(inWater(c, vP), 1.); }`,
    })); return m;
  })();
  const crabs = buildCrabs(); crabs.forEach((c) => scene.add(c.mesh));
  // a sandy clearing in the reef for the crabs
  let clearing = 0; { let best = 1e9; for (let o = 0; o < PERIOD; o += 2) { let v = 0; for (let x = -2; x <= 8; x += 2) for (let z = -1; z <= 4; z += 1.5) v += mound(x - o + PERIOD * 4, z); if (v < best) { best = v; clearing = o; } } }
  let store = null; const openStore = () => { if (!store) { store = buildStore(light); store.uMirror.value = mirror.texture; resize(); renderer.compile(store.scene, camera); } return store; };

  // ---------- small fish: three schools that keep formation and scatter from you ----------
  const SCHOOLS = [
    { n: 54, warm: 0, at: [-9, 1.6, -9], size: [2.6, 0.9, 1.6], scale: 1 },
    { n: 44, warm: 1, at: [3, -15.8, -4.6], size: [3.2, 0.9, 1.5], scale: 0.62, fixed: true },
    { n: 60, warm: 0, at: [9, -12, -17], size: [5, 1.4, 3], scale: 1.05, fixed: true },
  ];
  const small = [], sr = rng(5);
  SCHOOLS.forEach((s, k) => { const n = light ? Math.round(s.n * 0.6) : s.n; for (let i = 0; i < n; i++) small.push({ s, k, o: new T.Vector3((sr() + sr() - 1) * s.size[0], (sr() + sr() - 1) * s.size[1], (sr() + sr() - 1) * s.size[2]), p: null, v: new T.Vector3(-1, 0, 0), ph: sr() * 6, f: 0.8 + sr() * 0.5, z: s.scale * (0.8 + sr() * 0.45) }); });
  const swim = new T.InstancedBufferAttribute(new Float32Array(small.length * 3), 3); swim.setUsage(T.DynamicDrawUsage);
  const smallGeo = smallGeometry(); smallGeo.setAttribute("aSwim", swim);
  const smallMat = fishMaterial(true), shoal = new T.InstancedMesh(smallGeo, smallMat, small.length); shoal.frustumCulled = false; shoal.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(shoal);
  small.forEach((f, i) => { swim.array[i * 3 + 1] = f.s.warm * 0.5 + sr() * 0.49; });

  // ---------- drifting specks ----------
  const specks = new T.BufferGeometry(), nS = light ? 500 : 1100, sp = new Float32Array(nS * 3); for (let i = 0; i < nS * 3; i++) sp[i] = sr();
  specks.setAttribute("position", new T.BufferAttribute(sp, 3));
  const speckMat = mat({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uPx: { value: 1 } },
    vertexShader: `uniform float uT, uOff, uPx; varying float vA; void main() {
      vec3 b = vec3(26., 16., 26.), p = position * b + vec3(uOff + sin(uT * .3 + position.z * 40.) * .3, uT * .07, cos(uT * .23 + position.x * 40.) * .3);
      p = mod(p - cameraPosition + b * .5, b) - b * .5 + cameraPosition; vec4 v = viewMatrix * vec4(p, 1.); float d = -v.z;
      float near = smoothstep(4.5, .8, d); gl_PointSize = uPx * (1.1 + position.y * 1.3 + near * 13.) * 7. / max(d, 1.2) ; vA = (.16 + .5 * position.x * position.x) * smoothstep(13., 5., d) * mix(1., .10, near) * step(.4, d) * step(p.y, -.2);
      gl_Position = projectionMatrix * v; }`,
    fragmentShader: `precision highp float; varying float vA; void main() { float r = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.55, .95, .95) * vA * smoothstep(.5, .28, r), 1.); }`,
  });
  const dust = new T.Points(specks, speckMat); dust.frustumCulled = false; dust.renderOrder = 5; scene.add(dust);

  // ---------- bubbles: a trail behind the cursor, a burst on click ----------
  const NB = 220, bub = Array.from({ length: NB }, () => ({ p: new T.Vector3(0, 99, 0), v: new T.Vector3(), r: 0, t: 9, life: 1 })); let nextB = 0;
  const bGeo = new T.BufferGeometry(), bP = new T.BufferAttribute(new Float32Array(NB * 4), 4); bP.setUsage(T.DynamicDrawUsage);
  bGeo.setAttribute("position", new T.BufferAttribute(new Float32Array(NB * 3), 3)); bGeo.setAttribute("aB", bP);
  const bubMat = mat({
    transparent: true, // writes depth on purpose, so the lens blur keeps bubbles sharp
    uniforms: { uPx: { value: 1 } },
    vertexShader: `attribute vec4 aB; uniform float uPx; varying vec3 vP; varying float vR; void main() { vec4 v = viewMatrix * vec4(aB.xyz, 1.); vP = aB.xyz; vR = aB.w; gl_PointSize = uPx * aB.w * 2. / max(-v.z, .5); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `precision highp float; ${WATER} varying vec3 vP; varying float vR; void main() {
      if (vR < .001) discard; vec2 q = gl_PointCoord * 2. - 1.; float r = length(q); if (r > 1.) discard;
      float rim = smoothstep(.55, .98, r), hi = smoothstep(.24, .10, length(q - vec2(-.38, -.42))), lo = smoothstep(.30, .05, length(q - vec2(.36, .46))) * .5;
      vec3 c = mix(vec3(.30, .80, .88), vec3(.85, 1., 1.), rim) + hi * 1.6; float a = (rim * .62 + hi + lo * .5 + .07) * smoothstep(1., .93, r);
      gl_FragColor = vec4(inWater(c, vP), min(a, 1.)); }`,
  });
  const bubbles = new T.Points(bGeo, bubMat); bubbles.frustumCulled = false; bubbles.renderOrder = 6; scene.add(bubbles);
  const blow = (p, r, push, drop = false) => { const b = bub[nextB = (nextB + 1) % NB]; b.p.copy(p); b.v.set((Math.random() - 0.5) * push, Math.random() * push * (drop ? 1.5 : 0.6), (Math.random() - 0.5) * push); b.drop = drop; b.r = r; b.t = 0; b.life = 1.6 + Math.random() * 2.2; };

  // ---------- lens: light shafts, soft focus, glow, colour ----------
  const cam2 = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(); quad.frustumCulled = false; qs.add(quad);
  const rt = (o = {}) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, ...o });
  const main = rt({ depthBuffer: true, samples: light ? 2 : 4 }); main.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
  const far1 = rt(), far2 = rt(), glow1 = rt(), glow2 = rt(), shafts = rt(), mirror = rt({ depthBuffer: true });
  const post = (frag, uniforms) => new T.ShaderMaterial({ vertexShader: QUAD, fragmentShader: `precision highp float; varying vec2 vUv; ${frag}`, uniforms, depthTest: false, depthWrite: false });
  const lens = { uFocus: { value: 8 }, uBlur: { value: 1 } }, tex = (t) => ({ value: t.texture });
  const DEPTH = `uniform sampler2D tD; uniform float uFocus, uBlur; float dist(vec2 u) { float z = texture2D(tD, u).r * 2. - 1.; return 2. * .15 * 700. / (700.15 - z * 699.85); }
    float coc(float d) { return clamp(max(smoothstep(uFocus + 3., uFocus + 24., d), smoothstep(uFocus - 2.2, uFocus * .25, d)), 0., 1.) * uBlur; }`;
  const pFar = post(`uniform sampler2D tA; uniform vec2 uTx; ${DEPTH} void main() { vec4 s = vec4(0.); for (int i = 0; i < 4; i++) { vec2 u = vUv + uTx * (vec2(i & 1, i >> 1) * 2. - 1.); float w = coc(dist(u)) + .002; s += vec4(min(texture2D(tA, u).rgb, vec3(6.)) * w, w); } gl_FragColor = s * .25; }`, { tA: tex(main), tD: { value: main.depthTexture }, uTx: { value: new T.Vector2() }, ...lens });
  const pBlur = post(`uniform sampler2D tA; uniform vec2 uTx; void main() { vec4 s = texture2D(tA, vUv) * .204; s += (texture2D(tA, vUv + uTx * 1.4) + texture2D(tA, vUv - uTx * 1.4)) * .304; s += (texture2D(tA, vUv + uTx * 3.3) + texture2D(tA, vUv - uTx * 3.3)) * .094; gl_FragColor = s; }`, { tA: { value: null }, uTx: { value: new T.Vector2() } });
  const pGlow = post(`uniform sampler2D tA; void main() { vec3 c = min(texture2D(tA, vUv).rgb, vec3(4.)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.75, 1.7, l), 1.); }`, { tA: tex(main) });
  const pShaft = post(`${WATER} ${DEPTH} uniform mat4 uInv; uniform vec3 uEye; uniform float uSeed;
    void main() {
      vec4 p = uInv * vec4(vUv * 2. - 1., 1., 1.); vec3 d = normalize(p.xyz / p.w - uEye); vec4 f = uInv * vec4(0., 0., 1., 1.); float len = min(dist(vUv) / max(dot(d, normalize(f.xyz / f.w - uEye)), .2), 34.);
      if (d.y > .001) len = min(len, -uEye.y / d.y);
      float j = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)) + uSeed)), s = 0.;
      for (int i = 0; i < 16; i++) { float t = (float(i) + j) / 16.; t *= t; float r = len * t; vec3 q = uEye + d * r;
        vec2 g = q.xz + uSun.xz / uSun.y * -q.y; g.x -= uOff;
        float a = textureLod(uCaus, g / 21. + vec2(.006, .003) * uT, 3.2).r, b = textureLod(uCaus, g.yx / 33. - vec2(.004, .007) * uT, 3.).r;
        s += smoothstep(.075, .30, a * b * 2.4) * exp(-r * .052) * smoothstep(1.5, 9., r) * exp(q.y * .055) * (2. * t + .06) * len / 16.; }
      float ph = .75 + .8 * smoothstep(-.3, .6, d.y);
      gl_FragColor = vec4(vec3(.42, .86, .84) * s * ph * .075, 1.);
    }`, { ...shared, ...lens, tD: { value: main.depthTexture }, uInv: { value: new T.Matrix4() }, uEye: { value: camera.position }, uSeed: { value: 0 } });
  const pOut = post(`uniform sampler2D tA, tF, tG, tS; uniform float uT, uAsp, uShaft, uWipe, uDry; uniform vec2 uCur; uniform sampler2D uNoise; ${DEPTH}
    vec3 film(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    void main() {
      vec3 c = texture2D(tA, vUv).rgb; vec4 f = texture2D(tF, vUv); c = mix(c, f.rgb / max(f.a, 1e-4), smoothstep(.02, .75, coc(dist(vUv))));
      c += texture2D(tS, vUv).rgb * uShaft + texture2D(tG, vUv).rgb * .55;
      vec2 q = (vUv - uCur) * vec2(uAsp, 1.); c *= 1. + .22 * exp(-dot(q, q) * 26.) * (1. - uDry * .6);        // the water brightens around your cursor
      if (uWipe > .001) { // a rush of foam between places
        vec2 w = vec2(vUv.x * uAsp, vUv.y); float a = texture2D(uNoise, w * .55 + vec2(0., -uT * .35)).r, b = texture2D(uNoise, w * .9 + vec2(uT * .05, -uT * .6)).b, k = texture2D(uNoise, w * 2.1 - vec2(0., uT * .9)).b;
        float m = smoothstep(1.08 - uWipe * 1.4, 1.36 - uWipe * 1.4, a * .75 + (1. - b) * .25 + .15 * (.5 - abs(vUv.y - .5))); c = mix(c, mix(vec3(.02, .26, .36), vec3(.55, .86, .88), clamp(a * 1.5 - .45 + (1. - k) * .30 - b * .35, 0., 1.)), m); }
      c = film(c * mix(1.2, 1.0, uDry)); float l = dot(c, vec3(.2, .7, .1)); c = mix(vec3(l), c, 1.16);
      vec2 v = vUv - .5; c *= 1. - dot(v, v) * .55;
      c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
      c += (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)) + uT)) - .5) / 160.;
      gl_FragColor = vec4(c, 1.);
    }`, { tA: tex(main), tF: tex(far1), tG: tex(glow1), tS: tex(shafts), tD: { value: main.depthTexture }, uT: shared.uT, uAsp: { value: 1 }, uShaft: { value: 1 }, uWipe: { value: 0 }, uDry: { value: 0 }, uNoise: shared.uNoise, uCur: { value: new T.Vector2(-9, -9) }, ...lens });
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qs, cam2); };
  const blur = (a, b, k) => { for (const [s, d, x, y] of [[a, b, k, 0], [b, a, 0, k]]) { pBlur.uniforms.tA.value = s.texture; pBlur.uniforms.uTx.value.set(x / s.width, y / s.height); pass(pBlur, d); } };

  // ---------- size and quality ----------
  let W = 1, H = 1, quality = 1, tall = false;
  const cap = light ? 1.5 : 1.75;
  function resize() {
    W = innerWidth; H = canvas.clientHeight || innerHeight; tall = W / H < 0.85;
    const pr = Math.min(devicePixelRatio || 1, cap) * quality; renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    const w = Math.max(2, Math.round(W * pr)), h = Math.max(2, Math.round(H * pr)), q = (t, k) => t.setSize(Math.ceil(w / k), Math.ceil(h / k));
    main.setSize(w, h); q(far1, 3); q(far2, 3); q(glow1, 6); q(glow2, 6); q(shafts, light ? 4 : 3); q(mirror, 2); store?.uRes.value.set(w, h);
    pFar.uniforms.uTx.value.set(0.9 / w, 0.9 / h); pOut.uniforms.uAsp.value = W / H;
    camera.aspect = W / H; camera.fov = tall ? 52 : 42; camera.updateProjectionMatrix();
    speckMat.uniforms.uPx.value = pr * H / 900; bubMat.uniforms.uPx.value = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }

  // ---------- state ----------
  const cursor = { x: 0, y: 0, on: 0, sx: 0, sy: 0 }, look = new T.Vector3(), tmp = new T.Vector3(), tmp2 = new T.Vector3(), side = new T.Vector3(), up = new T.Vector3(), M = new T.Matrix4(), aim = new T.Vector3(), soft = new T.Vector3(), lastAim = new T.Vector3(), prev = new T.Vector3(), right = new T.Vector3(), top = new T.Vector3();
  let chapter = 0, time = 0, off = 0, lastChapter = 0, frames = 0, slow = 0, wag = 0, step = 1 / 60, place = -1, fresh = true, wipe = 0, veil = 0, veilTo = 0, waterline = 0, leapT = 3, wet = false, picked = -1, hover = -1, ripT = 0;
  const shot = {}, KEYS = ["y", "dist", "around", "lift", "blur", "ax", "ay"];
  const read = (i, more = {}) => { const s = { ...SHOTS[i], ...(tall ? { dist: SHOTS[i].dist * 1.35, ...SHOTS[i].T } : 0), ...more }, p = tall ? s.tall : s.at; s.ax = p[0]; s.ay = p[1]; return s; };
  function frameShot(c) {
    const i = Math.min(LAST - 1, Math.floor(c)), t = c - i; let a = read(i), b = read(i + 1), k = smooth(0, 1, t);
    if (LEAVE[i]) { if (t < 0.5) { b = read(i, LEAVE[i]); k = smooth(0, 0.5, t); } else { a = read(i + 1, ENTER[i + 1]); k = smooth(0.5, 1, t); } }
    for (const n of KEYS) shot[n] = lerp(a[n], b[n], k);
  }
  // half the height of the view at a given distance
  const half = (d) => Math.tan((camera.fov * Math.PI) / 360) * d;
  // the point under a screen position, on a plane through the look point that faces the camera
  const onPlane = (x, y, out) => { const h = half(shot.dist); return out.copy(look).addScaledVector(right, x * h * camera.aspect).addScaledVector(top, y * h); };
  const setFish = () => { tmp.copy(head).negate(); up.set(0, 1, 0); if (Math.abs(head.y) > 0.98) up.set(1, 0, 0); side.crossVectors(tmp, up).normalize(); up.crossVectors(side, tmp); tmp2.copy(up).multiplyScalar(Math.cos(roll)).addScaledVector(side, Math.sin(roll)); side.crossVectors(tmp, tmp2); M.makeBasis(tmp, tmp2, side).setPosition(pos); hero.matrix.copy(M); hero.matrixWorld.copy(M); };
  const ease = (r) => 1 - Math.exp(-step * r);

  function update(dt, target) {
    step += (dt - step) * 0.25; dt = step;                            // even out uneven frames, so motion stays smooth
    time += dt; chapter += (target - chapter) * ease(8); if (Math.abs(target - chapter) < 1e-4) chapter = target;
    const c = clamp(chapter, 0, LAST), dive = clamp((c - lastChapter) / dt, -3, 3); lastChapter = c; frameShot(c);
    veil += (veilTo - veil) * ease(9); cursor.on = Math.max(0, cursor.on - dt / 5); const k = smooth(0, 0.35, cursor.on), calm = reduced ? 0 : 1;
    cursor.sx += (cursor.x * k - cursor.sx) * ease(5); cursor.sy += (cursor.y * k - cursor.sy) * ease(5);

    // which place are we in?
    const inStore = c >= CATCH + 0.5 && c < COUNTER + 0.5; if (inStore) openStore();
    const cartX = -clamp(c - SHOP, 0, 4) * AISLE - smooth(COUNTER - 1, COUNTER, c) * (Math.abs(COUNTER_X) - 4 * AISLE - 11.5);

    // ---------- camera ----------
    const az = shot.around + calm * (Math.sin(time * 0.17) * 0.05 + cursor.sx * 0.07), el = shot.lift + calm * (Math.sin(time * 0.13) * 0.02 - cursor.sy * 0.04);
    tmp.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    right.set(Math.cos(az), 0, -Math.sin(az)); top.crossVectors(tmp, right);
    // in the ocean the fish moves within the view; on land the view is placed around the subject
    const jump = smooth(COUNTER - 0.55, COUNTER - 0.05, c), offset = inStore ? 1 : 1 - smooth(0, 0.8, c);
    look.set(inStore ? lerp(cartX, COUNTER_X, smooth(COUNTER - 1, COUNTER, c)) : 0, shot.y, 0);
    look.addScaledVector(right, -shot.ax * half(shot.dist) * camera.aspect * offset).addScaledVector(top, -shot.ay * half(shot.dist) * offset);
    camera.position.copy(tmp).multiplyScalar(shot.dist).add(look); camera.lookAt(look); camera.updateMatrixWorld();

    const now = inStore ? STORE : camera.position.y > 0.05 ? SKY : WATERISH;
    if (now !== place) {
      place = now; fresh = true; shared.uAir.value = now; shared.uSun.value.copy(now === SKY ? SKY_SUN : SUN); (now === STORE ? store.scene : scene).add(hero);
      above.group.forEach((o) => { o.visible = now === SKY; }); surface.visible = shoal.visible = dust.visible = now === WATERISH; reef.objs.forEach((o) => { o.visible = now === WATERISH; });
    }
    const cross = Math.exp(-Math.pow((camera.position.y - 0.05) / 0.55, 2)) * (inStore ? 0 : 1), pass45 = Math.max(0, 1 - Math.abs(c - CATCH - 0.5) / 0.2), pass1011 = Math.max(0, 1 - Math.abs(c - COUNTER - 0.5) / 0.2);
    wipe = Math.max(cross * (c < 1 ? 1 : 0), smooth(0, 0.8, pass45), smooth(0, 0.8, pass1011), veil);

    // ---------- the water moves past; it holds still at the crab clearing ----------
    const still = smooth(0.75, 0.25, Math.abs(c - FLOOR)), speed = ((reduced ? 0.5 : 1.8) + Math.min(Math.abs(dive) * 2.2, 5) + dart * 2.5) * (1 - still);
    if (c > COUNTER + 0.5 && still > 0) { const want = clearing + PERIOD * Math.round((off - clearing) / PERIOD); if (fresh || still === 1) off = want; else off += (want - off) * ease(3); } else off += speed * dt;
    shared.uT.value = time % 3600; shared.uOff.value = off % (PERIOD * 40);
    const o = ((off % PERIOD) + PERIOD) % PERIOD; reef.ground.forEach((g, i) => { g.position.x = o + (i - 2) * PERIOD; g.updateMatrixWorld(); });

    // ---------- the fish ----------
    dart = Math.max(0, dart - dt * 1.5); let effort = 0.7, flow = 1;
    const hooked = c < SHOP ? smooth(CATCH + 0.06, CATCH + 0.3, c) : 0, nearLure = place === WATERISH ? smooth(0.55, 0.2, Math.abs(c - CATCH)) : 0; prev.copy(pos);
    if (place === WATERISH) {
      // resting path: a slow S from side to side, or your cursor
      const weave = calm * Math.sin(time * 0.85), wx = shot.ax + calm * (Math.sin(time * 0.29) * 0.09), wy = shot.ay + calm * Math.sin(time * 0.41 + 1) * 0.07;
      const minX = tall ? -0.6 : 0.02, cx = clamp(cursor.x, minX, 0.86), cy = clamp(cursor.y, tall ? 0.05 : -0.72, 0.8), follow = k * (1 - hooked) * (still > 0.5 ? 0.35 : 1);
      onPlane(lerp(wx, cx, follow), lerp(wy, cy, follow), aim); aim.addScaledVector(tmp.set(0, 0, 1), Math.sin(time * 0.85 - 0.9) * 0.55 * calm);
      // the lure hangs where your cursor is, and the fish wants it
      lure.visible = nearLure > 0; if (lure.visible) {
        onPlane(lerp(tall ? -0.45 : 0.1, clamp(cursor.x, tall ? -0.8 : -0.05, 0.6), k * (1 - hooked)), lerp(shot.ay + 0.04, cy, k * (1 - hooked)) + (1 - nearLure) * 1.6, tmp); tmp.x += Math.sin(time * 1.1) * 0.08; tmp.y += Math.sin(time * 1.7) * 0.06;
        if (fresh) lure.position.copy(tmp); lure.position.lerp(tmp, ease(6)); lure.rotation.set(Math.sin(time * 1.3) * 0.12, time * 1.9, Math.sin(time * 1.1) * 0.16);
        aim.lerp(tmp.copy(lure.position).add(tmp2.set(lerp(2.75, 0.35, hooked) + Math.sin(time * 1.4) * 0.3, lerp(-0.1, -2.1, hooked), 0)), nearLure);
      }
      if (fresh) { pos.copy(aim); if (c > COUNTER) pos.y += 5; vel.set(0, 0, 0); soft.copy(aim); }
      soft.lerp(aim, ease(7 + dart * 14)); vel.addScaledVector(tmp.copy(soft).sub(pos), (6 + dart * 16) * dt).multiplyScalar(Math.exp(-dt * (3.6 + dart * 2))); pos.addScaledVector(vel, dt);
      // always swimming forward, bending toward where it is going
      const home = smooth(FLOOR + 0.3, LAST, c); tmp.set(-2.6, home * 1.0, weave * 1.05).addScaledVector(vel, 1.05); tmp.y -= dive * 0.8 * (1 - hooked); tmp.y *= 0.8;
      if (vel.x > 0.6) tmp.addScaledVector(tmp2.copy(camera.position).sub(pos).normalize(), Math.min(vel.x, 3) * 0.9);   // turn around facing you
      tmp.normalize().lerp(tmp2.set(-0.12 + Math.sin(time * 9) * 0.22, 1, Math.cos(time * 7) * 0.2), hooked).normalize();
      if (hooked > 0) lure.position.lerp(tmp2.copy(pos).addScaledVector(head, 2.2), hooked);
      side.copy(head); if (fresh) head.copy(tmp); head.lerp(tmp, ease(3.8)).normalize(); effort = 0.78 + vel.length() * 0.11 + Math.abs(dive) * 0.25 + dart * 0.6 + hooked * 0.6;
    } else if (place === SKY) {
      // now and then the mahi-mahi leaps behind the otter
      lure.visible = false; leapT += dt; if (leapT > 5.4) leapT = 0; const u = leapT / 1.35, X = tall ? 1.0 : 6.2, Z = -10, at = (q, out) => out.set(X + 2.6 - q * 5.4, -1.5 + 13.2 * q * (1 - q), Z);
      if (u < 1.05) { at(u, pos); at(u + 0.02, tmp); side.copy(head); head.copy(tmp).sub(pos).normalize(); } else pos.set(0, -30, 0);
      const isWet = pos.y < swell(pos.x, pos.z, time); if (isWet !== wet && u < 1.05) { above.ripple(pos.x, pos.z); for (let i = 0; i < 40; i++) blow(tmp.set(pos.x + (Math.random() - 0.5) * 0.9, 0.12, pos.z + (Math.random() - 0.5) * 0.5), 0.015 + Math.random() ** 2 * 0.06, 3.6, true); } wet = isWet; effort = 1.3;
    } else {
      // riding on ice through the store, then a jump to the counter, then away
      lure.visible = false; side.copy(head); flow = 0.42; const flop = Math.max(0, Math.sin(time * 0.9)) ** 8 * calm, out = smooth(COUNTER + 0.06, COUNTER + 0.5, c), cy = 4.02 + flop * 0.12 + dart * 0.5;
      pos.set(lerp(cartX - 0.1, COUNTER_X - 0.1, jump), lerp(cy, store.bed(0.35) + 0.42 + flop * 0.12 + dart * 0.5, jump) + Math.sin(jump * Math.PI) * 3.4, lerp(0, 0.35, jump)); pos.x -= out * 2.5; pos.y += out * 7.5; pos.z += out * 3;
      head.set(-1, Math.sin(time * 2.2) * 0.03 + Math.cos(Math.min(jump, 1) * Math.PI) * Math.sin(jump * Math.PI) * 0.7 + out * 1.5 + dart * Math.sin(time * 16) * 0.2, 0.12 + Math.sin(time * 1.1) * 0.05 + out * 0.5).normalize();
      effort = 0.34 + flop * 0.9 + Math.sin(jump * Math.PI) * 1.1 + out * 1.2 + dart * 0.9; flow = 0.42 + flop + jump * (1 - jump) * 3 + out + dart;
      store.cart.position.x = cartX; store.cart.rotation.z = clamp(dive, -1.5, 1.5) * -0.012; store.uCart.value.set(cartX, 0, 0);
      // goods react to the cursor
      tmp.set(cursor.sx, cursor.sy, 0.5).unproject(camera).sub(camera.position).normalize(); const d = (store.SHELF_Z - camera.position.z) / tmp.z; tmp.multiplyScalar(d).add(camera.position); store.uPick.value.set(tmp.x, tmp.y, d > 0 ? k * calm : 0);
    }
    const yaw = clamp((side.z * head.x - side.x * head.z) / dt, -4, 4);
    turn += (clamp(yaw * 0.40, -0.9, 0.9) - turn) * ease(4.5); roll += (clamp(yaw * 0.17, -0.45, 0.45) - roll) * ease(3.5);
    wag += (clamp(effort, 0.3, 1.8) - wag) * ease(4); phase += dt * (1.7 + wag * 3.9) * flow * (reduced ? 0.5 : 1);
    heroMat.uniforms.uPhase.value = phase; heroMat.uniforms.uAmp.value = wag; heroMat.uniforms.uTurn.value = turn; setFish();

    // ---------- neighbours ----------
    if (place === SKY) {
      tmp.set(cursor.x, cursor.y, 0.5).unproject(camera).sub(camera.position).normalize(); const d = -camera.position.y / tmp.y; ripT -= dt;
      if (cursor.on > 0.95 && d > 0 && d < 40 && ripT < 0) { tmp.multiplyScalar(d).add(camera.position); if (tmp.distanceTo(lastAim) > 0.25) { above.ripple(tmp.x, tmp.z); lastAim.copy(tmp); ripT = 0.13; } }
      above.update(dt, time, (cursor.sx - shot.ax * k) * 1.2, (cursor.sy - shot.ay * k) * 1.2, smooth(0.42, 0.1, c));
    }
    if (place === WATERISH) {
      onPlane(cursor.x, cursor.y, tmp2); const touch = cursor.on > 0.6;
      small.forEach((f, i) => {
        const s = f.s, w = time * 0.35 + f.ph; aim.set(s.at[0] + Math.sin(time * 0.16 + f.k * 2) * 2.4, (s.fixed ? 0 : shot.y) + s.at[1] + Math.sin(time * 0.21 + f.k) * 0.5, s.at[2] + Math.cos(time * 0.13 + f.k) * 1.2).add(f.o);
        aim.x += Math.sin(w * f.f) * 0.5; aim.y += Math.sin(w * 1.3) * 0.18; aim.z += Math.cos(w * f.f) * 0.4;
        if (!f.p || fresh) f.p = aim.clone();
        tmp.copy(aim).sub(f.p).multiplyScalar(1.5); f.v.addScaledVector(tmp, dt).multiplyScalar(Math.exp(-dt * 1.3));
        const flee = (q, r, p) => { tmp.copy(f.p).sub(q); const d = tmp.length(); if (d < r) f.v.addScaledVector(tmp, (p * (1 - d / r) * dt) / Math.max(d, 0.2)); };
        flee(pos, 2.6, 26 + dart * 40);
        if (touch) { // scatter from the cursor's line of sight, near or far
          tmp.copy(tmp2).sub(camera.position).normalize(); const t = aim.copy(f.p).sub(camera.position).dot(tmp); aim.copy(camera.position).addScaledVector(tmp, t); flee(aim, 0.17 * t, 34);
        }
        f.p.addScaledVector(f.v, dt); if (f.p.y > -0.6) f.p.y = -0.6;
        tmp.set(1.6, 0, 0).addScaledVector(f.v, -1).normalize(); const q = f.v.length(); f.ph2 = (f.ph2 || f.ph) + dt * (7 + q * 3.5);
        up.set(0, 1, 0); side.crossVectors(tmp, up).normalize(); up.crossVectors(side, tmp);
        M.makeBasis(tmp.multiplyScalar(f.z), up.multiplyScalar(f.z), side.multiplyScalar(f.z)).setPosition(f.p); shoal.setMatrixAt(i, M); swim.array[i * 3] = f.ph2;
      });
      shoal.instanceMatrix.needsUpdate = true; swim.needsUpdate = true;
    }

    // ---------- crabs walk in from the side ----------
    const crabby = place === WATERISH && c > COUNTER + 0.55; hover = -1;
    crabs.forEach((b, i) => {
      b.mesh.visible = crabby; if (!crabby) { b.x = 9 + i * 1.6; return; }
      const z = tall ? [1.2, 0.2, 1.3][i] : [1.9, 0.0, 2.1][i], wide = half(shot.dist - z) * camera.aspect, home = look.x + (tall ? [-0.62, 0.0, 0.62] : [0.06, 0.36, 0.64])[i] * wide + Math.sin(time * 0.35 + i * 2) * 0.22, d = (c > LAST - 0.6 ? home + 12 : home) - b.x, v = clamp(d * 1.6, -3.4, 3.4);
      b.x += v * dt; const s = tall ? 0.6 : 1.0, y = height(b.x - off, z); b.mesh.position.set(b.x, y, z); b.mesh.scale.set(s, s, s); b.mesh.rotation.set(0, clamp((camera.position.x - b.x) * 0.05, -0.4, 0.4) + Math.sin(time * 0.5 + i) * 0.1, (height(b.x + 0.5 - off, z) - height(b.x - 0.5 - off, z)) * 0.8);
      tmp.set(b.x, y + 0.45 * s, z).project(camera); b.sx = tmp.x; b.sy = tmp.y; tmp.set(b.x, y + 1.25 * s, z).project(camera); b.lx = tmp.x; b.ly = tmp.y;
      const near = cursor.on > 0.5 && Math.abs(cursor.x - b.sx) * camera.aspect < 0.2 && Math.abs(cursor.y - b.sy) < 0.17; if (near) hover = i;
      b.u.uStep.value += Math.abs(v) * dt * 7 + dt * 0.3; b.u.uWalk.value += (clamp(Math.abs(v) * 1.2, 0, 1) - b.u.uWalk.value) * ease(6); b.wave += ((near || picked === i ? 1 : 0) - b.wave) * ease(8); b.u.uWave.value = b.wave; b.u.uGlow.value = b.wave;
    });

    // ---------- bubbles under water, drops above it ----------
    if (place === WATERISH) {
      onPlane(cursor.x, cursor.y, aim); const moved = aim.distanceTo(lastAim);
      if (cursor.on > 0.9 && moved > 0.12 && !fresh) { const n = Math.min(3, Math.ceil(moved * 2)); for (let i = 0; i < n; i++) blow(tmp.copy(lastAim).lerp(aim, Math.random()), 0.012 + Math.random() ** 2 * 0.05, 0.5); }
      lastAim.copy(aim);
      if (Math.random() < dt * (0.5 + dart * 26 + hooked * 14)) { tmp.copy(pos).addScaledVector(head, 2.0); tmp.y -= 0.15; blow(tmp, 0.012 + Math.random() * 0.04, 0.6); }
    }
    bub.forEach((b, i) => {
      b.t += dt; const live = b.t < b.life && (b.drop ? b.p.y > -0.2 : b.p.y < -0.1) && place !== STORE;
      if (live && b.drop) { b.v.y -= 7 * dt; b.p.addScaledVector(b.v, dt); }
      else if (live) { b.v.y += (1.5 - b.v.y) * dt * 1.6; b.v.x += (speed * 0.35 - b.v.x) * dt; b.v.z *= Math.exp(-dt * 2); b.p.addScaledVector(b.v, dt); b.p.x += Math.sin(b.t * 7 + i) * dt * 0.18; }
      const g = live && b.drop === (place === SKY) ? b.r * smooth(0, 0.12, b.t) * smooth(b.life, b.life - 0.25, b.t) : 0; bP.array.set([b.p.x, b.p.y, b.p.z, g], i * 4);
    });
    bP.needsUpdate = true;

    lens.uFocus.value = place === SKY ? shot.dist : camera.position.distanceTo(pos); if (c > FLOOR - 0.5 && c < FLOOR + 0.5) lens.uFocus.value = shot.dist - 0.8; lens.uBlur.value = shot.blur;
    const O = pOut.uniforms; O.uCur.value.set(cursor.on > 0.1 ? cursor.x * 0.5 + 0.5 : -9, cursor.y * 0.5 + 0.5); O.uShaft.value = place === WATERISH ? 1 : 0; O.uDry.value = place === WATERISH ? 0 : 1; O.uWipe.value = clamp((wipe - 0.08) / 0.92); fresh = false;
  }

  function draw() {
    const world = place === STORE ? store.scene : scene;
    if (place === STORE) { shared.uFlip.value = -1; store.floor.visible = false; renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(world, camera); shared.uFlip.value = 1; store.floor.visible = true; }
    renderer.setRenderTarget(main); renderer.clear(); renderer.render(world, camera);
    pass(pFar, far1); blur(far1, far2, 1.5); blur(far1, far2, 1);
    pass(pGlow, glow1); blur(glow1, glow2, 1); blur(glow1, glow2, 2);
    if (place === WATERISH) { pShaft.uniforms.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); pShaft.uniforms.uSeed.value = (time * 7.13) % 1; pass(pShaft, shafts); blur(shafts, far2, 0.8); }
    pass(pOut, null);
  }

  resize();
  return {
    resize,
    frame(dt, target) {
      // if the device can't keep up, lower the resolution a step
      if (++frames > 40 && dt > 0) { slow = slow * 0.95 + dt * 0.05; if (frames % 60 === 0 && slow > 1 / 38 && quality > 0.5) { quality *= 0.82; resize(); } }
      update(Math.min(dt, 0.05), target); draw();
    },
    point(x, y) { cursor.x = x; cursor.y = y; cursor.on = 1; },
    burst(x, y) { cursor.x = x; cursor.y = y; cursor.on = 1; dart = 1; if (place === SKY) above.startle(); if (place === WATERISH) { onPlane(x, y, aim); for (let i = 0; i < 26; i++) blow(aim, 0.015 + Math.random() ** 2 * 0.1, 3.2); } },
    // foam covers the screen while the page jumps far away
    veil(on) { veilTo = on ? 1 : 0; },
    jump(to) { chapter = lastChapter = to; fresh = true; },
    warmUp: openStore,
    // the crabs: where their labels go, which one is under the cursor, which story is open
    crabs: () => (place === WATERISH && chapter > FLOOR - 0.4 && chapter < FLOOR + 0.3 ? crabs.map((b) => [b.lx, b.ly]) : null),
    crabAt: () => hover,
    pick(i) { picked = i; },
  };
}
