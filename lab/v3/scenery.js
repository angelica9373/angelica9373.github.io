// ============================================================
// SCENERY — everything painted on the full-screen "deep" canvas:
// water colour by depth, light rays, marine snow, two fish
// schools (boids that scatter from the cursor), jellyfish,
// crisp bioluminescent motes, bubbles, the cursor lantern, and
// a landmark for each chapter (kelp, shipwreck, reef, grotto,
// trench + whale, seafloor).
//
//   const deep = new Deep(canvas);
//   deep.setLandmarks([{ type: "kelp", el: sectionEl }, ...]);
//   deep.depth = 0..1;    deep.burst(x, y);
// ============================================================

const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

const STOPS = [[0, [12, 82, 104]], [0.16, [7, 58, 78]], [0.42, [4, 30, 48]], [0.78, [2, 12, 22]], [1, [16, 13, 9]]];
function depthColor(d) {
  for (let i = 1; i < STOPS.length; i++) {
    if (d <= STOPS[i][0]) {
      const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i], k = (d - a) / (b - a);
      return ca.map((v, j) => Math.round(v + (cb[j] - v) * k));
    }
  }
  return STOPS[STOPS.length - 1][1];
}
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export class Deep {
  constructor(canvas) {
    this.cv = canvas;
    this.g = canvas.getContext("2d");
    this.depth = 0;
    this.landmarks = [];
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.mouse = { x: -999, y: -999 };
    this.bubbles = [];
    this.resize();
    this.snow = Array.from({ length: 150 }, () => ({ x: Math.random(), y: Math.random(), z: rand(0.3, 1), r: rand(0.5, 1.7) }));
    this.motes = Array.from({ length: 44 }, () => ({ x: Math.random(), y: Math.random(), p: rand(0, TAU), s: rand(0.6, 1.6), r: rand(0.8, 2.2), hue: Math.random() < 0.8 ? "150,255,175" : "140,220,255" }));
    this.jellies = Array.from({ length: 7 }, (_, i) => ({ x: rand(0.1, 0.9), y: rand(0, 1), s: rand(0.6, 1.25), p: rand(0, TAU), hue: i % 3 === 0 ? "190,170,255" : i % 3 === 1 ? "150,255,200" : "255,180,220" }));
    this.fish = [];
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i < 15; i++) {
        this.fish.push({ x: rand(0.2, 0.8) * this.W, y: rand(0.2, 0.8) * this.H, vx: rand(-1, 1), vy: rand(-0.4, 0.4), s: rand(0.75, 1.15), school: s, o: rand(0, TAU) });
      }
    }
    this.schools = [{ x: this.W * 0.3, y: this.H * 0.4, t: 0 }, { x: this.W * 0.7, y: this.H * 0.6, t: 2 }];
    this.whale = { x: -0.4, speed: 0.012 };

    addEventListener("resize", () => this.resize());
    addEventListener("pointermove", (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      if (!this.reduced && Math.random() < 0.3 && this.depth > 0.04) this.bubbles.push(this._bubble(e.clientX, e.clientY, rand(1.5, 4)));
    });
    addEventListener("pointerdown", (e) => this.burst(e.clientX, e.clientY, 12));
    this._tick = this._tick.bind(this);
    requestAnimationFrame(this._tick);
  }

  resize() {
    this.dpr = Math.min(devicePixelRatio || 1, 1.5);
    this.W = innerWidth; this.H = innerHeight;
    this.cv.width = this.W * this.dpr; this.cv.height = this.H * this.dpr;
    this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  setLandmarks(list) { this.landmarks = list; }
  _bubble(x, y, r) { return { x, y, r, vy: -rand(0.6, 1.6) * (1 + r / 6), w: rand(0, TAU), life: 1 }; }
  burst(x, y, n = 14) { for (let i = 0; i < n; i++) this.bubbles.push(this._bubble(x + rand(-10, 10), y + rand(-10, 10), rand(2, 7))); }

  _tick(now) {
    requestAnimationFrame(this._tick);
    if (document.hidden) return;
    const t = now / 1000, g = this.g, W = this.W, H = this.H, d = this.depth;

    // ---- water ----
    const top = depthColor(Math.max(0, d - 0.05)), bot = depthColor(Math.min(1, d + 0.12));
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, rgb(top)); bg.addColorStop(1, rgb(bot));
    g.fillStyle = bg; g.fillRect(0, 0, W, H);

    // ---- light rays ----
    const rayA = Math.max(0, 0.15 * (1 - d * 2.4));
    if (rayA > 0.005) {
      g.save(); g.globalCompositeOperation = "lighter";
      for (let i = 0; i < 7; i++) {
        const x = W * (0.08 + i * 0.14) + Math.sin(t * 0.3 + i) * 40, w = 40 + (i % 3) * 30;
        const gr = g.createLinearGradient(0, 0, 0, H);
        gr.addColorStop(0, `rgba(190,245,235,${rayA})`); gr.addColorStop(1, "rgba(190,245,235,0)");
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w * 2.4 - 160, H); g.lineTo(x - 160, H); g.closePath(); g.fill();
      }
      g.restore();
    }

    // ---- landmarks (behind the life) ----
    for (const lm of this.landmarks) {
      const r = lm.el.getBoundingClientRect();
      if (r.bottom < -200 || r.top > H + 200) continue;
      const fn = this["_" + lm.type];
      if (fn) { g.save(); fn.call(this, g, r, t); g.restore(); }
    }

    // ---- marine snow ----
    g.fillStyle = "rgb(220,240,235)";
    for (const p of this.snow) {
      const y = (((p.y + t * 0.006 * p.z - scrollY * 0.00025 * p.z) % 1) + 1) % 1;
      g.globalAlpha = (0.18 + p.z * 0.4) * (0.6 + d * 0.5);
      g.beginPath(); g.arc(p.x * W + Math.sin(t * 0.4 + p.y * 9) * 6, y * H, p.r * p.z, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;

    // ---- jellyfish ----
    const jA = Math.min(1, Math.max(0, (d - 0.22) * 2.2));
    if (jA > 0) for (const j of this.jellies) this._jelly(g, j, t, jA);

    // ---- fish ----
    this._fish(g, t);

    // ---- bioluminescent motes: crisp core + small halo ----
    const glowA = Math.min(1, Math.max(0, (d - 0.18) * 1.7));
    if (glowA > 0) {
      g.save(); g.globalCompositeOperation = "lighter";
      for (const m of this.motes) {
        const a = glowA * (0.35 + 0.65 * Math.max(0, Math.sin(t * m.s + m.p)));
        const x = m.x * W + Math.sin(t * 0.2 + m.p) * 20, y = ((((m.y - scrollY * 0.0002) % 1) + 1) % 1) * H;
        const gr = g.createRadialGradient(x, y, 0, x, y, m.r * 5);
        gr.addColorStop(0, `rgba(${m.hue},${a * 0.5})`); gr.addColorStop(1, `rgba(${m.hue},0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, m.r * 5, 0, TAU); g.fill();
        g.fillStyle = `rgba(235,255,240,${a})`; g.beginPath(); g.arc(x, y, m.r * 0.6, 0, TAU); g.fill();
      }
      g.restore();
    }

    // ---- bubbles ----
    g.lineWidth = 1;
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.y += b.vy; b.w += 0.12; b.life -= 0.006;
      const x = b.x + Math.sin(b.w) * 3;
      g.globalAlpha = Math.max(0, b.life);
      g.strokeStyle = "rgba(220,255,245,.75)";
      g.beginPath(); g.arc(x, b.y, b.r, 0, TAU); g.stroke();
      g.fillStyle = "rgba(255,255,255,.8)";
      g.beginPath(); g.arc(x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.25, 0, TAU); g.fill();
      if (b.life <= 0 || b.y < -10) this.bubbles.splice(i, 1);
    }
    g.globalAlpha = 1;

    // ---- cursor lantern ----
    if (this.mouse.x > -100 && d > 0.06) {
      const r = 240, m = this.mouse;
      const gr = g.createRadialGradient(m.x, m.y, 0, m.x, m.y, r);
      gr.addColorStop(0, `rgba(150,255,175,${0.04 + d * 0.12})`); gr.addColorStop(1, "rgba(150,255,175,0)");
      g.fillStyle = gr; g.fillRect(m.x - r, m.y - r, r * 2, r * 2);
    }
  }

  // ============ creatures ============
  _jelly(g, j, t, alpha) {
    const W = this.W, H = this.H;
    const pulse = (Math.sin(t * 1.6 + j.p) + 1) / 2; // 0..1
    j.y -= (0.0004 + pulse * 0.0009) * j.s;
    if (j.y < -0.15) { j.y = 1.15; j.x = rand(0.1, 0.9); }
    const x = j.x * W + Math.sin(t * 0.3 + j.p) * 30;
    const y = ((((j.y - scrollY * 0.00012) % 1.3) + 1.3) % 1.3) * H - 0.15 * H;
    const s = 26 * j.s, bw = s * (1 - pulse * 0.18), bh = s * (0.7 + pulse * 0.15);
    g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = "lighter";
    const halo = g.createRadialGradient(x, y, 0, x, y, s * 2.4);
    halo.addColorStop(0, `rgba(${j.hue},.16)`); halo.addColorStop(1, `rgba(${j.hue},0)`);
    g.fillStyle = halo; g.beginPath(); g.arc(x, y, s * 2.4, 0, TAU); g.fill();
    // tentacles
    g.strokeStyle = `rgba(${j.hue},.45)`; g.lineWidth = 1.1;
    for (let k = 0; k < 6; k++) {
      const tx = x - bw * 0.7 + (k / 5) * bw * 1.4;
      g.beginPath(); g.moveTo(tx, y);
      for (let q = 1; q <= 8; q++) g.lineTo(tx + Math.sin(t * 2 + k + q * 0.6 + j.p) * (3 + q), y + q * s * 0.28);
      g.stroke();
    }
    // bell
    const bell = g.createRadialGradient(x, y - bh * 0.4, 1, x, y, bw);
    bell.addColorStop(0, `rgba(255,255,255,.55)`); bell.addColorStop(0.5, `rgba(${j.hue},.35)`); bell.addColorStop(1, `rgba(${j.hue},.08)`);
    g.fillStyle = bell;
    g.beginPath(); g.ellipse(x, y, bw, bh, 0, Math.PI, TAU); g.quadraticCurveTo(x, y + bh * 0.35, x - bw, y); g.fill();
    g.strokeStyle = `rgba(${j.hue},.8)`; g.lineWidth = 1;
    g.beginPath(); g.ellipse(x, y, bw, bh, 0, Math.PI, TAU); g.stroke();
    g.restore();
  }

  _fish(g, t) {
    const W = this.W, H = this.H, deep = this.depth > 0.4;
    this.schools.forEach((s, i) => {
      s.t += 0.003;
      s.x = W * (0.5 + 0.34 * Math.sin(s.t * (1.1 + i * 0.3) + i * 2));
      s.y = H * (0.45 + 0.28 * Math.sin(s.t * (1.9 - i * 0.4) + 1 + i));
    });
    const F = this.fish, m = this.mouse;
    for (const f of F) {
      let cx = 0, cy = 0, ax = 0, ay = 0, sx = 0, sy = 0, n = 0;
      for (const o of F) {
        if (o === f || o.school !== f.school) continue;
        const dx = o.x - f.x, dy = o.y - f.y, dd = dx * dx + dy * dy;
        if (dd < 5000) {
          n++; cx += o.x; cy += o.y; ax += o.vx; ay += o.vy;
          if (dd < 500) { sx -= dx / (dd + 1) * 18; sy -= dy / (dd + 1) * 18; }
        }
      }
      const home = this.schools[f.school];
      let fx = (home.x - f.x) * 0.0006, fy = (home.y - f.y) * 0.0006;
      if (n) { fx += (cx / n - f.x) * 0.002 + (ax / n - f.vx) * 0.04; fy += (cy / n - f.y) * 0.002 + (ay / n - f.vy) * 0.04; }
      fx += sx * 0.05; fy += sy * 0.05;
      const dx = f.x - m.x, dy = f.y - m.y, dm = Math.hypot(dx, dy);
      if (dm < 160) { fx += (dx / dm) * 0.6 * (1 - dm / 160); fy += (dy / dm) * 0.6 * (1 - dm / 160); }
      f.vx = (f.vx + fx) * 0.985; f.vy = (f.vy + fy) * 0.985;
      const sp = Math.hypot(f.vx, f.vy);
      const max = dm < 160 ? 5 : 2.4;
      if (sp > max) { f.vx *= max / sp; f.vy *= max / sp; }
      if (sp < 0.5) f.vx += Math.cos(f.o) * 0.08;
      f.x += f.vx; f.y += f.vy;
      if (f.x < -60) f.x = W + 50; if (f.x > W + 60) f.x = -50;
      if (f.y < -60) f.y = H + 50; if (f.y > H + 60) f.y = -50;

      const ang = Math.atan2(f.vy, f.vx), wag = Math.sin(t * (8 + sp * 3) + f.o) * 0.3;
      g.save(); g.translate(f.x, f.y); g.rotate(ang); g.scale(f.s, f.s);
      if (deep) {
        g.globalCompositeOperation = "lighter";
        g.strokeStyle = "rgba(160,255,190,.75)"; g.fillStyle = "rgba(150,255,175,.12)"; g.lineWidth = 1;
      } else {
        const body = g.createLinearGradient(0, -5, 0, 5);
        body.addColorStop(0, "rgba(40,90,110,.95)"); body.addColorStop(0.55, "rgba(150,200,205,.95)"); body.addColorStop(1, "rgba(220,240,235,.9)");
        g.fillStyle = body; g.strokeStyle = "rgba(0,0,0,0)";
      }
      g.beginPath();
      g.moveTo(13, 0); g.quadraticCurveTo(4, -6.5, -8, -2.2); g.lineTo(-8, 2.2); g.quadraticCurveTo(4, 6.5, 13, 0); g.closePath();
      g.fill(); g.stroke();
      g.save(); g.translate(-8, 0); g.rotate(wag);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(-8, -5.5); g.quadraticCurveTo(-5.5, 0, -8, 5.5); g.closePath(); g.fill(); g.stroke();
      g.restore();
      g.fillStyle = deep ? "rgba(220,255,230,.9)" : "rgba(10,20,25,.9)";
      g.beginPath(); g.arc(8, -1.2, 1.1, 0, TAU); g.fill();
      g.restore();
    }
  }

  // ============ landmarks ============
  _shallows(g, r, t) {
    // caustic light dancing over the top of the section
    g.globalCompositeOperation = "lighter";
    const y0 = Math.max(0, r.top - 100), y1 = Math.min(this.H, r.top + r.height * 0.6);
    g.strokeStyle = "rgba(200,255,240,.05)"; g.lineWidth = 6;
    for (let k = 0; k < 14; k++) {
      g.beginPath();
      for (let x = 0; x <= this.W; x += 40) {
        const y = y0 + ((k / 14) * (y1 - y0)) + Math.sin(x * 0.012 + t * 0.9 + k) * 18 + Math.sin(x * 0.03 - t * 0.6 + k * 2) * 8;
        x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke();
    }
  }

  _kelp(g, r, t) {
    const base = r.bottom + 40, height = r.height * 0.9;
    const strand = (x, h, i, col) => {
      const segs = 14;
      let px = x, py = base;
      for (let s = 1; s <= segs; s++) {
        const k = s / segs;
        const nx = x + Math.sin(t * 0.8 + i + k * 3) * 22 * k + Math.sin(t * 1.7 + i * 2) * 6 * k;
        const ny = base - h * k;
        g.strokeStyle = col; g.lineWidth = 10 * (1 - k) + 2;
        g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
        if (s % 2 === 0) { // blades
          g.fillStyle = col;
          const dir = s % 4 === 0 ? 1 : -1;
          g.beginPath(); g.moveTo(nx, ny);
          g.quadraticCurveTo(nx + dir * 26, ny - 10 + Math.sin(t + s) * 4, nx + dir * 40, ny + 6);
          g.quadraticCurveTo(nx + dir * 18, ny + 4, nx, ny); g.fill();
        }
        px = nx; py = ny;
      }
    };
    const cols = ["rgba(20,70,48,.85)", "rgba(30,95,62,.75)", "rgba(14,52,38,.9)"];
    for (let i = 0; i < 9; i++) {
      strand(this.W * (0.01 + i * 0.022), height * (0.55 + (i % 3) * 0.17), i, cols[i % 3]);
      strand(this.W * (0.99 - i * 0.022), height * (0.5 + ((i + 1) % 3) * 0.17), i + 9, cols[(i + 1) % 3]);
    }
  }

  _wreck(g, r, t) {
    // a sunken ship hull on the right, a broken mast and drifting rigging
    const W = this.W, b = r.bottom - 10, x0 = W * 0.68;
    g.fillStyle = "rgba(6,22,26,.92)";
    g.beginPath();
    g.moveTo(x0, b); g.quadraticCurveTo(x0 - 40, b - r.height * 0.22, x0 + 30, b - r.height * 0.34);
    g.lineTo(W + 20, b - r.height * 0.42); g.lineTo(W + 20, b); g.closePath(); g.fill();
    g.strokeStyle = "rgba(90,160,150,.18)"; g.lineWidth = 1.5;
    for (let k = 1; k < 7; k++) {
      g.beginPath(); g.moveTo(x0 - 10 + k * 4, b - k * r.height * 0.045); g.lineTo(W + 20, b - k * r.height * 0.055); g.stroke();
    }
    // portholes with a faint glow
    for (let k = 0; k < 4; k++) {
      const px = x0 + 80 + k * 70, py = b - r.height * 0.2 - k * 6;
      const gr = g.createRadialGradient(px, py, 0, px, py, 18);
      gr.addColorStop(0, "rgba(170,255,200,.5)"); gr.addColorStop(1, "rgba(170,255,200,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(px, py, 18, 0, TAU); g.fill();
      g.strokeStyle = "rgba(140,200,180,.35)"; g.beginPath(); g.arc(px, py, 7, 0, TAU); g.stroke();
    }
    // mast
    g.strokeStyle = "rgba(6,22,26,.95)"; g.lineWidth = 9;
    const mx = x0 + 120, my = b - r.height * 0.36;
    g.beginPath(); g.moveTo(mx, my); g.lineTo(mx - 220, my - r.height * 0.5); g.stroke();
    g.lineWidth = 1.2; g.strokeStyle = "rgba(120,180,170,.25)";
    for (let k = 0; k < 4; k++) {
      g.beginPath(); g.moveTo(mx - 50 - k * 40, my - (r.height * 0.5) * ((50 + k * 40) / 220));
      g.quadraticCurveTo(mx + 30 - k * 20, my - 40 + Math.sin(t + k) * 10, W, b - r.height * 0.42 + k * 20); g.stroke();
    }
    // debris on the left
    g.fillStyle = "rgba(6,22,26,.85)";
    g.save(); g.translate(W * 0.08, b); g.rotate(-0.25); g.fillRect(-60, -18, 150, 16); g.restore();
  }

  _reef(g, r, t) {
    const b = r.bottom + 10, W = this.W;
    const coral = (x, y, len, ang, depth, col) => {
      if (depth === 0 || len < 4) return;
      const sway = Math.sin(t * 0.9 + x * 0.01) * 0.05;
      const x2 = x + Math.cos(ang + sway) * len, y2 = y + Math.sin(ang + sway) * len;
      g.strokeStyle = col; g.lineWidth = depth * 2.2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      coral(x2, y2, len * 0.75, ang - 0.45, depth - 1, col);
      coral(x2, y2, len * 0.75, ang + 0.4, depth - 1, col);
    };
    const cols = ["rgba(190,90,110,.55)", "rgba(220,140,90,.5)", "rgba(150,110,200,.5)", "rgba(90,170,150,.5)"];
    for (let i = 0; i < 7; i++) {
      coral(W * (0.03 + i * 0.045), b, 34 + (i % 3) * 10, -Math.PI / 2 + (i % 2 ? 0.15 : -0.15), 5, cols[i % 4]);
      coral(W * (0.97 - i * 0.045), b, 34 + ((i + 1) % 3) * 10, -Math.PI / 2 + (i % 2 ? -0.15 : 0.15), 5, cols[(i + 2) % 4]);
    }
    // sea fans
    [[W * 0.2, "rgba(230,120,140,.35)"], [W * 0.8, "rgba(240,170,110,.35)"]].forEach(([x, c]) => {
      g.strokeStyle = c; g.lineWidth = 1;
      for (let k = 0; k < 18; k++) {
        const a = -Math.PI + (k / 17) * Math.PI;
        g.beginPath(); g.moveTo(x, b); g.quadraticCurveTo(x + Math.cos(a) * 40, b - 60, x + Math.cos(a) * 80 + Math.sin(t + k) * 3, b + Math.sin(a) * 110); g.stroke();
      }
    });
    // anemones
    for (let i = 0; i < 5; i++) {
      const x = W * (0.3 + i * 0.1), c = i % 2 ? "rgba(255,170,200,.5)" : "rgba(170,255,210,.45)";
      g.strokeStyle = c; g.lineWidth = 2;
      for (let k = 0; k < 9; k++) {
        const a = -Math.PI / 2 + (k - 4) * 0.18;
        g.beginPath(); g.moveTo(x, b);
        g.quadraticCurveTo(x + Math.cos(a) * 14, b - 18, x + Math.cos(a + Math.sin(t * 1.5 + k) * 0.25) * 22, b - 30 + Math.sin(t * 2 + k) * 3); g.stroke();
      }
    }
  }

  _grotto(g, r, t) {
    const W = this.W, top = r.top - 40, bot = r.bottom + 40;
    const wall = (side) => {
      g.fillStyle = "rgba(3,12,16,.95)";
      g.beginPath();
      const x0 = side < 0 ? -10 : W + 10;
      g.moveTo(x0, top);
      for (let k = 0; k <= 12; k++) {
        const y = top + (k / 12) * (bot - top);
        const w = W * (0.07 + 0.05 * Math.sin(k * 1.7) + 0.03 * Math.sin(k * 3.1));
        g.lineTo(side < 0 ? w : W - w, y);
      }
      g.lineTo(x0, bot); g.closePath(); g.fill();
      // glowing crystals
      g.globalCompositeOperation = "lighter";
      for (let k = 1; k < 12; k += 2) {
        const y = top + (k / 12) * (bot - top);
        const w = W * (0.07 + 0.05 * Math.sin(k * 1.7) + 0.03 * Math.sin(k * 3.1));
        const x = side < 0 ? w - 6 : W - w + 6;
        const a = 0.35 + 0.3 * Math.sin(t * 1.3 + k);
        g.fillStyle = `rgba(140,230,255,${a})`;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + side * -14, y - 22); g.lineTo(x + side * -4, y + 2); g.closePath(); g.fill();
        const gr = g.createRadialGradient(x, y - 8, 0, x, y - 8, 30);
        gr.addColorStop(0, `rgba(140,230,255,${a * 0.3})`); gr.addColorStop(1, "rgba(140,230,255,0)");
        g.fillStyle = gr; g.beginPath(); g.arc(x, y - 8, 30, 0, TAU); g.fill();
      }
      g.globalCompositeOperation = "source-over";
    };
    wall(-1); wall(1);
  }

  _trench(g, r, t) {
    const W = this.W, top = r.top - 100, bot = r.bottom + 100;
    // a whale glides by far away
    this.whale.x += this.whale.speed / 60;
    if (this.whale.x > 1.5) this.whale.x = -0.5;
    const wx = this.whale.x * W, wy = r.top + r.height * 0.32 + Math.sin(t * 0.3) * 10;
    g.save(); g.translate(wx, wy); g.scale(2.2, 2.2);
    g.fillStyle = "rgba(10,30,40,.55)";
    g.beginPath(); g.moveTo(60, 0); g.bezierCurveTo(40, -22, -40, -20, -70, -4); g.lineTo(-100, -18 + Math.sin(t) * 4); g.lineTo(-92, 2);
    g.lineTo(-104, 16 + Math.sin(t) * 4); g.lineTo(-70, 6); g.bezierCurveTo(-30, 18, 30, 16, 60, 0); g.fill();
    g.beginPath(); g.moveTo(10, 8); g.lineTo(-6, 24 + Math.sin(t * 0.8) * 3); g.lineTo(-12, 10); g.fill();
    g.restore();
    // trench walls
    const wall = (side) => {
      g.fillStyle = "rgba(2,8,12,.97)";
      g.beginPath();
      const x0 = side < 0 ? -10 : W + 10;
      g.moveTo(x0, top);
      for (let k = 0; k <= 16; k++) {
        const y = top + (k / 16) * (bot - top);
        const w = W * (0.12 + 0.04 * Math.sin(k * 2.3 + side) + 0.02 * Math.sin(k * 5.1));
        g.lineTo(side < 0 ? w : W - w, y);
      }
      g.lineTo(x0, bot); g.closePath(); g.fill();
    };
    wall(-1); wall(1);
  }

  _seafloor(g, r, t) {
    const W = this.W, b = Math.min(r.bottom, this.H + 400);
    g.fillStyle = "rgba(48,40,28,.95)";
    g.beginPath(); g.moveTo(0, b);
    for (let x = 0; x <= W; x += 30) g.lineTo(x, b - 120 - Math.sin(x * 0.006) * 40 - Math.sin(x * 0.017) * 14);
    g.lineTo(W, b); g.closePath(); g.fill();
    g.fillStyle = "rgba(28,24,18,.95)";
    [[0.15, 50], [0.62, 36], [0.86, 60], [0.4, 26]].forEach(([fx, s]) => {
      const x = W * fx, y = b - 120 - Math.sin(x * 0.006) * 40 - Math.sin(x * 0.017) * 14;
      g.beginPath(); g.ellipse(x, y + 6, s, s * 0.55, 0, Math.PI, TAU); g.fill();
    });
    g.strokeStyle = "rgba(60,110,70,.6)"; g.lineWidth = 2;
    for (let i = 0; i < 40; i++) {
      const x = (i / 40) * W + (i % 3) * 7, y = b - 118 - Math.sin(x * 0.006) * 40 - Math.sin(x * 0.017) * 14;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.sin(t + i) * 8, y - 20, x + Math.sin(t * 1.2 + i) * 12, y - 34 - (i % 4) * 6); g.stroke();
    }
  }
}
