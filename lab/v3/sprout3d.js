// ============================================================
// SPROUT 3D — the companion, rendered in real 3D (Three.js).
// Built from soft primitives, so there's no model file to load.
// All motion is procedural and spring-driven:
//   • swims after your cursor and leans into the movement
//   • squashes and stretches with speed, arms paddle, legs kick
//   • head turns to look at whatever you point at
//   • the sprout leaves lag behind like they have weight
//   • blinks, breathes, waves and celebrates on cue
//
//   const buddy = await Sprout3D.create();   // null if no WebGL
//   buddy.wave(); buddy.celebrate(); buddy.say("Hi!");
// Colours: change PALETTE below.
// The "wave" look adapts code by @leo.code.art (waves, 2026), used with
// permission of its licence ("use and modify… please credit @leo.code.art").
// ============================================================
import * as THREE from "./vendor/three.js";

const PALETTE = {
  body: 0xd4ffd9,       // milky glow-in-the-dark green
  glow: 0x5fe07a,       // emissive tint
  leaf: 0x58c96a,
  eye: 0x173322,
  cheek: 0xff9fb2,
};

const SIZE = 210;
const CELL = 6;                   // px per character in the wave look
const FOAM = " .:~+oxO08@";       // foam ramp (from leo.code.art's waves)
const MARKS = "  .'.-~=:+ix";     // calm water ramp

// ---- tiny value noise + easing helpers for the wave look ----
const FIELD = Float32Array.from({ length: 256 * 256 }, () => Math.random() * 2 - 1);
function noise(x, y) {
  x += 512; y += 512;
  const i = Math.floor(x), j = Math.floor(y);
  let a = x - i, b = y - j;
  a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
  const i0 = i & 255, i1 = (i + 1) & 255, j0 = (j & 255) * 256, j1 = ((j + 1) & 255) * 256;
  return ((1 - a) * FIELD[j0 + i0] + a * FIELD[j0 + i1]) * (1 - b) + ((1 - a) * FIELD[j1 + i0] + a * FIELD[j1 + i1]) * b;
}
const step = (e0, e1, v) => { const k = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
const bell = (v) => Math.exp(-v * v);
const pick = (text, level) => text[Math.max(0, Math.min(text.length - 1, (level * text.length) | 0))];
const tintA = (p, q, k) => { k = Math.min(1, Math.max(0, k)); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]; };
const tint = (p, q, k) => { const c = tintA(p, q, k); return `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`; };                 // css px of the little canvas the buddy lives in
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Sprout3D {
  static async create(opts = {}) {
    try {
      const c = document.createElement("canvas");
      if (!(c.getContext("webgl2") || c.getContext("webgl"))) return null;
      return new Sprout3D(opts);
    } catch (e) {
      console.warn("Sprout3D unavailable", e);
      return null;
    }
  }

  constructor({ follow = true, style } = {}) {
    this.follow = follow && matchMedia("(pointer: fine)").matches;
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    // ---- DOM ----
    const host = document.createElement("div");
    host.className = "buddy";
    host.innerHTML = `<div class="buddy__say" aria-live="polite"></div>`;
    const canvas = document.createElement("canvas");
    host.appendChild(canvas);
    document.body.appendChild(host);
    this.host = host;
    this.bubble = host.querySelector(".buddy__say");

    // ---- renderer / scene ----
    const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power", preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.setSize(SIZE, SIZE, false);
    canvas.style.width = canvas.style.height = SIZE + "px";
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.15;
    this.renderer = r;
    this.gl = canvas;

    // ---- wave (ASCII) look: the 3D render is re-drawn as glowing characters ----
    const ascii = document.createElement("canvas");
    ascii.className = "buddy__ascii";
    const adpr = Math.min(devicePixelRatio || 1, 2);
    ascii.width = ascii.height = SIZE * adpr;
    ascii.style.width = ascii.style.height = SIZE + "px";
    host.appendChild(ascii);
    this.ascii = ascii;
    this.actx = ascii.getContext("2d");
    this.actx.scale(adpr, adpr);
    this.sample = document.createElement("canvas");
    this.sample.width = this.sample.height = Math.ceil(SIZE / CELL);
    this.sctx = this.sample.getContext("2d", { willReadFrequently: true });
    this.setStyle(style || localStorage.getItem("sprout-style") || "wave");

    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    cam.position.set(0, 0.1, 8);
    this.scene = scene; this.cam = cam;

    scene.add(new THREE.HemisphereLight(0xe6fff0, 0x0b3a4a, 1.3));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2.5, 3.5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x7dffb0, 2.4);
    rim.position.set(-3, 1.5, -3);
    scene.add(rim);
    this.inner = new THREE.PointLight(0x8dffa8, 3, 6, 2);
    this.inner.position.set(0, 0, 1.6);
    scene.add(this.inner);

    this._build();

    // ---- state ----
    this.pos = { x: innerWidth - 150, y: innerHeight - 170 };
    this.vel = { x: 0, y: 0 };
    this.target = { ...this.pos };
    this.look = { x: 0, y: 0 };      // where the head points (-1..1)
    this.lookT = { x: 0, y: 0 };
    this.yaw = 0; this.pitch = 0; this.lean = 0; this.squash = 1;
    this.leafV = 0; this.leafA = 0;  // leaf spring
    this.paddle = 0;
    this.blinkT = 2 + Math.random() * 3;
    this.emote = null;               // { type, t }
    this.time = 0;
    this.pointer = null;

    addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") this.pointer = { x: e.clientX, y: e.clientY }; });
    addEventListener("pointerdown", (e) => {
      this.pointer = { x: e.clientX, y: e.clientY };
      // poke the buddy → it celebrates
      const dx = e.clientX - this.pos.x, dy = e.clientY - this.pos.y;
      if (Math.hypot(dx, dy) < 60) this.celebrate();
    });
    document.addEventListener("mouseleave", () => (this.pointer = null));

    this._last = performance.now();
    this._tick = this._tick.bind(this);
    requestAnimationFrame(this._tick);
  }

  _mat(color, emissive, ei, extra = {}) {
    return new THREE.MeshPhysicalMaterial({
      color, emissive, emissiveIntensity: ei, roughness: 0.38, metalness: 0,
      clearcoat: 0.7, clearcoatRoughness: 0.35, sheen: 0.6, sheenColor: new THREE.Color(0xeafff0), ...extra,
    });
  }

  _build() {
    const skin = this._mat(PALETTE.body, PALETTE.glow, 0.42);
    const leafM = this._mat(PALETTE.leaf, 0x2f9a45, 0.35, { side: THREE.DoubleSide, sheen: 0.2 });
    const eyeM = new THREE.MeshStandardMaterial({ color: PALETTE.eye, roughness: 0.2, metalness: 0.1 });
    const cheekM = new THREE.MeshBasicMaterial({ color: PALETTE.cheek, transparent: true, opacity: 0.45 });

    const root = new THREE.Group();          // whole buddy: moves, leans
    const body = new THREE.Group();          // squash & stretch pivot (at feet-ish)
    root.add(body);
    this.scene.add(root);
    this.root = root; this.body = body;

    // torso: a soft bean
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.56, 0.42, 8, 24), skin);
    torso.position.y = -0.55;
    torso.scale.set(1, 1, 0.92);
    body.add(torso);

    // head
    const head = new THREE.Group();
    head.position.y = 0.55;
    body.add(head);
    this.head = head;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.95, 48, 32), skin);
    skull.scale.set(1, 0.96, 0.94);
    head.add(skull);

    const eyeGeo = new THREE.SphereGeometry(0.095, 20, 14);
    this.eyes = [-0.3, 0.3].map((x) => {
      const e = new THREE.Mesh(eyeGeo, eyeM);
      e.position.set(x, -0.02, 0.86);
      e.scale.set(1, 1.3, 0.6);
      head.add(e);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      shine.position.set(x + 0.03, 0.04, 0.93);
      head.add(shine);
      return e;
    });
    [-0.52, 0.52].forEach((x) => {
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 10), cheekM);
      c.position.set(x, -0.2, 0.74);
      c.scale.set(1, 0.55, 0.3);
      head.add(c);
    });

    // sprout: curved stem + two leaves on springy pivots
    const sprout = new THREE.Group();
    sprout.position.set(0, 0.9, 0);
    head.add(sprout);
    this.sprout = sprout;
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 0.18, 0), new THREE.Vector3(-0.02, 0.36, 0.02),
    ]);
    sprout.add(new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 12, 0.035, 8), leafM));
    const leafGeo = new THREE.SphereGeometry(1, 24, 12);
    this.leaves = [-1, 1].map((s) => {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.36, 0.02);
      const leaf = new THREE.Mesh(leafGeo, leafM);
      leaf.scale.set(0.42, 0.055, 0.22);
      leaf.position.x = 0.36 * s;
      leaf.rotation.z = 0.35 * s;
      pivot.add(leaf);
      pivot.rotation.z = 0.25 * s;
      sprout.add(pivot);
      return pivot;
    });

    // limbs on pivots so they can swing
    const limbGeo = new THREE.CapsuleGeometry(0.15, 0.36, 6, 14);
    const makeLimb = (x, y, len = 0.36) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      const m = new THREE.Mesh(limbGeo, skin);
      m.position.y = -len / 2 - 0.08;
      pivot.add(m);
      body.add(pivot);
      return pivot;
    };
    this.armL = makeLimb(-0.6, -0.25); this.armR = makeLimb(0.6, -0.25);
    this.armL.rotation.z = -0.5; this.armR.rotation.z = 0.5;
    this.legL = makeLimb(-0.24, -1.05); this.legR = makeLimb(0.24, -1.05);

    // soft halo behind
    const g = document.createElement("canvas");
    g.width = g.height = 128;
    const ctx = g.getContext("2d");
    const grd = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(150,255,175,.55)");
    grd.addColorStop(0.4, "rgba(150,255,175,.18)");
    grd.addColorStop(1, "rgba(150,255,175,0)");
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 128, 128);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(g), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    halo.scale.set(4.6, 4.6, 1);
    halo.position.set(0, -0.1, -1.2);
    root.add(halo);
    this.halo = halo;
  }

  // ---------- public API ----------
  /** "wave" = drawn in rolling ASCII waves, "smooth" = glossy 3D. */
  setStyle(style) {
    this.style = style === "smooth" ? "smooth" : "wave";
    localStorage.setItem("sprout-style", this.style);
    this.host.classList.toggle("is-wave", this.style === "wave");
  }
  /** Where the buddy should hang out when there's no cursor (screen px). */
  setHome(x, y) { this.home = { x, y }; }
  /** Point of interest the head should turn toward (screen px), e.g. a panel being read. */
  lookAt(x, y) { this.poi = { x, y }; }
  wave() { this.emote = { type: "wave", t: 0, dur: 1.6 }; }
  celebrate() { this.emote = { type: "celebrate", t: 0, dur: 1.1 }; }
  nod() { this.emote = { type: "nod", t: 0, dur: 0.8 }; }
  say(text, ms = 2600) {
    this.bubble.textContent = text;
    this.bubble.classList.add("is-on");
    clearTimeout(this._sayT);
    this._sayT = setTimeout(() => this.bubble.classList.remove("is-on"), ms);
  }

  // ---------- wave look ----------
  // The 3D render gives the silhouette and shading; the surf on top is a live
  // port of the ideas in leo.code.art's "waves" (value-noise lace foam, a foam
  // band that washes across, streaks, spray motes, the " .:~+oxO08@" ramp),
  // re-tinted from ocean blue to Sprout's green glow.
  _drawAscii(t) {
    const n = this.sample.width, sc = this.sctx, a = this.actx;
    sc.clearRect(0, 0, n, n);
    sc.drawImage(this.gl, 0, 0, n, n);
    const px = sc.getImageData(0, 0, n, n).data;
    if (!this.grain) { // per-cell random numbers that stay put
      this.grain = Float32Array.from({ length: n * n }, Math.random);
      this.frag = Float32Array.from({ length: n * n }, Math.random);
    }
    a.clearRect(0, 0, SIZE, SIZE);
    a.font = `600 ${CELL + 2}px "IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace`;
    a.textAlign = "center"; a.textBaseline = "middle";
    const speed = Math.min(1, Math.hypot(this.vel.x, this.vel.y) / 900);
    const w = (2 * Math.PI * t) / 7;
    const sw = Math.sin(w), cw = Math.cos(w), s2 = Math.sin(2 * w), c2 = Math.cos(2 * w), c3 = Math.cos(3 * w);
    // a foam band washes across the body every few seconds (faster when swimming)
    this._sweep = ((this._sweep || 0) + (0.26 + speed * 0.6)) % (n * 1.9);
    const crest = this._sweep - n * 0.95;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x, al = px[i * 4 + 3] / 255;
        if (al < 0.05) continue;
        const r0 = px[i * 4], g0 = px[i * 4 + 1], b0 = px[i * 4 + 2];
        const lum = (0.3 * r0 + 0.59 * g0 + 0.11 * b0) / 255;
        const u = x - n / 2, v = (y - n / 2) * 1.2;
        const S = 0.607 * u - 0.795 * v, D = 0.795 * u + 0.607 * v;
        const grain = this.grain[i], frag = this.frag[i];
        const eddy = noise(0.25 * S + sw, 0.27 * D - c2);
        const fines = noise(0.59 * S + c3, 0.54 * D + s2);
        const lace = Math.abs(eddy + 0.24 * fines);
        const net = step(0.27, 0.015, lace);

        if (al < 0.3) { // the glow around him: spray motes on the lace
          const spray = (0.05 + 0.35 * speed) * net * (al / 0.3);
          if (frag > spray) continue;
          a.globalAlpha = 0.5 + grain * 0.5;
          a.fillStyle = tint([40, 160, 90], [225, 255, 235], grain);
          a.fillText(".:+*o"[(grain * 5) | 0], x * CELL + CELL / 2, y * CELL + CELL / 2);
          continue;
        }
        if (lum < 0.3) continue; // eyes stay dark, so his face reads
        const cheek = r0 > g0 * 0.95; // keep the blush pink

        const swell = D + 0.9 * Math.sin(S * 0.51 - 3 * w);
        const streak = Math.sin(0.81 * swell - 16 * w * 0.35 + 2.4 * fines);
        const z = D - crest + eddy * 1.7 + fines * 0.7;
        const band = bell(z / 2.2) + 0.6 * bell((z + 5) / 3.5) * net;
        let water = 0.3 + 0.75 * lum + 0.22 * step(0.39, 1, streak) * (0.6 + 0.5 * grain);
        let white = band * (0.71 + 0.3 * eddy + 0.22 * grain) + net * (0.42 + 0.5 * speed) * lum;
        white *= clamp(0.76 + 0.52 * eddy + 0.33 * fines + 0.42 * net, 0.12, 1.44);
        white = Math.max(0, white);

        let ch;
        if (white > 0.87 && frag < 0.51) ch = "oO8@%#*"[(grain * 7) | 0];
        else if (white > 0.21) ch = pick(FOAM, 0.07 + white * 0.61 + 0.11 * fines + 0.15 * lum);
        else if (white < 0.11 && streak > 0.37 && water > 0.48) ch = "-=~"[(frag * 3) | 0];
        else ch = pick(MARKS, 0.12 + 0.78 * water);
        if (ch === " ") continue;

        let c = cheek ? [255, 150, 175] : tintA([30, 120, 70], [110, 240, 150], step(0.09, 1.1, water));
        c = tintA(c, [150, 255, 185], step(0.1, 0.66, white));
        c = tintA(c, [236, 255, 240], step(0.36, 1.04, white));
        const power = clamp(0.85 * water + white, 0.45, 1.17);
        a.globalAlpha = Math.min(1, al * 1.3);
        a.fillStyle = `rgb(${Math.min(255, c[0] * power) | 0},${Math.min(255, c[1] * power) | 0},${Math.min(255, c[2] * power) | 0})`;
        a.fillText(ch, x * CELL + CELL / 2, y * CELL + CELL / 2);
      }
    }
    a.globalAlpha = 1;
  }

  // ---------- loop ----------
  _tick(now) {
    requestAnimationFrame(this._tick);
    const dt = Math.min(0.05, (now - this._last) / 1000);
    this._last = now;
    if (document.hidden) return;
    this.time += dt;
    const t = this.time;

    // 1) where to swim: beside the cursor, else home
    const W = innerWidth, H = innerHeight;
    if (this.follow && this.pointer) {
      const side = this.pointer.x > W - 180 ? -1 : 1;
      this.target.x = this.pointer.x + side * 78;
      this.target.y = this.pointer.y + 36;
    } else {
      const h = this.home || { x: W - 120, y: H - 150 };
      this.target.x = h.x + Math.sin(t * 0.5) * 12;
      this.target.y = h.y + Math.sin(t * 0.8) * 8;
    }
    this.target.x = clamp(this.target.x, 60, W - 60);
    this.target.y = clamp(this.target.y, 80, H - 70);

    // critically-damped-ish spring in screen space
    const k = 22, c = 7.5;
    const ax = (this.target.x - this.pos.x) * k - this.vel.x * c;
    const ay = (this.target.y - this.pos.y) * k - this.vel.y * c;
    this.vel.x += ax * dt; this.vel.y += ay * dt;
    this.pos.x += this.vel.x * dt; this.pos.y += this.vel.y * dt;
    const speed = Math.hypot(this.vel.x, this.vel.y);
    const sp = clamp(speed / 900, 0, 1);

    this.host.style.transform = `translate3d(${this.pos.x - SIZE / 2}px, ${this.pos.y - SIZE / 2}px, 0)`;

    // 2) look target: cursor, else point of interest, else drift
    const p = this.pointer || this.poi;
    if (p) {
      this.lookT.x = clamp((p.x - this.pos.x) / 260, -1, 1);
      this.lookT.y = clamp((p.y - this.pos.y) / 260, -1, 1);
    } else {
      this.lookT.x = Math.sin(t * 0.37) * 0.5;
      this.lookT.y = Math.sin(t * 0.23) * 0.2;
    }
    // while swimming fast, face the direction of travel
    if (sp > 0.2) {
      this.lookT.x = clamp(this.vel.x / 600, -1, 1);
      this.lookT.y = clamp(this.vel.y / 900, -0.6, 0.6);
    }
    this.look.x = damp(this.look.x, this.lookT.x, 6, dt);
    this.look.y = damp(this.look.y, this.lookT.y, 6, dt);

    // 3) body: lean into velocity, squash & stretch with speed, breathe
    const leanT = clamp(-this.vel.x / 1400, -0.45, 0.45);
    this.lean = damp(this.lean, leanT, 8, dt);
    const pitchT = clamp(this.vel.y / 1800, -0.35, 0.35);
    const breathe = 1 + Math.sin(t * 2.2) * 0.018;
    const stretch = 1 + sp * 0.16;
    this.squash = damp(this.squash, stretch, 10, dt);

    let jump = 0, spin = 0, extraSquash = 0;
    let armLz = -0.5 - Math.sin(t * 1.6) * 0.06, armRz = 0.5 + Math.sin(t * 1.6 + 1) * 0.06, armLx = 0, armRx = 0;
    let headNod = 0;

    // paddle when moving
    this.paddle += dt * (4 + sp * 14);
    if (sp > 0.05) {
      armLx = Math.sin(this.paddle) * 0.9 * sp;
      armRx = Math.sin(this.paddle + Math.PI) * 0.9 * sp;
      armLz = -0.9 - sp * 0.6; armRz = 0.9 + sp * 0.6;
    }
    const kick = Math.sin(this.paddle * 1.3) * (0.15 + sp * 0.6);

    // emotes
    if (this.emote && !this.reduced) {
      const e = this.emote;
      e.t += dt;
      const k01 = e.t / e.dur;
      if (e.type === "wave") {
        armRz = 2.4 + Math.sin(e.t * 14) * 0.35;
        headNod = Math.sin(e.t * 7) * 0.06;
      } else if (e.type === "celebrate") {
        jump = Math.sin(Math.min(1, k01) * Math.PI) * 0.7;
        spin = k01 < 1 ? easeInOut(k01) * Math.PI * 2 : 0;
        extraSquash = Math.sin(k01 * Math.PI * 2) * 0.12;
        armLz = -2.5; armRz = 2.5;
      } else if (e.type === "nod") {
        headNod = Math.sin(k01 * Math.PI * 3) * 0.18;
      }
      if (e.t >= e.dur) this.emote = null;
    }

    // apply transforms
    const sq = this.squash + extraSquash;
    this.body.scale.set((1 / Math.sqrt(sq)) * breathe, sq * breathe, 1 / Math.sqrt(sq));
    this.root.rotation.z = this.lean;
    this.root.rotation.x = damp(this.root.rotation.x, pitchT, 6, dt);
    this.root.rotation.y = spin + this.look.x * 0.25;
    this.root.position.y = jump + Math.sin(t * 1.4) * 0.06;

    this.yaw = damp(this.yaw, this.look.x * 0.6, 8, dt);
    this.pitch = damp(this.pitch, this.look.y * 0.35 + headNod, 8, dt);
    const prevYaw = this.head.rotation.y;
    this.head.rotation.y = this.yaw;
    this.head.rotation.x = this.pitch;
    this.head.rotation.z = -this.lean * 0.4;

    this.armL.rotation.z = damp(this.armL.rotation.z, armLz, 12, dt);
    this.armR.rotation.z = damp(this.armR.rotation.z, armRz, 12, dt);
    this.armL.rotation.x = damp(this.armL.rotation.x, armLx, 12, dt);
    this.armR.rotation.x = damp(this.armR.rotation.x, armRx, 12, dt);
    this.legL.rotation.x = kick;
    this.legR.rotation.x = -kick;

    // 4) secondary motion: leaves are a damped spring driven by head motion + body velocity
    const drive = -(this.head.rotation.y - prevYaw) / Math.max(dt, 1e-3) * 0.08 - this.vel.x / 2500 - this.lean * 0.6;
    this.leafV += ((drive - this.leafA) * 60 - this.leafV * 7) * dt;
    this.leafA += this.leafV * dt;
    this.sprout.rotation.z = clamp(this.leafA, -0.7, 0.7) + Math.sin(t * 1.8) * 0.05;
    this.sprout.rotation.x = clamp(-this.vel.y / 3000, -0.4, 0.4);
    this.leaves[0].rotation.z = 0.25 + Math.sin(t * 2.6) * 0.08 + sp * 0.3;
    this.leaves[1].rotation.z = -0.25 - Math.sin(t * 2.6 + 0.6) * 0.08 - sp * 0.3;

    // 5) blink
    this.blinkT -= dt;
    let lid = 1;
    if (this.blinkT < 0.12) lid = Math.abs(this.blinkT - 0.06) / 0.06;
    if (this.blinkT <= 0) this.blinkT = 2.5 + Math.random() * 4;
    this.eyes.forEach((e) => (e.scale.y = 1.3 * Math.max(0.08, lid)));

    // 6) glow pulses gently, brighter when excited
    const excite = this.emote ? 0.6 : sp * 0.5;
    this.inner.intensity = 2.6 + Math.sin(t * 2) * 0.4 + excite * 2;
    this.halo.material.opacity = 0.8 + Math.sin(t * 2) * 0.12 + excite * 0.3;

    this.renderer.render(this.scene, this.cam);
    if (this.style === "wave") this._drawAscii(t);
  }
}

const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
