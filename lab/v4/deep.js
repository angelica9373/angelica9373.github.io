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
const COLORS = { abyss: [4, 9, 12], teal: [11, 42, 48], bone: [232, 239, 234], mint: [140, 245, 196], ember: [255, 154, 77] };
// glyph atlas: each set is a ramp from dim to bright
const SETS = {
  water: " .·:-~=+*",
  fill: " .,:;-=+*",
  line: "-\\|/",
  digit: "0123456789",
  fish: "<>o°.()_'^",
};
const GLYPHS = SETS.water + SETS.fill + SETS.line + SETS.digit + SETS.fish;
const OFF = { water: 0, fill: SETS.water.length, line: SETS.water.length + SETS.fill.length, digit: SETS.water.length + SETS.fill.length + SETS.line.length };
OFF.fish = OFF.digit + SETS.digit.length;

// shapes the fish school swims into (each # is a fish; y up)
const shape = (rows) => {
  const out = [], h = rows.length, w = Math.max(...rows.map((r) => r.length));
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === "#") out.push([x - (w - 1) / 2, (h - 1) / 2 - y]); }));
  return out;
};
const SHAPES = {
  bars: shape(["      #", "    # #", "  # # #", "# # # #", "#######"]),
  arrow: shape(["   #   ", "  ###  ", " # # # ", "#  #  #", "   #   ", "   #   "]),
  pin: shape(["  ###  ", " #   # ", " # # # ", " #   # ", "  # #  ", "   #   "]),
  robot: shape(["   #   ", "#######", "# # # #", "#     #", "# ### #", "#######"]),
  cart: shape(["##       ", " ####### ", " #  #  # ", " ######  ", "  #  #   "]),
  mail: shape(["#######", "##   ##", "# # # #", "#  #  #", "#######"]),
};

// the shopping cart in Experience: the cart is drawn in gold characters and
// the school fills the basket, with a few spilling over the top
const CARTS = {
  big: {
    art: ["__                            ",
          "  \\___________________________",
          "   \\                         /",
          "    \\                       / ",
          "     \\_____________________/  ",
          "      \\                       ",
          "       \\____________________  ",
          "         (o)            (o)   "],
    inside: [2, 3], over: [0, -1],
  },
  small: {
    art: ["_                     ",
          " \\____________________",
          "  \\                  /",
          "   \\________________/ ",
          "    \\                 ",
          "     \\_______________ ",
          "       (o)       (o)  "],
    inside: [2], over: [0, -1],
  },
};
for (const c of Object.values(CARTS)) {
  const w = c.art[0].length, h = c.art.length, pts = [];
  for (const j of c.inside) {
    const row = c.art[j], l = row.search(/\S/), r = row.trimEnd().length - 1;
    for (let x = l + 4; x < r - 0.5; x += 4) pts.push([x - w / 2, h / 2 - j]);
  }
  const l1 = c.art[1].search(/\S/), r1 = c.art[1].trimEnd().length - 1;
  c.over.forEach((j, k) => { for (let x = l1 + 5 + k * 2; x < r1 - 1; x += 4) pts.push([x - w / 2, h / 2 - j]); });
  c.pts = pts;
}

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
  uniform sampler2D uData, uAtlas, uFish;
  uniform vec3 uPtr;           // pointer (uv) and how active it is
  uniform vec3 uLamp;          // the cursor's lantern (uv, strength)
  uniform float uStreamT;
  uniform float uIntro;        // seconds into the opening wave (-1 = off)
  uniform vec2 uRes, uCell, uGrid;
  uniform float uTime, uSurface, uDepth, uRayLight, uGlyphs;
  uniform vec4 uRipples[4];
  uniform vec3 cAbyss, cTeal, cBone, cMint, cEmber;
  // ocean colours by depth (sunlit turquoise, blue, coral reef, violet deep)
  const vec3 cAqua = vec3(0.50, 0.93, 0.95), cBlue = vec3(0.30, 0.55, 1.00), cCoral = vec3(1.00, 0.52, 0.44), cViolet = vec3(0.66, 0.55, 1.00), cGold = vec3(1.00, 0.78, 0.40);
  vec3 depthBg(float d) {
    vec3 c0 = vec3(0.035, 0.20, 0.235), c1 = vec3(0.030, 0.14, 0.20), c2 = vec3(0.025, 0.085, 0.17),
         c3 = vec3(0.045, 0.06, 0.14), c4 = vec3(0.055, 0.04, 0.12), c5 = vec3(0.045, 0.03, 0.035);
    if (d < 0.04) return mix(c0, c1, d / 0.04);
    if (d < 0.12) return mix(c1, c2, (d - 0.04) / 0.08);
    if (d < 0.26) return mix(c2, c3, (d - 0.12) / 0.14);
    if (d < 0.48) return mix(c3, c4, (d - 0.26) / 0.22);
    return mix(c4, c5, smoothstep(0.48, 1.0, d));
  }
  // scene state from the page: x last light, y currents, z projects, w ribbons
  uniform vec4 uZone;
  uniform float uFloor, uWarm, uScroll, uSlotKind, uSlotP, uSlotA;
  uniform vec4 uSlot;          // project scene box (uv: x0, y0, x1, y1)
  uniform vec4 uCalm[10];      // text boxes: the scene goes quiet under them
  uniform int uCalmN;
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
      vec2 g = cell + vec2(0.0, floor(uScroll * uGrid.y * 0.35 * sp + uTime * 0.6 * sp));
      float r = hash(g + float(k) * 17.0);
      snow += step(0.985 - 0.01 * float(k), r) * (0.35 + 0.4 * float(k));
    }
    snow *= (1.0 - uSurface * 0.85);

    // ---- depth scenes (each fades in with its section) ----
    vec2 P = vec2(cuv.x * aspect, cuv.y);
    float sc = 0.0; float sIdx = 0.0; vec3 sCol = cBone;
    // 40 m: last light from the surface, slanting down
    if (uZone.x > 0.01) {
      float band = pow(max(0.0, sin(P.x * 6.0 + P.y * 1.2 + sin(P.y * 1.5 + uTime * 0.18) * 0.7)), 14.0);
      float l = band * smoothstep(0.1, 1.0, cuv.y) * 0.55 * uZone.x;
      if (l > sc) { sc = l; sIdx = ${OFF.water.toFixed(1)} + clamp(floor(l * 9.0) + 1.0, 1.0, 4.0); sCol = mix(cBone, cAqua, 0.6) * 0.9; }
    }
    // 120 m: slow currents, very little movement
    if (uZone.y > 0.01) {
      float nn = noise(vec2(P.x * 1.4 - uTime * 0.035, P.y * 16.0));
      float l = smoothstep(0.80, 0.97, nn) * 0.42 * uZone.y;
      if (l > sc) { sc = l; sIdx = ${OFF.water.toFixed(1)} + 5.0; sCol = cBlue * 0.7; }
    }
    // 480 m: ribbons of light
    if (uZone.w > 0.01) {
      float rb = 0.0;
      for (int k = 0; k < 3; k++) {
        float fk = float(k);
        float yk = 0.28 + 0.22 * fk + 0.11 * sin(P.x * 2.0 + uTime * 0.2 + fk * 2.1) + 0.03 * sin(P.x * 6.5 - uTime * 0.3 + fk);
        float dd = (cuv.y - yk);
        rb = max(rb, exp(-dd * dd / 0.00045) * (0.55 + 0.45 * sin(P.x * 3.0 - uTime * 0.5 + fk * 1.7)));
      }
      float l = rb * 0.85 * uZone.w;
      if (l > sc) { sc = l; sIdx = ${OFF.water.toFixed(1)} + clamp(floor(l * 8.0) + 1.0, 1.0, 8.0); sCol = mix(cViolet * 0.7, mix(cViolet, cMint, 0.35), smoothstep(0.2, 0.8, l)); }
    }
    // 1000 m: the seafloor, with the only warm light on the site
    float floorY = 0.04 + uFloor * 0.24 + 0.03 * sin(P.x * 2.6) + 0.015 * sin(P.x * 8.0 + 1.0) + 0.03 * (noise(P * 3.0) - 0.5);
    float warmLight = exp(-pow(distance(P, vec2(aspect * 0.72, -0.05)) / 0.55, 2.0)) * uFloor;
    if (uFloor > 0.01 && cuv.y < floorY) {
      float below = floorY - cuv.y;
      float contour = 1.0 - smoothstep(0.0, 0.25, abs(fract(below * 26.0 + noise(P * 5.0) * 1.5) - 0.5) * 2.0);
      float grain = hash(cell * 1.7);
      float l = (0.18 + 0.5 * contour + 0.15 * grain) * smoothstep(0.0, 0.02, below) * uFloor;
      sc = max(sc * 0.3, l); 
      sIdx = contour > 0.5 ? ${OFF.water.toFixed(1)} + 5.0 : ${OFF.water.toFixed(1)} + clamp(floor(l * 6.0) + 1.0, 1.0, 3.0);
      sCol = mix(cTeal * 2.4, cEmber, clamp(warmLight * 1.6, 0.0, 1.0));
    }

    // the reef: kelp, sea grass and coral grow up as you reach the bottom
    if (uFloor > 0.3) {
      float grow = smoothstep(0.45, 1.0, uFloor);
      float yc = cell.y + 0.5 - floorY * uGrid.y;        // cells above the floor
      float kw = 9.0, kc = floor(cell.x / kw), kh = hash(vec2(kc, 3.1));
      if (kh > 0.3 && yc > -0.5) {
        float hgt = (5.0 + 13.0 * hash(vec2(kc, 1.3))) * grow;
        float bx = (kc + 0.25 + 0.5 * hash(vec2(kc, 7.7))) * kw;
        float ph = uTime * 0.9 + kc * 1.7;
        float s0 = sin(ph + yc * 0.35) * 2.2 * pow(clamp(yc / max(hgt, 0.01), 0.0, 1.0), 2.0);
        float s1 = sin(ph + (yc + 1.0) * 0.35) * 2.2 * pow(clamp((yc + 1.0) / max(hgt, 0.01), 0.0, 1.0), 2.0);
        float dx = cell.x + 0.5 - (bx + s0);
        vec3 kelp = mix(vec3(0.38, 0.95, 0.55), cAqua, kh);
        if (yc < hgt && abs(dx) < 0.55) {
          float sl = s1 - s0;
          sc = 0.75 * grow; sCol = kelp;
          sIdx = ${OFF.line.toFixed(1)} + (sl > 0.35 ? 3.0 : sl < -0.35 ? 1.0 : 2.0);
        } else if (yc > 1.0 && yc < hgt - 1.0 && abs(dx) < 1.6 && hash(vec2(floor(yc * 0.5), kc)) > 0.5) {
          sc = 0.6 * grow; sCol = kelp * 1.1;
          sIdx = dx > 0.0 ? ${(OFF.fish + 6).toFixed(1)} : ${(OFF.fish + 5).toFixed(1)};
        }
      }
      // coral heads in pinks, coral, violet and gold
      float cwid = 13.0, cc = floor((cell.x + 5.0) / cwid), chh = hash(vec2(cc, 9.4));
      if (chh > 0.2 && yc > -0.5) {
        float ccx = (cc + 0.5) * cwid - 5.0 + (hash(vec2(cc, 2.2)) - 0.5) * 4.0;
        float rr = (2.0 + 2.5 * hash(vec2(cc, 5.5))) * grow;
        vec2 dv = vec2((cell.x + 0.5 - ccx) * 0.55, yc - rr * 0.35);
        float dd = length(dv) / max(rr, 0.01) + 0.35 * (noise(vec2(atan(dv.y, dv.x) * 1.6 + cc, cc)) - 0.5);
        if (dd < 1.0) {
          vec3 pal = chh < 0.4 ? vec3(1.0, 0.45, 0.72) : chh < 0.55 ? cCoral : chh < 0.72 ? cViolet : chh < 0.88 ? cGold : cAqua;
          float gh = hash(cell + 4.0);
          float tw = 0.75 + 0.25 * sin(uTime * 2.0 + gh * 6.28);
          sc = (dd > 0.72 ? 0.95 : 0.7) * tw * grow; sCol = pal;
          sIdx = dd > 0.72 ? ${(OFF.fish + 2).toFixed(1)} : gh > 0.5 ? ${(OFF.fill + 8).toFixed(1)} : gh > 0.2 ? ${(OFF.fill + 7).toFixed(1)} : ${(OFF.fill + 3).toFixed(1)};
        }
      }
    }

    // calm areas: the scene goes quiet under text
    float calm = 1.0;
    for (int i = 0; i < 10; i++) {
      if (i >= uCalmN) break;
      vec4 r = uCalm[i];
      vec2 m = min(cuv - r.xy, r.zw - cuv);
      float inside = smoothstep(-0.03, 0.01, min(m.x, m.y * aspect));
      calm = min(calm, 1.0 - 0.9 * inside);
    }

    // ---- project scenes, drawn in their own box ----
    float pm = 0.0; float pIdx = 0.0; vec3 pCol = cBone;
    if (uSlotA > 0.01 && cuv.x > uSlot.x && cuv.x < uSlot.z && cuv.y > uSlot.y && cuv.y < uSlot.w) {
      vec2 q = (cuv - uSlot.xy) / (uSlot.zw - uSlot.xy);
      vec2 cq = (uCell / uRes) / (uSlot.zw - uSlot.xy);       // one cell, in box units
      float p = clamp(uSlotP, 0.0, 1.0);
      float ep = p * p * (3.0 - 2.0 * p);
      // scrolling only takes some scenes part of the way; the pointer does the rest
      ep = min(ep, uSlotKind < 0.5 ? 0.75 : (uSlotKind < 2.5 ? 0.3 : 1.0));
      // the pointer, in box units; act = 1 while it's over (or touching) this box
      vec2 pq = (uPtr.xy - uSlot.xy) / (uSlot.zw - uSlot.xy);
      float act = uPtr.z * step(0.0, pq.x) * step(pq.x, 1.0) * step(0.0, pq.y) * step(pq.y, 1.0);
      float pd = length((q - pq) / cq * vec2(1.0, 0.62));   // distance to the pointer, in cells
      if (uSlotKind < 0.5) {
        // many scattered lights gather into one
        for (int i = 0; i < 22; i++) {
          float fi = float(i);
          vec2 st = vec2(hash(vec2(fi, 1.0)), hash(vec2(fi, 2.0))) * 0.9 + 0.05;
          vec2 home = mix(vec2(0.5), pq, act);
          float g2 = max(ep, act);
          vec2 pos = mix(st, home + 0.02 * vec2(sin(uTime + fi), cos(uTime * 1.3 + fi)), g2 * (0.7 + 0.3 * hash(vec2(fi, 5.0))));
          vec2 dq = abs(q - pos) / cq;
          if (dq.x < 0.55 && dq.y < 0.55) { pm = 0.6 + 0.4 * ep; pIdx = ${OFF.water.toFixed(1)} + (ep > 0.9 ? 8.0 : 7.0); pCol = mix(cBone, cCoral, ep); }
        }
        float rc = length((q - mix(vec2(0.5), pq, act)) / cq);
        float core = exp(-pow(rc / 4.5, 2.0)) * max(ep, act);
        if (core > 0.12 && core > pm * 0.8) { pm = core; pIdx = ${OFF.water.toFixed(1)} + clamp(floor(core * 8.0) + 1.0, 2.0, 8.0); pCol = mix(cBone, cCoral, core); }
      } else if (uSlotKind < 1.5) {
        // a dense wall of characters clears to a few bright lines
        float hh = hash(cell);
        bool line = abs(q.y - 0.32) < cq.y * 0.5 || abs(q.y - 0.5) < cq.y * 0.5 || abs(q.y - 0.68) < cq.y * 0.5;
        float wipe = act * (1.0 - smoothstep(5.0, 8.0, pd));
        if (line) { pm = 0.5 + 0.5 * max(ep, wipe); pIdx = ${OFF.line.toFixed(1)}; pCol = mix(cBone, cCoral, max(ep, wipe)); }
        else if (hh > ep * 1.05 && hh > wipe * 1.05) { pm = 0.35 + 0.3 * hash(cell + 3.0); pIdx = ${OFF.fill.toFixed(1)} + 2.0 + floor(hash(cell + floor(uTime * 2.0)) * 7.0); pCol = cBone * 0.7; }
      } else if (uSlotKind < 2.5) {
        // seafloor contour lines become a neighborhood map
        float f = noise(q * 3.2 + 1.7) * 5.0;
        float contour = 1.0 - smoothstep(0.0, 0.3, abs(fract(f) - 0.5) * 2.0 - 0.6);
        vec2 gq = abs(fract(q * vec2(5.0, 4.0)) - 0.5);
        float street = max(step(gq.x, cq.x * 2.4), step(gq.y, cq.y * 1.9));
        vec2 blk = floor(q * vec2(5.0, 4.0));
        vec2 ctr = (blk + 0.5) / vec2(5.0, 4.0);
        float store = step(0.55, hash(blk)) * step(abs(q.x - ctr.x), cq.x * 0.5) * step(abs(q.y - ctr.y), cq.y * 0.5);
        float lens = act * (1.0 - smoothstep(6.0, 10.0, pd));
        float ep2 = max(ep, lens);
        float m1 = contour * (1.0 - ep2), m2 = street * ep2;
        if (m1 > 0.3) { pm = 0.45 * m1; pIdx = ${OFF.water.toFixed(1)} + 5.0; pCol = cBlue * 0.65; }
        if (m2 > 0.3) { pm = 0.5 * m2; pIdx = ${OFF.water.toFixed(1)} + 1.0 + step(gq.y, cq.y * 1.9) * 3.0; pCol = cBone * 0.8; }
        if (store > 0.5 && ep2 > 0.6) { pm = 1.0; pIdx = ${OFF.water.toFixed(1)} + 7.0; pCol = cCoral; }
      } else if (uSlotKind < 3.5) {
        // a stream of digits halts, corrects, then flows again
        float tc = mod(uStreamT, 6.0);
        float te = tc < 3.0 ? tc : (tc < 4.4 ? 3.0 : tc - 1.4);
        te += floor(uStreamT / 6.0) * 4.6;
        float colSpeed = 0.7 + hash(vec2(cell.x, 9.0)) * 0.8;
        vec2 key = vec2(cell.x, floor(cell.y + te * colSpeed * 6.0));
        if (hash(key) > 0.45) { pm = 0.4 + 0.3 * hash(key + 1.0); pIdx = ${OFF.digit.toFixed(1)} + floor(hash(key + 2.0) * 10.0); pCol = cBone * 0.75; }
        bool halted = (tc > 3.0 && tc < 4.4) || act > 0.5;
        float hy = act > 0.5 ? pq.y : 0.5;
        if (halted && abs(q.y - hy) < cq.y * 0.5) { pm = 1.0; pCol = cCoral; pIdx = ${OFF.digit.toFixed(1)} + floor(hash(vec2(cell.x, 77.0)) * 10.0); }
      } else {
        // a dim nationwide field of points; new ones light up near home, and a
        // sweep goes out once a week (once every few seconds here)
        vec2 c = vec2(0.5);
        float h1 = hash(cell * 0.73 + 4.0);
        if (h1 > 0.9) { pm = 0.45; pIdx = ${OFF.water.toFixed(1)} + 3.0; pCol = cBlue * 0.7; }
        vec2 sc0 = mix(c, pq, act);
        float rd = length((q - sc0) / cq * vec2(1.0, 0.62));
        // hidden competitors light up under the pointer
        float h2 = hash(cell * 1.31 + 9.0);
        if (act > 0.5 && h2 > 0.93 && pd < 9.0) { pm = 1.0 - pd / 12.0; pIdx = ${OFF.fish.toFixed(1)} + 2.0; pCol = cCoral; }
        float sweep = mod(uTime * (0.35 + 0.4 * act), 1.0) * 34.0;
        float ring = 1.0 - smoothstep(0.0, 1.2, abs(rd - sweep));
        if (ring > 0.3 && pm < 0.3) { pm = 0.35 * ring * (1.0 - sweep / 34.0); pIdx = ${OFF.water.toFixed(1)} + 3.0; pCol = cCoral * 0.8; }
        for (int i = 0; i < 7; i++) {
          float fi = float(i);
          float ang = fi * 2.39 + 0.4, rr = 0.12 + 0.05 * fi;
          vec2 pos = c + vec2(cos(ang) * rr * 0.62, sin(ang) * rr);
          float on = step(fi / 7.0, ep);
          vec2 dq = abs(q - pos) / cq;
          if (on > 0.5 && dq.x < 0.55 && dq.y < 0.55) { pm = 1.0; pIdx = ${OFF.water.toFixed(1)} + 8.0; pCol = cCoral; }
        }
        vec2 dh = abs(q - c) / cq;
        if (dh.x < 0.55 && dh.y < 0.55) { pm = 1.0; pIdx = ${OFF.water.toFixed(1)} + 7.0; pCol = cBone; }
      }
      pm *= uSlotA;
    }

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

    vec3 bg = depthBg(uDepth) * (0.78 + 0.32 * cuv.y);
    // the zone's own colour, for accents
    vec3 accent = cMint;
    float zs = uZone.x + uZone.y + uZone.z + uZone.w;
    if (zs > 0.05) accent = mix(cMint, (cAqua * uZone.x + cBlue * uZone.y + cCoral * uZone.z + cViolet * uZone.w) / zs, min(1.0, zs));
    vec3 col = bg;
    float lamp = uLamp.z * exp(-pow(length(vec2((cuv.x - uLamp.x) * aspect, cuv.y - uLamp.y)) / 0.26, 2.0));
    col += accent * lamp * 0.05;

    // under text and project scenes the ray turns into a soft, out-of-focus shape
    float behind = clamp((1.0 - calm) / 0.9, 0.0, 1.0);
    if (behind > 0.01) {
      float br = 0.0, bg2 = 0.0;
      for (int i = 0; i < 12; i++) {
        float an = float(i) * 0.5236 + 0.26 * float(i / 6);
        float rr = i < 6 ? 1.6 : 3.4;
        vec4 sm = texture2D(uData, px / uRes + vec2(cos(an), sin(an)) * tx * rr);
        br += sm.r; bg2 += sm.g;
      }
      vec4 sm0 = texture2D(uData, px / uRes);
      br = (br + 3.0 * sm0.r) / 15.0; bg2 = (bg2 + 3.0 * sm0.g) / 15.0;
      col += mix(cBone * 0.55, mix(cMint, accent, 0.4), clamp(bg2 * 2.0, 0.0, 1.0)) * smoothstep(0.0, 0.6, br) * 0.2 * behind * uRayLight;
    }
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
      vec3 edgeC = mix(cMint, cEmber, uWarm);
      vec3 ink = mix(cBone * (0.6 + 0.5 * b), edgeC, mint);
      col += ink * g * (0.75 + 0.5 * b + mint * 0.6) * (1.0 - behind);
    } else {
      float wb = clamp(water, 0.0, 1.0);
      float wi = floor(wb * ${SETS.water.length}.0);
      if (wi >= 1.0) {
        float g = glyph(${OFF.water.toFixed(1)} + min(wi, ${SETS.water.length - 1}.0), local);
        vec3 ink = mix(mix(cTeal * 2.2, cAqua * 0.55, 0.6), cBone * 0.85, smoothstep(0.45, 1.0, wb));
        col += ink * g * (0.3 + 0.6 * wb) * mix(1.0, calm, 0.7);
      }
      if (snow > 0.0) col += mix(cBone, accent, 0.35) * glyph(${OFF.water.toFixed(1)} + 1.0, local) * snow * (0.5 + 1.2 * lamp) * calm;
      // the lantern: water near the cursor lights up in drifting specks
      if (lamp > 0.03 && pm < 0.02) {
        float sp = noise(cell * 0.35 + vec2(uTime * 0.6, -uTime * 0.4));
        float l = lamp * smoothstep(0.35, 0.85, sp);
        if (l > 0.06) col += mix(accent * 0.45, accent, l) * glyph(${OFF.water.toFixed(1)} + clamp(floor(l * 8.0) + 1.0, 1.0, 7.0), local) * (0.35 + 0.9 * l) * (0.35 + 0.65 * calm);
      }
      vec4 fsh = texelFetch(uFish, ivec2(cell), 0);
      float fk = floor(fsh.b * 255.0 + 0.5);
      vec3 fc = fk > 250.0 ? cAqua : fk > 225.0 ? cMint : fk > 205.0 ? mix(cCoral, cGold, 0.35) : fk > 185.0 ? cGold : fk > 165.0 ? mix(cViolet, cBone, 0.3) : cBone;
      if (fsh.b > 0.5) col += mix(fc * 0.45, fc, fsh.r) * glyph(floor(fsh.g * 255.0 + 0.5), local) * (0.7 + 1.1 * fsh.r) * calm;
      else if (pm > 0.02) col += pCol * glyph(pIdx, local) * (0.7 + 1.0 * pm);
      else if (sc > 0.02) col += sCol * glyph(sIdx, local) * (0.4 + 0.8 * sc) * calm;
    }
    col += mix(cMint, cEmber, uWarm) * glow * 0.32 * uRayLight;

    // ---- gentle swells keep rolling in while we're near the surface ----
    if (uSurface > 0.05 && uIntro < 0.0) {
      float u2 = cuv.x * 0.78 + (1.0 - cuv.y) * 0.22 + 0.03 * sin(cuv.y * 8.0 + uTime * 0.7);
      float c2 = fract(uTime / 9.0) * 1.6 - 0.25;
      float sw = exp(-pow((u2 - c2) / 0.02, 2.0)) * smoothstep(0.3, 0.8, noise(cell * 0.3 + uTime));
      float trail = step(0.0, c2 - u2) * exp(-(c2 - u2) * 9.0) * step(0.62, noise(cell * vec2(0.25, 0.4) - vec2(uTime * 0.8, 0.0)));
      float g2 = max(sw, trail * 0.5) * uSurface * calm;
      if (g2 > 0.05) col += mix(cAqua * 0.6, cBone, g2) * glyph(${OFF.water.toFixed(1)} + clamp(floor(g2 * 8.0) + 2.0, 2.0, 8.0), local) * (0.3 + 0.6 * g2);
    }

    // ---- the opening wave: surf made of characters rolls across, then washes back ----
    if (uIntro >= 0.0 && uIntro < 3.9) {
      float it = uIntro;
      float u = cuv.x * 0.78 + (1.0 - cuv.y) * 0.22 + 0.035 * sin(cuv.y * 9.0 + it * 3.0) + 0.02 * noise(cell * 0.15);
      float c = -0.12 + 1.45 * (1.0 - pow(1.0 - clamp(it / 2.1, 0.0, 1.0), 1.3));   // the breaking front
      float back = -0.25 + 1.6 * smoothstep(1.7, 3.6, it);                         // foam washing back off
      float dist = c - u;
      float inside = step(0.0, dist) * smoothstep(back - 0.04, back + 0.04, u);
      float n2 = noise(cell * vec2(0.22, 0.35) + vec2(it * 3.5, -it));
      float foam = inside * (0.4 + 0.6 * exp(-dist * 3.0)) * smoothstep(0.3, 0.7, n2 + 0.3 * exp(-dist * 6.0));
      float crest = (exp(-pow((u - c) / 0.022, 2.0)) + 0.6 * exp(-pow((u - c + 0.05) / 0.012, 2.0))) * step(it, 2.3);
      float spray = step(0.0, u - c) * exp(-(u - c) * 26.0) * step(0.82, hash(cell + floor(it * 14.0))) * step(it, 2.3);
      float lip = smoothstep(back + 0.06, back, u) * smoothstep(back - 0.05, back, u) * step(1.7, it);   // the line of foam left behind
      float w = max(max(foam, crest), max(spray, lip * 0.8));
      w *= 1.0 - smoothstep(3.2, 3.9, it);
      float trough = step(0.0, u - c) * exp(-(u - c) * 14.0) * step(it, 2.3);
      col *= 1.0 - 0.45 * trough;
      col = mix(col, depthBg(0.0) * 1.6 + cAqua * 0.06, inside * (0.25 + 0.4 * exp(-dist * 5.0)) * (1.0 - smoothstep(3.2, 3.9, it)));
      if (w > 0.04) {
        float wi = clamp(floor(w * ${SETS.water.length}.0), 1.0, ${SETS.water.length - 1}.0);
        col += mix(cAqua * 0.7, cBone, smoothstep(0.45, 1.0, w)) * glyph(${OFF.water.toFixed(1)} + wi, local) * (0.45 + 0.95 * w);
      }
    }
    col += cEmber * warmLight * 0.10;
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

  constructor(canvas, { keepout = () => [], reduced = false, intro = false } = {}) {
    this.canvas = canvas;
    this.introAt = intro && !reduced ? 0 : -1;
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
      cAbyss: { value: v3(COLORS.abyss) }, cTeal: { value: v3(COLORS.teal) }, cBone: { value: v3(COLORS.bone) }, cMint: { value: v3(COLORS.mint) }, cEmber: { value: v3(COLORS.ember) },
      uZone: { value: new THREE.Vector4() }, uFloor: { value: 0 }, uWarm: { value: 0 }, uScroll: { value: 0 },
      uSlot: { value: new THREE.Vector4() }, uSlotKind: { value: 0 }, uSlotP: { value: 0 }, uSlotA: { value: 0 },
      uCalm: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uCalmN: { value: 0 },
      uFish: { value: null }, uPtr: { value: new THREE.Vector3() }, uLamp: { value: new THREE.Vector3() }, uIntro: { value: -1 }, uStreamT: { value: 0 },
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
    this._fishResize(cols, rows);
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

  /** Scene state from the page (called on scroll). Rects are DOMRects in CSS px. */
  setScene({ zones = [0, 0, 0, 0], floor = 0, slot = null, calm = [], shape = null, spot = null } = {}) {
    this.shape = shape; this.spot = spot;
    const U = this.quadU, W = this.W, H = this.H;
    U.uZone.value.set(...zones);
    U.uFloor.value = floor;
    U.uScroll.value = scrollY / H;
    if (this._lastScroll !== undefined) this.scrollKick = Math.min(1, (this.scrollKick || 0) + Math.abs(scrollY - this._lastScroll) / H);
    this._lastScroll = scrollY;
    this.zones = zones; this.floor = floor;
    const toUv = (r, v) => v.set(r.left / W, 1 - r.bottom / H, r.right / W, 1 - r.top / H);
    if (slot) { toUv(slot.rect, U.uSlot.value); U.uSlotKind.value = slot.kind; U.uSlotP.value = slot.p; U.uSlotA.value = slot.a; }
    else U.uSlotA.value = 0;
    const list = calm.filter((r) => r.bottom > 0 && r.top < H).slice(0, 10);
    list.forEach((r, i) => toUv(r, U.uCalm.value[i]));
    U.uCalmN.value = list.length;
    if (this.reduced) this._render();
  }

  /** The ray brightens for a moment when a new section arrives. */
  pulse() { this._pulse = 1; }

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
    // size the ray once per screen size (not on quality changes or mid-scroll,
    // where the open water on screen can be tiny)
    const key = this.W + "x" + this.H;
    if (this._fitKey === key) return;
    this._fitKey = key;
    const f = this.freeRect ? this.freeRect() : { left: 0, right: this.W, top: 0, bottom: this.H };
    const fw = f.right - f.left, fh = f.bottom - f.top;
    // world units per pixel at the swim plane
    const a = this.screenToWorld(0, this.H / 2), b = this.screenToWorld(this.W, this.H / 2);
    const upp = (b.x - a.x) / this.W;
    // ray spans 2.6 units wide, ~1.15 deep (+ tail); fit it with room to move
    const span = Math.min(fw * 0.86, fh * 1.9, 560);
    this.baseScale = (span * upp) / 2.7 * 0.62;   // a smaller, nimbler ray
  }

  _bindInput() {
    let down = null;
    const isOpenWater = (el) => !el.closest("a, button, input, p, h1, h2, h3, li, nav, .bar, .proj__scene");
    addEventListener("pointerdown", (e) => {
      down = { x: e.clientX, y: e.clientY, t: performance.now(), el: e.target };
      // touch: a finger counts as "the pointer" for a few seconds (project scenes, fish)
      if (e.pointerType !== "mouse") this.touch = { x: e.clientX, y: e.clientY, at: performance.now() };
      this.bubble(e.clientX, e.clientY, 10);
    });
    addEventListener("pointerup", (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t;
      if (moved < 10 && dt < 350 && isOpenWater(down.el)) this.tap(e.clientX, e.clientY);
      down = null;
    });
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") {
        const q = this.pointer;
        this.pointer = { x: e.clientX, y: e.clientY, at: performance.now() };
        if (q && Math.hypot(e.clientX - q.x, e.clientY - q.y) > 3 && Math.random() < 0.3) this.bubble(e.clientX, e.clientY, 1);
      }
      else if (this.touch) this.touch = { x: e.clientX, y: e.clientY, at: performance.now() };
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
    this.time += dt; this._dt = dt;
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
    // the ray roams the whole screen. When there's a big stretch of open water
    // it keeps to it; otherwise it keeps roaming behind the words (dimmed
    // there by the glyph pass) instead of leaving, so it stays with you as you scroll.
    const span = (this.baseScale * 2.7) / ((this.screenToWorld(this.W, 0).x - this.screenToWorld(0, 0).x) / this.W);
    const bar = 64, up = span * 0.24, down = span * 0.66;
    // it swims behind the words too (soft and out of focus there), so it uses the whole screen
    const free = { left: 0, top: bar, right: this.W, bottom: this.H };
    // when the fish are making a shape, the ray keeps to the other side of the screen
    let cx = (free.left + free.right) / 2, cy = (free.top + free.bottom) / 2;
    const shaping = this.shape && this.spot;
    if (shaping) cx = this.spot.x < this.W / 2 ? this.W * 0.72 : this.W * 0.28;
    const rx = shaping ? this.W * 0.1 : Math.max(0, (free.right - free.left) / 2 - span * 0.45), ry = Math.max(0, (free.bottom - free.top) / 2 - span * 0.42);
    // a slow figure 8 across the water, so it moves in every direction
    let sx = cx + Math.sin(t * 0.17) * rx, sy = cy + Math.sin(t * 0.34) * ry * 0.85;
    let goal = this.screenToWorld(sx, sy);

    // drift toward a tap, or follow the cursor on desktop
    let pull = 0;
    if (this.attract && t < this.attract.until) { goal.x = this.attract.x; goal.z = this.attract.z; pull = 1; }
    else if (this.pointer) {
      // follow the cursor (behind text too)
      const pw = this.screenToWorld(this.pointer.x, this.pointer.y);
      goal.x = pw.x; goal.z = pw.z; pull = 0.5;
    }
    // keep the goal on screen (and in the open water when there is room)
    const gs = this.worldToScreen(goal);
    const mx = Math.min(span * 0.5, (free.right - free.left) / 2);
    gs.x = Math.max(free.left + mx, Math.min(free.right - mx, gs.x));
    gs.y = free.bottom - free.top > up + down ? Math.max(free.top + up, Math.min(free.bottom - down, gs.y)) : (free.top + free.bottom) / 2 - (down - up) / 2;
    this.parked = false;
    goal = this.screenToWorld(gs.x, gs.y);
    if (!this._placed) { this.pos.set(goal.x, this.pos.y, goal.z); this._placed = true; }

    // steer: a gentle seek with a cruising speed; mantas glide, so it's slow
    const to = goal.clone().sub(this.pos); to.y = 0;
    const dist = to.length();
    // speeds in screen terms, so a smaller ray still keeps up with the cursor
    const ww = this.screenToWorld(this.W, this.H / 2).x - this.screenToWorld(0, this.H / 2).x;
    const roamV = (0.07 + 0.05 * (this.scrollKick || 0)) * ww;
    const cruise = pull ? 0.8 * ww : roamV;
    const k = pull ? 3.6 : 1.3;
    const desired = to.normalize().multiplyScalar(Math.min(cruise, Math.max(0, dist - (pull ? 0.02 * ww : 0)) * (pull ? 2.6 : 1.6)));
    this.vel.x = damp(this.vel.x, desired.x, k, dt);
    this.vel.z = damp(this.vel.z, desired.z, k, dt);
    this.pos.addScaledVector(this.vel, dt);
    this.rig.position.copy(this.pos);

    // heading: mostly nose-up (we look down on it swimming forward while the water
    // slides past), easing a little into sideways drift. Turns fully toward a tap.
    const sp = Math.hypot(this.vel.x, this.vel.z);
    // the body turns along its path in any direction; when it's nearly still it keeps its heading
    let want = this.heading;
    const w = THREE.MathUtils.smoothstep(sp / Math.max(1e-3, roamV), 0.15, 0.7);
    if (w > 0) {
      const to = Math.atan2(this.vel.x, this.vel.z) - this.heading;
      want = this.heading + Math.atan2(Math.sin(to), Math.cos(to)) * w;
    }
    let diff = want - this.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const turn = THREE.MathUtils.clamp(diff * Math.min(1, dt * 3.2), -4.0 * dt, 4.0 * dt);
    this.heading += turn;
    const rate = dt > 1e-4 ? -turn / dt : 0;
    this.bank = damp(this.bank, THREE.MathUtils.clamp(rate * 0.22, -0.45, 0.45), 2.2, dt);
    this.rig.rotation.y = this.heading;
    this.bankG.rotation.z = this.bank;
    this.bankG.rotation.x = Math.sin(t * 0.4) * 0.04;
    const s = this.baseScale * (1 + d * 0.18);
    this.ray.scale.setScalar(s);

    // wingbeats: a few slow strokes, then a long glide; faster when it has somewhere to be
    this.scrollKick = Math.max(0, (this.scrollKick || 0) - dt * 0.8);
    const effort = Math.max(THREE.MathUtils.clamp(sp / (0.6 * this.baseScale), 0, 1), this.scrollKick || 0);
    const cycle = (Math.sin(t * 0.35) + 1) / 2;                 // 0 glide .. 1 stroke
    const flap = 0.05 + 0.16 * Math.max(cycle * cycle, effort * 0.8);
    this.rayU.uFlap.value = damp(this.rayU.uFlap.value, flap, 1.5, dt);
    this.rayU.uGlide.value = 1;
  }

  // ---------------- glowing fish ----------------
  // Small schools of character fish (><> and <><), simulated on the CPU in
  // character cells and written into a tiny image the glyph pass reads.
  _fishResize(cols, rows) {
    const old = this.fishGrid;
    this.fishGrid = { cols, rows };
    if (!this.fishCanvas) {
      this.fishCanvas = document.createElement("canvas");
      this.fishCtx = this.fishCanvas.getContext("2d", { willReadFrequently: false });
    }
    this.fishCanvas.width = cols; this.fishCanvas.height = rows;
    this.fishImg = this.fishCtx.createImageData(cols, rows);
    if (this.fishTex) this.fishTex.dispose();
    this.fishTex = new THREE.CanvasTexture(this.fishCanvas);
    this.fishTex.minFilter = this.fishTex.magFilter = THREE.NearestFilter;
    this.fishTex.generateMipmaps = false; this.fishTex.flipY = false;
    this.quadU.uFish.value = this.fishTex;
    // (re)seed the schools when the grid changes size a lot
    if (!this.fish || !old || Math.abs(old.cols - cols) > 8) { this._fishSeed(cols, rows); this._critSeed(cols, rows); }
  }

  _fishSeed(cols, rows) {
    const phone = cols < 90;
    // one main school that wanders on screen (like round 2), plus a smaller one
    const sizes = phone ? [20, 6] : [26, 9];
    this.fish = []; this.schools = []; this.bubbles = this.bubbles || [];
    sizes.forEach((n, k) => {
      const sc = { x: cols * (0.3 + 0.4 * Math.random()), y: rows * (0.3 + 0.4 * Math.random()), t: Math.random() * 10, k };
      this.schools.push(sc);
      for (let i = 0; i < n; i++) {
        this.fish.push({ s: k, o: i * 0.7, x: sc.x + (Math.random() - 0.5) * 12, y: sc.y + (Math.random() - 0.5) * 6, vx: (Math.random() - 0.5) * 6, vy: 0, fright: 0 });
      }
    });
  }

  // ---------------- other sea creatures ----------------
  // jellyfish in the upper water, an eel in the middle, an anglerfish's lure in
  // the deep. Same character style, drawn into the fish image.
  _critSeed(cols, rows) {
    const r = Math.random;
    this.crits = [
      { k: "jelly", x: cols * 0.82, y: rows * 0.35, ph: r() * 6, from: 0.02, to: 0.36 },
      { k: "jelly", x: cols * 0.18, y: rows * 0.65, ph: r() * 6, from: 0.05, to: 0.3, small: true },
      { k: "jelly", x: cols * 0.6, y: rows * 0.15, ph: r() * 6, from: 0.1, to: 0.4, small: true },
      { k: "eel", x: -20, y: rows * 0.7, ph: r() * 6, from: 0.1, to: 0.6, dir: 1 },
      { k: "angler", x: cols * 0.3, y: rows * 0.3, ph: r() * 6, from: 0.45, to: 1.01 },
      { k: "crab", x: cols * 0.55, y: 0, ph: r() * 6, from: 0.93, to: 1.01, dir: 1 },
    ];
  }

  _critStep(dt) {
    const { cols, rows } = this.fishGrid, t = this.time, d = this.depth;
    const cw = this.W / cols, ch = this.H / rows;
    const p = this.touch && performance.now() - this.touch.at < 2500 ? this.touch : this.pointer;
    for (const c of this.crits) {
      const vis = Math.min(1, Math.max(0, Math.min((d - c.from) / 0.03, (c.to - d) / 0.03)));
      c.a = damp(c.a || 0, vis, 2, dt);
      if (c.k === "jelly") {
        // pulse up, sink a little, drift with the water
        const pulse = Math.max(0, Math.sin(t * 1.4 + c.ph));
        c.y += (pulse * 2.2 - 0.5) * dt; c.x += Math.sin(t * 0.2 + c.ph) * 0.6 * dt;
        if (p) { const dx = c.x - p.x / cw, dy = c.y - (rows - p.y / ch); const dd = Math.hypot(dx, dy * 1.6); if (dd < 12) { c.x += (dx / dd) * 6 * dt; c.y += (dy / dd) * 6 * dt; } }
        if (c.y > rows + 4) c.y = -4; if (c.y < -6) c.y = rows + 3;
        c.pulse = pulse;
      } else if (c.k === "eel") {
        c.x += c.dir * 5 * dt;
        if (c.x > cols + 30) { c.dir = -1; c.y = rows * (0.25 + 0.5 * Math.random()); }
        if (c.x < -30) { c.dir = 1; c.y = rows * (0.25 + 0.5 * Math.random()); }
      } else if (c.k === "crab") {
        // scuttles along the floor, and hurries off if you get close
        let v = c.dir * 2.2;
        if (p) { const dx = c.x - p.x / cw, dy = c.y - (rows - p.y / ch); if (Math.hypot(dx, dy * 1.6) < 14) v = Math.sign(dx || 1) * 14; }
        if (c.x > cols - 10) c.dir = -1; if (c.x < 10) c.dir = 1;
        if (Math.random() < dt * 0.15) c.dir *= -1;
        c.x = Math.max(8, Math.min(cols - 8, c.x + v * dt));
        const P = (c.x / cols) * (this.W / this.H), fl = this.floor || 0;
        c.y = rows * (0.04 + fl * 0.24 + 0.03 * Math.sin(P * 2.6) + 0.015 * Math.sin(P * 8 + 1)) + 0.5;
        c.step = (c.step || 0) + Math.abs(v) * dt;
      } else {
        c.x += Math.sin(t * 0.1 + c.ph) * 1.2 * dt; c.y += Math.cos(t * 0.13 + c.ph) * 0.6 * dt;
        c.x = Math.max(6, Math.min(cols - 6, c.x)); c.y = Math.max(4, Math.min(rows - 4, c.y));
      }
    }
  }

  _critDraw(put) {
    const t = this.time, F = OFF.fish;
    const G = { "(": F + 5, ")": F + 6, "_": F + 7, "'": F + 8, "^": F + 9, ".": OFF.water + 1, "-": OFF.fill + 5, "~": OFF.water + 5, ":": OFF.fill + 3, ";": OFF.fill + 4, "|": OFF.line + 2, "\\": OFF.line + 1, "/": OFF.line + 3, ",": OFF.fill + 2, "o": F + 2, "°": F + 3, "<": F, ">": F + 1 };
    const sprite = (rows, x0, y0, b, kind) => rows.forEach((row, j) => [...row].forEach((chr, i) => { if (chr !== " " && G[chr] !== undefined) put(x0 + i - row.length / 2, y0 - j, G[chr], b, kind); }));
    for (const c of this.crits || []) {
      if (!c.a || c.a < 0.02) continue;
      const b = Math.round(255 * c.a);
      if (c.k === "jelly") {
        const sway = (j) => (Math.sin(t * 2 + j * 0.9 + c.ph) > 0 ? ";" : ":");
        const open = c.pulse > 0.5;
        const bell = c.small ? (open ? ["(^)"] : [".^."]) : (open ? [" .-^-. ", "(     )", " '-.-' "] : ["  .^.  ", " (   ) ", "  '-'  "]);
        sprite(bell, c.x, c.y, b, 170);
        const tl = c.small ? 2 : 4, tx = c.small ? [0] : [-2, 0, 2];
        for (const ox of tx) for (let j = 0; j < tl; j++) put(c.x + ox + Math.round(Math.sin(t * 1.6 + j * 0.8 + ox) * 0.6), c.y - bell.length - j, G[sway(j + ox)], Math.round(b * (0.8 - j * 0.12)), 170);
      } else if (c.k === "eel") {
        const n = 16;
        for (let i = 0; i < n; i++) {
          const x = c.x - c.dir * i * 1.0, y = c.y + Math.sin(t * 2.5 - i * 0.55) * 1.4;
          put(x, y, i === 0 ? G[c.dir > 0 ? ">" : "<"] : G[i % 3 === 0 ? "~" : "-"], Math.round(b * (1 - i / (n + 4))), 230);
        }
      } else if (c.k === "crab") {
        const legs = Math.floor(c.step || 0) % 2 ? ["(\\/)", "(\\/)"] : ["(\\/)", "(\\/)"];
        const claw = Math.sin(t * 3 + c.ph) > 0.6;
        sprite([(claw ? " \\/ " : "(\\/)") + "(°,,°)" + (claw ? " \\/ " : "(\\/)")], c.x, c.y, b, 210);
        void legs;
      } else {
        // only the lure glows; the body is a faint outline behind it
        const lx = c.x + 3, ly = c.y + 3 + Math.sin(t * 1.2 + c.ph) * 0.4;
        put(lx, ly, G["o"], Math.round(255 * c.a), 190);
        for (const [ox, oy] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) put(lx + ox, ly + oy, G["."], Math.round(150 * c.a), 190);
        put(c.x + 2, c.y + 2, G["'"], Math.round(b * 0.5), 190);
        sprite(["   .---.   ", " (       > ", "   '---'   "], c.x, c.y, Math.round(b * 0.6), 150);
      }
    }
  }

  /** a burst or trail of character bubbles (screen px) */
  bubble(x, y, n = 1) {
    if (!this.fishGrid || this.reduced) return;
    const { cols, rows } = this.fishGrid, cw = this.W / cols, ch = this.H / rows;
    for (let i = 0; i < n; i++) {
      this.bubbles.push({ x: x / cw + (Math.random() - 0.5) * (n > 1 ? 4 : 0.6), y: rows - y / ch + (Math.random() - 0.5) * (n > 1 ? 2 : 0.4), vy: 4 + Math.random() * 6, w: Math.random() * 6, life: 1, big: Math.random() < 0.4 });
    }
    if (this.bubbles.length > 160) this.bubbles.splice(0, this.bubbles.length - 160);
  }

  _fishStep(dt) {
    const { cols, rows } = this.fishGrid, t = this.time;
    const cw = this.W / cols, ch = this.H / rows;
    const now = performance.now();
    const threats = [];
    const p = this.touch && now - this.touch.at < 2500 ? this.touch : this.pointer;
    // scatter radius about 150 px, like round 2
    if (p) threats.push({ x: p.x / cw, y: rows - p.y / ch, r: 150 / cw });
    const rs = this.worldToScreen(this.pos);
    threats.push({ x: rs.x / cw, y: rows - rs.y / ch, r: 70 / cw, ray: true });
    for (const sc of this.schools) {
      sc.t += dt * (0.22 + 0.08 * sc.k);
      sc.x = cols * (0.5 + 0.34 * Math.sin(sc.t * 1.3 + sc.k * 2.0));
      sc.y = rows * (0.5 + 0.3 * Math.sin(sc.t * 2.1 + 1 + sc.k));
    }
    // the main school swims into a shape that fits the section on screen
    const phone = cols < 90;
    const cart = this.shape === "cart" ? CARTS[phone ? "small" : "big"] : null;
    const pts = cart ? cart.pts : SHAPES[this.shape] || null;
    const cx = this.spot ? this.spot.x / cw : cols * (phone ? 0.5 : 0.74), cy = this.spot ? rows - this.spot.y / ch : rows * (phone ? 0.42 : 0.52);
    const sx = cart ? 1 : phone ? 2.7 : 3.6, sy = cart ? 1 : phone ? 2.1 : 2.7;
    this.cartA = damp(this.cartA || 0, cart ? 1 : 0, cart ? 1.6 : 3, dt);
    if (cart) this.cart = { c: cart, x: cx, y: cy };
    let k0 = 0;
    for (const f of this.fish) {
      const sc = this.schools[f.s];
      let ax, ay;
      if (pts && f.s === 0) {
        // spread the school over the shape's points; extra fish double up
        const n = this.fish.filter((g) => g.s === 0).length;
        const pi = Math.floor((k0++ * pts.length) / n) % pts.length;
        const tx = cx + pts[pi][0] * sx, ty = cy + pts[pi][1] * sy;
        ax = (tx - f.x) * 7 - f.vx * 3.2; ay = (ty - f.y) * 7 - f.vy * 3.2;
        f.shaped = true;
      } else {
        ax = (sc.x + Math.sin(f.o * 3) * 7 - f.x) * 0.9; ay = (sc.y + Math.cos(f.o * 2) * 3.5 - f.y) * 1.2;
        f.shaped = false;
      }
      for (const th of threats) {
        if (f.shaped && th.ray) continue;
        const dx = f.x - th.x, dy = (f.y - th.y) * (ch / cw), d = Math.hypot(dx, dy);
        if (d < th.r) { const k = (1 - d / th.r) * 160; ax += (dx / (d + 0.01)) * k; ay += (dy / (d + 0.01)) * k * (cw / ch); f.fright = 1; }
      }
      f.vx += ax * dt; f.vy += ay * dt;
      const sp = Math.hypot(f.vx, f.vy), max = (f.shaped ? 14 : 9) + 30 * f.fright;
      if (sp > max) { f.vx *= max / sp; f.vy *= max / sp; }
      f.vx *= 1 - 0.9 * dt; f.vy *= 1 - 1.4 * dt;
      f.x += f.vx * dt; f.y += f.vy * dt;
      if (Math.abs(f.vx) > 1.2) f.dir = f.vx > 0 ? 1 : -1;
      f.fright = Math.max(0, f.fright - dt * 0.6);
    }
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.y += b.vy * dt; b.w += dt * 3; b.x += Math.sin(b.w) * dt * 1.5; b.life -= dt * 0.45;
      if (b.life <= 0 || b.y > rows + 2) this.bubbles.splice(i, 1);
    }
  }

  _fishDraw() {
    const { cols, rows } = this.fishGrid, img = this.fishImg, a = img.data;
    a.fill(0);
    const put = (x, y, glyph, b, kind = 255) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= cols || y >= rows) return;
      const i = (y * cols + x) * 4;
      if (a[i + 2] && a[i] >= b) return;
      a[i] = b; a[i + 1] = glyph; a[i + 2] = kind; a[i + 3] = 255;
    };
    if (this.cart && this.cartA > 0.02) {
      const { c, x, y } = this.cart, F = OFF.fish;
      const G = { "_": F + 7, "\\": OFF.line + 1, "/": OFF.line + 3, "(": F + 5, ")": F + 6, "o": F + 2 };
      const b = Math.round(230 * this.cartA), w = c.art[0].length, h = c.art.length;
      c.art.forEach((row, j) => [...row].forEach((chr, i) => { if (G[chr] !== undefined) put(x + i - w / 2, y + h / 2 - j, G[chr], b, 190); }));
    }
    const L = OFF.fish, R = OFF.fish + 1;
    for (const f of this.fish) {
      const right = (f.dir || (f.vx >= 0 ? 1 : -1)) > 0, b = Math.round(255 * Math.min(1, (f.shaped ? 1.0 : 0.5) + 0.5 * f.fright));
      // ><> swimming right, <>< swimming left
      const s = right ? 1 : -1;
      const kind = f.s === 0 ? 255 : 210;
      put(f.x - 2 * s, f.y, right ? R : L, b * 0.6, kind);
      put(f.x - s, f.y, right ? L : R, b * 0.85, kind);
      put(f.x, f.y, right ? R : L, b, kind);
    }
    const O = OFF.fish + 2, DEG = OFF.fish + 3, DOT = OFF.fish + 4;
    this._critDraw(put);
    for (const b of this.bubbles || []) put(b.x, b.y, b.big ? O : b.life > 0.5 ? DEG : DOT, Math.round(255 * Math.min(1, b.life * 1.2)), 150);
    this.fishCtx.putImageData(img, 0, 0);
    this.fishTex.needsUpdate = true;
  }

  _render() {
    const d = this.depth;                      // 0..1 = 0..1000 m
    if (this.introAt >= 0) {
      const it = this.time - this.introAt;
      this.quadU.uIntro.value = it < 3.9 ? it : -1;
      if (it >= 3.9) this.introAt = -1;
    }
    if (this.fish) {
      if (!this.reduced) { this._fishStep(Math.min(0.05, this._dt || 0.016)); this._critStep(Math.min(0.05, this._dt || 0.016)); }
      this._fishDraw();
    }
    // pointer for the project scenes: the mouse while it's recent, or a finger for a few seconds
    {
      const now = performance.now();
      const tp = this.touch && now - this.touch.at < 2500 ? this.touch : null;
      const mp = this.pointer && now - this.pointer.at < 4000 ? this.pointer : null;
      const p = tp || mp;
      if (p) this.quadU.uPtr.value.set(p.x / this.W, 1 - p.y / this.H, 1);
      else this.quadU.uPtr.value.z = 0;
      const lp = tp || this.pointer;
      this._lamp = damp(this._lamp || 0, lp ? 1 : 0, 6, this._dt || 0.016);
      if (lp) this.quadU.uLamp.value.set(lp.x / this.W, 1 - lp.y / this.H, this._lamp);
      else this.quadU.uLamp.value.z = this._lamp;
      // the digit stream holds while you hold it
      const U = this.quadU, inSlot = p && U.uSlotA.value > 0.05 && U.uSlotKind.value === 3 &&
        U.uPtr.value.x > U.uSlot.value.x && U.uPtr.value.x < U.uSlot.value.z && U.uPtr.value.y > U.uSlot.value.y && U.uPtr.value.y < U.uSlot.value.w;
      this._streamT = (this._streamT || 0) + (inSlot ? 0 : (this._dt || 0.016));
      U.uStreamT.value = this._streamT;
    }
    const z = this.zones || [0, 0, 0, 0], fl = this.floor || 0;
    this._pulse = Math.max(0, (this._pulse || 0) - 0.012);
    this.rayU.uTime.value = this.time;
    // dim and calm at the surface, brighter as the water darkens, brightest at the projects
    const light = Math.min(1, d / 0.26);
    this.rayU.uGlow.value = 0.55 + 0.35 * light + 0.15 * z[2] + 0.25 * this._pulse;
    this.rayU.uDigits.value = z[2] > 0.5 ? 1 : 0;
    this.quadU.uTime.value = this.time;
    this.quadU.uDepth.value = d;
    this.quadU.uSurface.value = 1 - Math.min(1, d / 0.04);
    this.quadU.uRayLight.value = 0.62 + 0.38 * light + 0.18 * z[2] + 0.3 * this._pulse - 0.1 * fl;
    this.quadU.uWarm.value = fl * 0.85;
    const r = this.renderer;
    r.setRenderTarget(this.target);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(this.scene, this.cam);
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }
}
