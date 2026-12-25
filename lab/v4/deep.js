// ============================================================
// THE DEEP: the manta ray and the water, drawn in characters.
//
// How it works (two passes, both on the GPU):
//  1. The ray is a real 3D mesh. It's rendered into a tiny
//     "data" image with one pixel per character cell. Each pixel
//     stores brightness, how much mint edge-light it has, which
//     kind of character to use, and the direction of the wing
//     contour at that spot.
//  2. A full-screen pass turns every cell into a glyph from a
//     font atlas, adds the water (or marine snow when deeper)
//     and a soft glow.
//
//   const deep = await Deep.create(canvas, { keepout: () => [rects] });
//   deep.setDepth(0..1);   // 0 = surface, 1 = 40 m (test stretch)
// ============================================================
import * as THREE from "./vendor/three.js";

// ---- look ----
const COLORS = { abyss: [4, 9, 12], teal: [11, 42, 48], bone: [232, 239, 234], mint: [140, 245, 196] };
// glyph atlas: each set is a ramp from dim to bright
const SETS = {
  water: " .·:-~=+*",
  fill: " .,:;-=+*",
  line: "-\\|/",
  digit: "0123456789",
};
const GLYPHS = SETS.water + SETS.fill + SETS.line + SETS.digit;
const OFF = { water: 0, fill: SETS.water.length, line: SETS.water.length + SETS.fill.length, digit: SETS.water.length + SETS.fill.length + SETS.line.length };

const v3 = (c) => new THREE.Vector3(c[0] / 255, c[1] / 255, c[2] / 255);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// ---------------- the ray's shader ----------------
// Geometry is just (u, v, part) per vertex; the shape and the wingbeat are
// computed here so the wings can flex smoothly. part: 0 wing, 1 tail, 2/3 head fins.
const RAY_VERT = /* glsl */ `
  attribute vec3 uvp;
  uniform float uTime, uFlap, uGlide;
  varying vec2 vUv;
  varying float vPart, vLight, vAngle, vFog;

  // planform: curved leading edge sweeping back to pointed tips, concave trailing edge
  float le(float s) { return 0.62 - 0.55 * s - 0.45 * s * s; }
  float te(float s) { return -0.55 + 1.60 * s - 1.45 * s * s; }

  vec3 shape(float u, float v, float part) {
    float t = uTime;
    if (part < 0.5) {                                              // wings + body
      float s = abs(u);
      float z = mix(le(s), te(s), v);
      float y = 0.10 * (1.0 - min(s, 1.0)) * (1.0 - min(s, 1.0)) * sin(3.14159 * v)       // soft body
              + 0.07 * exp(-(u * u) / 0.0484) * sin(3.14159 * v);
      // wingbeat travels out to the tips; a little ripple runs back along the chord
      y += uFlap * sin(t * 1.9 - s * 1.7) * pow(s, 1.5);
      y += uGlide * 0.05 * sin(t * 1.3 - v * 3.0) * s;
      float x = u * 1.35 * (1.0 - 0.06 * abs(sin(t * 1.9 - s * 1.7)) * uFlap * s);
      return vec3(x, y, z);
    }
    if (part < 1.5) {                                              // tail
      float z = te(0.0) - v * 1.1;
      float x = u * 0.03 * (1.0 - v) + 0.07 * sin(t * 1.4 - v * 4.0) * v;
      float y = -0.02 * v + 0.03 * sin(t * 1.9 - 1.0 - v * 2.0) * v;
      return vec3(x, y, z);
    }
    // cephalic fins: two small curls at the head, turned in toward each other
    float side = part < 2.5 ? -1.0 : 1.0;
    float a = v * 2.4;
    float baseX = 0.16, baseZ = le(0.12) - 0.04;
    float r = 0.19 * (1.0 - 0.3 * v);
    float x = side * (baseX + 0.02 - r * (1.0 - cos(a)) * 0.9) + side * u * 0.045 * (1.0 - v);
    float z = baseZ + r * sin(a) * 1.4;
    float y = -0.03 * v + 0.02 * sin(t * 1.9 - 0.4);
    return vec3(x, y, z);
  }

  void main() {
    float u = uvp.x, v = uvp.y, part = uvp.z;
    vec3 p  = shape(u, v, part);
    vec3 pu = shape(u + 0.01, v, part);
    vec3 pv = shape(u, v + 0.01, part);
    vec3 n = normalize(cross(pv - p, pu - p));
    if (n.y < 0.0) n = -n;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vec3 nW = normalize(mat3(modelMatrix) * n);
    vec3 L = normalize(vec3(-0.35, 1.0, 0.45));
    vLight = 0.32 + 0.68 * max(dot(nW, L), 0.0);
    // direction of the spanwise contour on screen -> which slash to draw
    vec4 c0 = projectionMatrix * mv;
    vec4 c1 = projectionMatrix * modelViewMatrix * vec4(pu, 1.0);
    vec2 d = c1.xy / c1.w - c0.xy / c0.w;
    float ang = atan(d.y, d.x);
    vAngle = mod(ang + 3.14159, 3.14159) / 3.14159;
    vUv = vec2(u, v);
    vPart = part;
    vFog = exp(-max(0.0, -mv.z - 12.0) * 0.08);
    gl_Position = c0;
  }
`;
const RAY_FRAG = /* glsl */ `
  uniform float uTime, uGlow, uDigits;
  varying vec2 vUv;
  varying float vPart, vLight, vAngle, vFog;
  void main() {
    float u = vUv.x, v = vUv.y;
    float bright = vLight * vFog;
    float mint = 0.0, mode = 0.5;
    if (vPart < 0.5) {
      float s = abs(u);
      float edge = 1.0 - smoothstep(0.0, 0.09, min(v, 1.0 - v));
      edge = max(edge, smoothstep(0.93, 1.0, s));
      float spine = exp(-(u * u) / 0.005) * smoothstep(0.0, 0.15, v) * (1.0 - smoothstep(0.75, 1.0, v));
      mint = max(edge, spine * 0.85);
      // bands of characters that follow the curve of the wing
      float band = abs(fract(v * 6.0 + 0.5) - 0.5);
      if (band < 0.11 && mint < 0.5) mode = 0.75;
    } else {
      mint = 0.9; // tail and head fins are pure edge-light
    }
    if (uDigits > 0.5 && mint < 0.5) mode = 1.0;
    gl_FragColor = vec4(clamp(bright, 0.0, 1.0), clamp(mint * uGlow, 0.0, 1.0), mode, vAngle);
  }
`;

// ---------------- the full-screen character pass ----------------
const QUAD_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const QUAD_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uData, uAtlas;
  uniform vec2 uRes, uCell, uGrid;
  uniform float uTime, uSurface, uDepth, uRayLight, uGlyphs;
  uniform vec4 uRipples[4];
  uniform vec3 cAbyss, cTeal, cBone, cMint;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  // dark water seen from above: a few long swells plus fine chop, and tap ripples
  float height(vec2 p) {
    float t = uTime;
    float h = 0.0;
    h += 0.50 * sin(dot(p, vec2(0.9, 0.35)) * 1.1 - t * 0.55);
    h += 0.30 * sin(dot(p, vec2(-0.4, 1.0)) * 1.7 - t * 0.8);
    h += 0.35 * noise(p * 1.3 + vec2(t * 0.12, -t * 0.08));
    h += 0.18 * noise(p * 3.1 - vec2(t * 0.2, t * 0.15));
    for (int i = 0; i < 4; i++) {
      vec4 r = uRipples[i];
      float age = uTime - r.z;
      if (age > 0.0 && age < 4.0) {
        float d = distance(p, r.xy);
        float ring = d - age * 2.2;
        h += r.w * 0.9 * exp(-ring * ring * 2.5) * sin(ring * 7.0) * exp(-age * 0.9);
      }
    }
    return h;
  }
  float glyph(float index, vec2 local) {
    vec2 a = vec2((index + local.x) / uGlyphs, local.y);
    return texture2D(uAtlas, a).r;
  }

  void main() {
    vec2 px = vUv * uRes;
    vec2 cell = floor(px / uCell);
    vec2 local = fract(px / uCell);
    vec2 cuv = (cell + 0.5) / uGrid;
    float aspect = uRes.x / uRes.y;
    vec2 world = vec2(cuv.x * aspect, cuv.y) * 4.0 + vec2(0.0, uTime * 0.18);

    // ---- water surface ----
    float h = height(world);
    float hx = height(world + vec2(0.06, 0.0)) - h;
    float hy = height(world + vec2(0.0, 0.06)) - h;
    vec3 n = normalize(vec3(-hx * 7.0, -hy * 7.0, 1.0));
    vec3 l = normalize(vec3(0.35, 0.6, 0.72));
    float spec = pow(max(dot(reflect(-l, n), vec3(0, 0, 1)), 0.0), 60.0);
    float water = (0.02 + 0.36 * smoothstep(-0.4, 1.4, h) + 0.6 * spec) * uSurface;

    // ---- marine snow, drifting up past us as we dive ----
    float snow = 0.0;
    for (int k = 0; k < 2; k++) {
      float sp = k == 0 ? 1.0 : 2.3;
      vec2 g = cell + vec2(0.0, floor(uDepth * 220.0 * sp + uTime * 0.6 * sp));
      float r = hash(g + float(k) * 17.0);
      snow += step(0.985 - 0.01 * float(k), r) * (0.35 + 0.4 * float(k));
    }
    snow *= (1.0 - uSurface * 0.85);

    // ---- the ray (refracted by the surface while we're above it) ----
    vec2 refr = n.xy * 0.012 * uSurface;
    ivec2 dc = ivec2(clamp((cuv + refr) * uGrid, vec2(0.0), uGrid - 1.0));
    vec4 d = texelFetch(uData, dc, 0);
    // soft glow: a small blur of the data image
    vec2 tx = 1.0 / uGrid;
    float glow = 0.0;
    glow += texture2D(uData, cuv + vec2(tx.x * 1.5, 0.0)).g;
    glow += texture2D(uData, cuv - vec2(tx.x * 1.5, 0.0)).g;
    glow += texture2D(uData, cuv + vec2(0.0, tx.y * 1.5)).g;
    glow += texture2D(uData, cuv - vec2(0.0, tx.y * 1.5)).g;
    glow += texture2D(uData, cuv + tx * 2.5).g;
    glow += texture2D(uData, cuv - tx * 2.5).g;
    glow /= 6.0;

    vec3 bg = mix(cAbyss, cTeal, 0.32 * uSurface * (0.6 + 0.4 * cuv.y) + 0.08 * (1.0 - uDepth));
    vec3 col = bg;

    float cover = step(0.4, d.b);
    // outline: a covered cell with open water beside it gets mint edge-light
    float nb = step(0.4, texelFetch(uData, dc + ivec2(1, 0), 0).b) * step(0.4, texelFetch(uData, dc - ivec2(1, 0), 0).b)
             * step(0.4, texelFetch(uData, dc + ivec2(0, 1), 0).b) * step(0.4, texelFetch(uData, dc - ivec2(0, 1), 0).b);
    float edge = cover * (1.0 - nb);
    if (cover > 0.5) {
      float b = clamp(d.r * uRayLight, 0.0, 1.0);
      float mint = max(edge, d.g);
      float idx;
      if (d.b > 0.9 && edge < 0.5) {
        idx = ${OFF.digit.toFixed(1)} + floor(hash(cell + floor(uTime * 3.0)) * 10.0);
      } else if (d.b > 0.6 || edge > 0.5) {
        idx = ${OFF.line.toFixed(1)} + mod(floor(d.a * 4.0 + 0.5), 4.0);
      } else {
        idx = ${OFF.fill.toFixed(1)} + clamp(floor((0.35 + 0.9 * b) * ${SETS.fill.length}.0), 2.0, ${SETS.fill.length - 1}.0);
      }
      float g = glyph(idx, local);
      vec3 ink = mix(cBone * (0.6 + 0.5 * b), cMint, mint);
      col += ink * g * (0.75 + 0.5 * b + mint * 0.6);
    } else {
      float wb = clamp(water, 0.0, 1.0);
      float wi = floor(wb * ${SETS.water.length}.0);
      if (wi >= 1.0) {
        float g = glyph(${OFF.water.toFixed(1)} + min(wi, ${SETS.water.length - 1}.0), local);
        vec3 ink = mix(cTeal * 2.2, cBone * 0.8, smoothstep(0.45, 1.0, wb));
        col += ink * g * (0.3 + 0.6 * wb);
      }
      if (snow > 0.0) col += cBone * glyph(${OFF.water.toFixed(1)} + 1.0, local) * snow * 0.5;
    }
    col += cMint * glow * 0.32 * uRayLight;
    gl_FragColor = vec4(col, 1.0);
  }
`;

function buildRayGeometry() {
  const parts = [];
  const grid = (nu, nv, part, u0 = -1, u1 = 1) => {
    const verts = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) verts.push(u0 + (u1 - u0) * (i / nu), j / nv, part);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    parts.push({ verts, idx });
  };
  grid(64, 24, 0);       // wings + body
  grid(2, 24, 1);        // tail
  grid(2, 12, 2);        // head fin left
  grid(2, 12, 3);        // head fin right
  const verts = [], idx = [];
  for (const p of parts) {
    const base = verts.length / 3;
    verts.push(...p.verts);
    idx.push(...p.idx.map((k) => k + base));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("uvp", new THREE.BufferAttribute(new Float32Array(verts), 3));
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(verts.length), 3)); // placeholder, shape is computed in the shader
  g.setIndex(idx);
  g.boundingSphere = null;
  return g;
}

async function buildAtlas() {
  try { await document.fonts.load('500 40px "Geist Mono"'); } catch (e) { /* fall back to system mono */ }
  const cw = 40, ch = 64;
  const c = document.createElement("canvas");
  c.width = cw * GLYPHS.length; c.height = ch;
  const g = c.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = '500 46px "Geist Mono", ui-monospace, Menlo, Consolas, monospace';
  [...GLYPHS].forEach((s, i) => { if (s !== " ") g.fillText(s, i * cw + cw / 2, ch / 2 + 2); });
  const t = new THREE.CanvasTexture(c);
  t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  t.flipY = true;
  return t;
}

export class Deep {
  static async create(canvas, opts) {
    const test = document.createElement("canvas");
    if (!test.getContext("webgl2")) return null;
    try {
      const d = new Deep(canvas, opts);
      await d._init();
      return d;
    } catch (e) {
      console.warn("Deep scene unavailable", e);
      return null;
    }
  }

  constructor(canvas, { keepout = () => [], reduced = false } = {}) {
    this.canvas = canvas;
    this.keepout = keepout;
    this.reduced = reduced;
    this.depth = 0;
    this.time = 0;
    this.ripples = [new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0)];
    this.rippleI = 0;
    this.quality = 0; // goes up when frames are slow: bigger cells, lower resolution
  }

  async _init() {
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
    this.renderer = r;
    r.setClearColor(0x000000, 0);

    // ray scene (rendered into the data image)
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
    this.cam.position.set(0, 10, 0);
    this.cam.up.set(0, 0, -1);
    this.cam.lookAt(0, 0, 0);
    this.cam.updateMatrixWorld();
    this.rayU = { uTime: { value: 0 }, uFlap: { value: 0.3 }, uGlide: { value: 1 }, uGlow: { value: 0.6 }, uDigits: { value: 0 } };
    this.ray = new THREE.Mesh(buildRayGeometry(), new THREE.ShaderMaterial({
      vertexShader: RAY_VERT, fragmentShader: RAY_FRAG, uniforms: this.rayU, side: THREE.DoubleSide,
    }));
    this.ray.frustumCulled = false;
    this.rig = new THREE.Group();       // position + heading
    this.bankG = new THREE.Group();     // banking roll
    this.rig.add(this.bankG); this.bankG.add(this.ray);
    this.scene.add(this.rig);
    this.rig.position.set(0, -3, 0);

    // character pass
    this.atlas = await buildAtlas();
    this.quadU = {
      uData: { value: null }, uAtlas: { value: this.atlas },
      uRes: { value: new THREE.Vector2() }, uCell: { value: new THREE.Vector2() }, uGrid: { value: new THREE.Vector2() },
      uTime: { value: 0 }, uSurface: { value: 1 }, uDepth: { value: 0 }, uRayLight: { value: 0.6 },
      uGlyphs: { value: GLYPHS.length }, uRipples: { value: this.ripples },
      cAbyss: { value: v3(COLORS.abyss) }, cTeal: { value: v3(COLORS.teal) }, cBone: { value: v3(COLORS.bone) }, cMint: { value: v3(COLORS.mint) },
    };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: QUAD_FRAG, uniforms: this.quadU, depthTest: false, depthWrite: false }));
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene(); this.quadScene.add(this.quad);
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // motion state
    this.pos = new THREE.Vector3(0, -3, 0);
    this.vel = new THREE.Vector3(0.4, 0, 0);
    this.heading = Math.PI; this.bank = 0;
    this.flapT = 0;
    this.attract = null;   // { x, z, until }
    this.pointer = null;   // desktop cursor (world)

    this.resize();
    addEventListener("resize", () => this.resize());
    this._bindInput();
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { this._last = performance.now(); this._loop(); } });
    this._last = performance.now();
    this._frames = [];
    this._loop = this._loop.bind(this);
    this._loop();
  }

  resize() {
    const W = innerWidth, H = innerHeight, phone = W < 700;
    const dprCap = [2, 1.5, 1.25, 1][Math.min(3, this.quality)];
    const dpr = Math.min(devicePixelRatio || 1, dprCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(W, H, false);
    // character cell size in CSS px (grows if the device struggles)
    const cw = (phone ? 6 : 8) + this.quality, ch = Math.round(cw * 1.6);
    const cols = Math.ceil(W / cw), rows = Math.ceil(H / ch);
    this.grid = { cols, rows, cw, ch };
    if (this.target) this.target.dispose();
    this.target = new THREE.WebGLRenderTarget(cols, rows, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    this.quadU.uData.value = this.target.texture;
    this.quadU.uRes.value.set(W * dpr, H * dpr);
    this.quadU.uCell.value.set(cw * dpr, ch * dpr);
    this.quadU.uGrid.value.set(cols, rows);
    this.cam.aspect = W / H;
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    this.W = W; this.H = H;
    // keep the ray a sensible size: wings about 70% of the free space
    this._fitScale();
  }

  setDepth(p) { this.depth = Math.max(0, Math.min(1, p)); if (this.reduced) this._render(); }

  // ---- screen <-> world on the ray's swimming plane ----
  screenToWorld(x, y) {
    const ndc = new THREE.Vector3((x / this.W) * 2 - 1, -(y / this.H) * 2 + 1, 0.5).unproject(this.cam);
    const dir = ndc.sub(this.cam.position).normalize();
    const t = (this.pos.y - this.cam.position.y) / dir.y;
    return this.cam.position.clone().add(dir.multiplyScalar(t));
  }
  worldToScreen(v) {
    const p = v.clone().project(this.cam);
    return { x: (p.x * 0.5 + 0.5) * this.W, y: (-p.y * 0.5 + 0.5) * this.H };
  }

  // the biggest open area not covered by text: above the text, or beside it
  freeRect() {
    const W = this.W, H = this.H, rects = this.keepout().filter((r) => r.bottom > 0 && r.top < H && r.width > 0);
    let top = 0, bottom = H, left = 0, right = W;
    const bar = rects.find((r) => r.top <= 2 && r.height < 120);
    if (bar) top = bar.bottom + 8;
    const text = rects.filter((r) => r !== bar);
    if (!text.length) return { left: 0, top, right: W, bottom: H };
    const tTop = Math.min(...text.map((r) => r.top)), tRight = Math.max(...text.map((r) => r.right));
    const tBottom = Math.max(...text.map((r) => r.bottom));
    const area = (r) => Math.max(0, r.right - r.left) * Math.max(0, r.bottom - r.top);
    const options = [
      { left: 0, top, right: W, bottom: tTop - 12 },                          // above the text
      { left: tRight + 24, top, right: W - 30, bottom: H - 20 },              // beside it
      { left: 0, top: Math.max(top, tBottom + 12), right: W, bottom: H },     // below it
    ];
    return options.reduce((a, b) => (area(b) > area(a) * 1.15 ? b : a));
  }

  _fitScale() {
    if (!this.ray) return;
    const f = this.freeRect ? this.freeRect() : { left: 0, right: this.W, top: 0, bottom: this.H };
    const fw = f.right - f.left, fh = f.bottom - f.top;
    // world units per pixel at the swim plane
    const a = this.screenToWorld(0, this.H / 2), b = this.screenToWorld(this.W, this.H / 2);
    const upp = (b.x - a.x) / this.W;
    // ray spans 2.6 units wide, ~1.15 deep (+ tail); fit it with room to move
    const span = Math.min(fw * 0.86, fh * 1.9, 560);
    this.baseScale = (span * upp) / 2.7;
  }

  _bindInput() {
    let down = null;
    const isOpenWater = (el) => !el.closest("a, button, input, p, h1, h2, h3, li, nav, .bar");
    addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), el: e.target }; });
    addEventListener("pointerup", (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t;
      if (moved < 10 && dt < 350 && isOpenWater(down.el)) this.tap(e.clientX, e.clientY);
      down = null;
    });
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") this.pointer = { x: e.clientX, y: e.clientY, at: performance.now() };
    });
    document.addEventListener("mouseleave", () => (this.pointer = null));
  }

  /** A tap on open water: a ripple at the surface, and the ray drifts over. */
  tap(x, y) {
    const aspect = this.W / this.H;
    const r = this.ripples[this.rippleI++ % 4];
    r.set((x / this.W) * aspect * 4, (1 - y / this.H) * 4 + this.time * 0.18, this.time, 1);
    const w = this.screenToWorld(x, y);
    this.attract = { x: w.x, z: w.z, until: this.time + 3.2 };
  }

  // ---------------- per frame ----------------
  _loop() {
    if (document.hidden) return;
    if (!this.reduced) requestAnimationFrame(this._loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this._last) / 1000);
    this._last = now;
    this.time += dt;
    this._adapt(dt);
    this._swim(dt);
    this._render();
  }

  // lower the character count and resolution if frames get slow
  _adapt(dt) {
    const f = this._frames;
    f.push(dt);
    if (f.length < 90) return;
    const avg = f.reduce((a, b) => a + b, 0) / f.length;
    f.length = 0;
    if (avg > 1 / 45 && this.quality < 3) { this.quality++; this.resize(); }
  }

  _swim(dt) {
    const t = this.time, d = this.depth;
    const free = this.freeRect();
    // a slow, wide loop inside the open water (screen space), turned into world space
    const cx = (free.left + free.right) / 2, cy = (free.top + free.bottom) / 2;
    const rx = (free.right - free.left) * 0.22, ry = (free.bottom - free.top) * 0.16;
    let sx = cx + Math.sin(t * 0.16) * rx, sy = cy + Math.sin(t * 0.23 + 1.2) * ry;
    let goal = this.screenToWorld(sx, sy);

    // drift toward a tap (or a resting cursor on desktop), then return to the path
    let pull = 0;
    if (this.attract && t < this.attract.until) { goal.x = this.attract.x; goal.z = this.attract.z; pull = 1; }
    else if (this.pointer && performance.now() - this.pointer.at < 2500) {
      const pw = this.screenToWorld(this.pointer.x, this.pointer.y);
      goal.lerp(new THREE.Vector3(pw.x, goal.y, pw.z), 0.35);
    }
    // never let the goal sit over text: clamp it into the free rect (with a margin for the wings)
    const gs = this.worldToScreen(goal);
    const span = (this.baseScale * 2.7) / ((this.screenToWorld(this.W, 0).x - this.screenToWorld(0, 0).x) / this.W);
    const mx = Math.min(span * 0.5, (free.right - free.left) / 2), my = Math.min(span * 0.28, (free.bottom - free.top) / 2);
    gs.x = Math.max(free.left + mx, Math.min(free.right - mx, gs.x));
    // nose-up: the head and fins need a little room above, the tail more below
    const up = span * 0.24, down = span * 0.66;
    gs.y = free.bottom - free.top > up + down ? Math.max(free.top + up, Math.min(free.bottom - down, gs.y)) : (free.top + free.bottom) / 2 - (down - up) / 2;
    goal = this.screenToWorld(gs.x, gs.y);
    if (!this._placed) { this.pos.set(goal.x, this.pos.y, goal.z); this._placed = true; }

    // steer: a gentle seek with a cruising speed; mantas glide, so it's slow
    const to = goal.clone().sub(this.pos); to.y = 0;
    const dist = to.length();
    const cruise = (pull ? 1.15 : 0.55) * this.baseScale;
    const desired = to.normalize().multiplyScalar(Math.min(cruise, dist * 0.9));
    this.vel.x = damp(this.vel.x, desired.x, 1.1, dt);
    this.vel.z = damp(this.vel.z, desired.z, 1.1, dt);
    this.pos.addScaledVector(this.vel, dt);
    this.rig.position.copy(this.pos);

    // heading: mostly nose-up (we look down on it swimming forward while the water
    // slides past), easing a little into sideways drift. Turns fully toward a tap.
    const sp = Math.hypot(this.vel.x, this.vel.z);
    let want = Math.PI + THREE.MathUtils.clamp(this.vel.x / Math.max(1e-3, cruise) * 0.55, -0.55, 0.55);
    if (pull && sp > 0.05 * this.baseScale) want = Math.atan2(this.vel.x, this.vel.z);
    let diff = want - this.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const turn = diff * Math.min(1, dt * 1.2);
    this.heading += turn;
    const rate = dt > 1e-4 ? -turn / dt : 0;
    this.bank = damp(this.bank, THREE.MathUtils.clamp(rate * 0.3, -0.28, 0.28), 1.6, dt);
    this.rig.rotation.y = this.heading;
    this.bankG.rotation.z = this.bank;
    this.bankG.rotation.x = Math.sin(t * 0.4) * 0.04;
    const s = this.baseScale * (1 + d * 0.18);
    this.ray.scale.setScalar(s);

    // wingbeats: a few slow strokes, then a long glide; faster when it has somewhere to be
    const effort = THREE.MathUtils.clamp(sp / (0.6 * this.baseScale), 0, 1);
    const cycle = (Math.sin(t * 0.35) + 1) / 2;                 // 0 glide .. 1 stroke
    const flap = 0.05 + 0.16 * Math.max(cycle * cycle, effort * 0.8);
    this.rayU.uFlap.value = damp(this.rayU.uFlap.value, flap, 1.5, dt);
    this.rayU.uGlide.value = 1;
  }

  _render() {
    const d = this.depth;
    this.rayU.uTime.value = this.time;
    // dim and calm at the surface, brighter as the water darkens
    this.rayU.uGlow.value = 0.55 + 0.45 * d;
    this.quadU.uTime.value = this.time;
    this.quadU.uDepth.value = d;
    this.quadU.uSurface.value = 1 - Math.min(1, d / 0.45);
    this.quadU.uRayLight.value = 0.62 + 0.5 * d;
    const r = this.renderer;
    r.setRenderTarget(this.target);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(this.scene, this.cam);
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }
}
