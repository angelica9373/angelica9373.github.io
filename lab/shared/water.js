// ============================================================
// WATER — paints an oil painting onto a <canvas> and lets you
// make real ripples in it (WebGL).
//
// How it works, in plain words:
//  1. A small grid of numbers (the "height map") remembers how
//     high the water is at each spot. Every frame each cell takes
//     the average of its neighbours, so a bump spreads out as a ring.
//  2. A tiny GPU program (the shader) draws the painting, nudging
//     each pixel by the slope of the water so it looks refracted,
//     plus a soft highlight on the crests.
//
//  const water = new Water(canvas);
//  await water.setImage("art/home.jpg");
//  water.drop(x, y);            // x,y in world pixels
//  water.transitionTo(url);     // wave-wipe to another painting
// ============================================================

const VERT = `
attribute vec2 aPos;
varying vec2 vScreen;
void main() {
  vScreen = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5); // 0..1, top-left origin
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision mediump float;
varying vec2 vScreen;
uniform sampler2D uImg0;
uniform sampler2D uImg1;
uniform sampler2D uHeight;
uniform vec4 uFit0;      // scale.xy, offset.xy  (cover-fit of painting 0 into the world)
uniform vec4 uFit1;
uniform vec2 uCam;       // world px of the top-left of the view
uniform vec2 uView;      // view size in world px
uniform vec2 uWorld;     // world size in px
uniform vec2 uTexel;     // 1 / height-map size
uniform float uMix;      // 0 = painting 0, 1 = painting 1
uniform float uTime;
uniform float uStrength;

void main() {
  vec2 world = uCam + vScreen * uView;
  vec2 uv = world / uWorld;

  float hL = texture2D(uHeight, uv - vec2(uTexel.x, 0.0)).r;
  float hR = texture2D(uHeight, uv + vec2(uTexel.x, 0.0)).r;
  float hU = texture2D(uHeight, uv - vec2(0.0, uTexel.y)).r;
  float hD = texture2D(uHeight, uv + vec2(0.0, uTexel.y)).r;
  vec2 slope = vec2(hR - hL, hD - hU);

  vec2 duv = uv + slope * uStrength;
  vec4 c0 = texture2D(uImg0, duv * uFit0.xy + uFit0.zw);
  vec4 c1 = texture2D(uImg1, duv * uFit1.xy + uFit1.zw);

  // A wave-shaped wipe for transitions: the edge wobbles like a tide line.
  float edge = uMix * 1.35 - 0.15 + 0.05 * sin(uv.x * 18.0 + uTime * 3.0) + 0.03 * sin(uv.x * 41.0 - uTime * 2.0);
  float m = smoothstep(edge + 0.06, edge - 0.06, 1.0 - uv.y);
  if (uMix <= 0.0) m = 0.0;
  if (uMix >= 1.0) m = 1.0;
  vec4 col = mix(c0, c1, m);

  // foam line on the tide edge
  float foam = (uMix > 0.0 && uMix < 1.0) ? smoothstep(0.018, 0.0, abs((1.0 - uv.y) - edge)) : 0.0;

  // soft highlight on the ripple crests
  vec3 n = normalize(vec3(-slope * 6.0, 1.0));
  float spec = pow(max(dot(n, normalize(vec3(-0.4, -0.5, 1.0))), 0.0), 40.0);
  float lit = length(slope) * 4.0;

  gl_FragColor = vec4(col.rgb + spec * 0.25 * min(lit * 6.0, 1.0) + foam * 0.22, 1.0);
}`;

export class Water {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.cell = opts.cell || 5;            // world px per height-map cell
    this.damping = opts.damping || 0.982;
    this.strength = opts.strength ?? 0.9;
    this.world = { w: 1, h: 1 };
    this.cam = { x: 0, y: 0 };
    this.view = { w: 1, h: 1 };
    this.mix = 0;
    this.images = [null, null];
    this.onFrame = null;
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false });
    this.gl = gl;
    if (!gl) { this.fallback = true; return; }

    const prog = this._program(VERT, FRAG);
    this.prog = prog;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.u = {};
    for (const n of ["uImg0", "uImg1", "uHeight", "uFit0", "uFit1", "uCam", "uView", "uWorld", "uTexel", "uMix", "uTime", "uStrength"]) {
      this.u[n] = gl.getUniformLocation(prog, n);
    }
    this.tex = [this._tex(), this._tex(), this._tex()];
    gl.uniform1i(this.u.uImg0, 0);
    gl.uniform1i(this.u.uImg1, 1);
    gl.uniform1i(this.u.uHeight, 2);

    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _program(vs, fs) {
    const gl = this.gl;
    const mk = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    return p;
  }

  _tex() {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 30, 40, 255]));
    return t;
  }

  static load(url) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = url;
    });
  }

  /** Size of the canvas on screen (css px). Call on resize. */
  resize(w, h) {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + "px";
    this.canvas.style.height = h + "px";
    this.view = { w, h };
    if (this.gl) this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  /** The "world" is the area the ripples live in (px). For a full-screen backdrop it equals the view. */
  setWorld(w, h) {
    this.world = { w, h };
    this.gw = Math.max(8, Math.ceil(w / this.cell));
    this.gh = Math.max(8, Math.ceil(h / this.cell));
    this.a = new Float32Array(this.gw * this.gh);
    this.b = new Float32Array(this.gw * this.gh);
    this.bytes = new Uint8Array(this.gw * this.gh);
  }

  setCamera(x, y) { this.cam = { x, y }; }

  _fit(img) {
    // "cover" fit of the image into the world, as uv scale + offset
    if (!img) return [1, 1, 0, 0];
    const wa = this.world.w / this.world.h, ia = img.width / img.height;
    let sx = 1, sy = 1;
    if (ia > wa) sx = wa / ia; else sy = ia / wa;
    return [sx, sy, (1 - sx) / 2, (1 - sy) / 2];
  }

  _upload(i, img) {
    if (!this.gl) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[i]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  }

  async setImage(url) {
    const img = typeof url === "string" ? await Water.load(url) : url;
    this.images[0] = img;
    this._upload(0, img);
    this.mix = 0;
    if (this.fallback) this.canvas.style.background = `center / cover url(${img.src})`;
    return img;
  }

  /** Wave-wipe from the current painting to a new one. */
  async transitionTo(url, ms = 1400) {
    const img = typeof url === "string" ? await Water.load(url) : url;
    if (this.fallback || this.reduced) return this.setImage(img);
    this.images[1] = img;
    this._upload(1, img);
    const t0 = performance.now();
    await new Promise((res) => {
      const step = (t) => {
        const k = Math.min(1, (t - t0) / ms);
        this.mix = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        if (k < 1) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
    // promote painting 1 to painting 0
    this.images[0] = img;
    this._upload(0, img);
    this.mix = 0;
    return img;
  }

  /** Drop a pebble. x,y in world px. */
  drop(x, y, radius = 14, strength = 1) {
    if (!this.a) return;
    const gx = x / this.cell, gy = y / this.cell, r = Math.max(1, radius / this.cell);
    const x0 = Math.max(1, Math.floor(gx - r)), x1 = Math.min(this.gw - 2, Math.ceil(gx + r));
    const y0 = Math.max(1, Math.floor(gy - r)), y1 = Math.min(this.gh - 2, Math.ceil(gy + r));
    for (let j = y0; j <= y1; j++) {
      for (let i = x0; i <= x1; i++) {
        const d = Math.hypot(i - gx, j - gy) / r;
        if (d < 1) this.a[j * this.gw + i] -= strength * 0.5 * (Math.cos(d * Math.PI) + 1);
      }
    }
  }

  _step() {
    const { gw, gh, damping } = this;
    let a = this.a, b = this.b;
    for (let j = 1; j < gh - 1; j++) {
      const row = j * gw;
      for (let i = 1; i < gw - 1; i++) {
        const k = row + i;
        b[k] = ((a[k - 1] + a[k + 1] + a[k - gw] + a[k + gw]) * 0.5 - b[k]) * damping;
      }
    }
    this.a = b; this.b = a;
    const out = this.bytes, h = this.a;
    for (let k = 0; k < out.length; k++) {
      const v = 128 + h[k] * 60;
      out[k] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
  }

  _loop(t) {
    requestAnimationFrame(this._loop);
    if (this.onFrame) this.onFrame(t);
    if (!this.a || !this.images[0]) return;
    this._step();
    const gl = this.gl, u = this.u;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[2]);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, this.gw, this.gh, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, this.bytes);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.uniform4fv(u.uFit0, this._fit(this.images[0]));
    gl.uniform4fv(u.uFit1, this._fit(this.images[1] || this.images[0]));
    gl.uniform2f(u.uCam, this.cam.x, this.cam.y);
    gl.uniform2f(u.uView, this.view.w, this.view.h);
    gl.uniform2f(u.uWorld, this.world.w, this.world.h);
    gl.uniform2f(u.uTexel, 1 / this.gw, 1 / this.gh);
    gl.uniform1f(u.uMix, this.mix);
    gl.uniform1f(u.uTime, t / 1000);
    gl.uniform1f(u.uStrength, this.strength * 0.02);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Wire up "cursor leaves ripples, click drops a pebble". toWorld(e) maps an event to world px. */
  bindPointer(target, toWorld) {
    let last = 0;
    target.addEventListener("pointermove", (e) => {
      if (this.reduced) return;
      const now = performance.now();
      if (now - last < 30) return;
      last = now;
      const p = toWorld(e);
      this.drop(p.x, p.y, 10, 0.35);
    });
    target.addEventListener("pointerdown", (e) => {
      const p = toWorld(e);
      this.drop(p.x, p.y, 26, 2.2);
    });
  }
}
