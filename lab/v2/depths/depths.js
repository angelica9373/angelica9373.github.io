// ============================================================
// STYLE C — the descent. Start on a painted sea, then dive:
// the water darkens, light rays fade, bioluminescence takes
// over, and the glowing sprout lights the way down the gauge.
// ============================================================
import * as C from "../../shared/content.js";
import { Water } from "../../shared/water.js";
import { createBottle } from "../../shared/bottle.js";
import { CHAPTERS } from "../shared/chapters.js";
import { chapterHead, body } from "../shared/sections.js";
import { sproutSVG, whisper } from "../shared/mascot.js";
import { Journal } from "../shared/journal.js";
import { mountVignettes } from "../shared/vignettes.js";
import { mountGallery } from "../shared/gallery.js";

const ART = "../../shared/art/";
const $ = (s) => document.querySelector(s);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// chapter names for the deep
const TITLES = {
  about: "The Shallows", experience: "The Kelp Archive", projects: "The Sunken Gallery",
  tools: "The Reef", faq: "The Trench Oracle", contact: "The Seafloor",
};
const chapters = CHAPTERS.map((c) => ({ ...c, title: TITLES[c.id] }));

// ---------- surface ----------
$(".hero__kicker").textContent = C.hero.eyebrow;
$(".hero__name").innerHTML = `Angelica <em>Mora</em>`;
$(".hero__lede").textContent = C.hero.lede;
const surf = $("#surfaceWater"), surface = $(".surface");
const water = new Water(surf, { cell: 5, strength: 0.8 });
const sizeSurface = () => { water.resize(surface.clientWidth, surface.clientHeight); water.setWorld(surface.clientWidth, surface.clientHeight); };
sizeSurface();
water.setImage(ART + C.art.shore.file);
water.bindPointer(surface, (e) => { const r = surface.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; });
const sc = $("#surfaceCredit");
sc.href = C.art.shore.url;
sc.innerHTML = `<em>${C.art.shore.title}</em>, ${C.art.shore.artist}, ${C.art.shore.date} (${C.art.shore.museum})`;

// ---------- chapters ----------
const main = $("#chapters");
for (const ch of chapters) {
  const s = document.createElement("section");
  s.className = `chapter chapter--${ch.id}`;
  s.id = ch.id;
  s.innerHTML = `<article class="panel">${chapterHead(`${ch.num}<span class="ch-depth">${ch.depth} m</span>`, ch.kicker, ch.title)}${body[ch.id]()}</article>`;
  main.appendChild(s);
}
const sections = [...document.querySelectorAll(".chapter")];

const journal = new Journal("depths", chapters.map((c) => ({ id: c.id, title: c.title, sub: `${c.kicker} · ${c.depth} m` })), {
  onPick: (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }),
  onComplete: () => whisper(sprout, "We reached the bottom!", 4000),
});

mountVignettes($("[data-vignettes]"));
mountGallery($("[data-gallery]"));
const bottle = createBottle({ base: "../../shared/" });
$(".chapter--contact").appendChild(bottle.el);

// ---------- the deep (canvas) ----------
const cv = $("#deep"), g = cv.getContext("2d");
let W = 0, H = 0, dpr = 1;
function sizeDeep() {
  dpr = Math.min(devicePixelRatio || 1, 1.5);
  W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
}
sizeDeep();

const rand = (a, b) => a + Math.random() * (b - a);
const snow = Array.from({ length: 140 }, () => ({ x: rand(0, 1), y: rand(0, 1), z: rand(0.3, 1), r: rand(0.5, 1.8) }));
const motes = Array.from({ length: 36 }, () => ({ x: rand(0, 1), y: rand(0, 1), p: rand(0, 6.28), s: rand(0.5, 1.5) }));
const fish = Array.from({ length: 16 }, (_, i) => ({ x: rand(0.3, 0.9) * innerWidth, y: rand(0.3, 0.7) * innerHeight, vx: rand(-1, 1), vy: rand(-0.3, 0.3), s: rand(0.7, 1.2), o: i * 0.4 }));
const bubbles = [];
const mouse = { x: -999, y: -999 };
let school = { x: innerWidth * 0.6, y: innerHeight * 0.5, t: 0 };

addEventListener("pointermove", (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (!reduced && Math.random() < 0.35 && scrollY > innerHeight * 0.6) bubbles.push(bubble(e.clientX, e.clientY, rand(1.5, 4)));
});
addEventListener("pointerdown", (e) => {
  for (let i = 0; i < 12; i++) bubbles.push(bubble(e.clientX + rand(-8, 8), e.clientY + rand(-8, 8), rand(2, 7)));
});
const bubble = (x, y, r) => ({ x, y, r, vy: -rand(0.6, 1.6) * (1 + r / 6), w: rand(0, 6.28), life: 1 });

const STOPS = [[0, [10, 74, 94]], [0.18, [6, 52, 70]], [0.45, [4, 28, 44]], [0.8, [2, 12, 22]], [1, [14, 12, 9]]];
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

let depthFrac = 0;
function draw(t) {
  requestAnimationFrame(draw);
  const time = t / 1000;
  const top = depthColor(Math.max(0, depthFrac - 0.05)), bot = depthColor(Math.min(1, depthFrac + 0.12));
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, rgb(top)); bg.addColorStop(1, rgb(bot));
  g.fillStyle = bg; g.fillRect(0, 0, W, H);

  // light rays from the surface, fading with depth
  const rayA = Math.max(0, 0.16 * (1 - depthFrac * 2.2));
  if (rayA > 0.005) {
    g.save(); g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 7; i++) {
      const x = W * (0.1 + i * 0.14) + Math.sin(time * 0.3 + i) * 40;
      const w = 40 + (i % 3) * 30;
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, `rgba(190,245,235,${rayA})`); gr.addColorStop(1, "rgba(190,245,235,0)");
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w * 2.4 - 160, H); g.lineTo(x - 160, H); g.closePath(); g.fill();
    }
    g.restore();
  }

  // marine snow, drifting with parallax
  g.fillStyle = `rgba(220,240,235,${0.25 + depthFrac * 0.2})`;
  for (const p of snow) {
    const y = ((p.y + time * 0.006 * p.z - scrollY * 0.00025 * p.z) % 1 + 1) % 1;
    g.globalAlpha = 0.3 + p.z * 0.5;
    g.beginPath(); g.arc(p.x * W + Math.sin(time * 0.4 + p.y * 9) * 6, y * H, p.r * p.z, 0, 6.28); g.fill();
  }
  g.globalAlpha = 1;

  // bioluminescent motes, stronger as it gets darker
  const glowA = Math.min(1, Math.max(0, (depthFrac - 0.2) * 1.6));
  if (glowA > 0) {
    g.save(); g.globalCompositeOperation = "lighter";
    for (const m of motes) {
      const a = glowA * (0.4 + 0.6 * Math.max(0, Math.sin(time * m.s + m.p)));
      const x = m.x * W + Math.sin(time * 0.2 + m.p) * 20, y = ((m.y - scrollY * 0.0002) % 1 + 1) % 1 * H;
      const gr = g.createRadialGradient(x, y, 0, x, y, 14);
      gr.addColorStop(0, `rgba(170,255,190,${a})`); gr.addColorStop(1, "rgba(170,255,190,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, 14, 0, 6.28); g.fill();
    }
    g.restore();
  }

  // a small school of fish that wanders and scatters from the cursor
  school.t += 0.004;
  school.x = W * (0.55 + 0.3 * Math.sin(school.t * 1.3));
  school.y = H * (0.45 + 0.25 * Math.sin(school.t * 2.1 + 1));
  const deepish = depthFrac > 0.35;
  for (const f of fish) {
    let ax = (school.x + Math.sin(f.o * 3) * 60 - f.x) * 0.0008, ay = (school.y + Math.cos(f.o * 2) * 40 - f.y) * 0.0008;
    const dx = f.x - mouse.x, dy = f.y - mouse.y, d = Math.hypot(dx, dy);
    if (d < 150) { ax += (dx / d) * 0.25; ay += (dy / d) * 0.25; }
    f.vx = (f.vx + ax) * 0.97; f.vy = (f.vy + ay) * 0.97;
    const sp = Math.hypot(f.vx, f.vy);
    if (sp > 3.2) { f.vx *= 3.2 / sp; f.vy *= 3.2 / sp; }
    if (sp < 0.6) { f.vx += Math.cos(f.o) * 0.05; }
    f.x += f.vx; f.y += f.vy;
    const ang = Math.atan2(f.vy, f.vx), wag = Math.sin(time * 10 + f.o) * 0.35;
    g.save(); g.translate(f.x, f.y); g.rotate(ang); g.scale(f.s, f.s);
    g.fillStyle = deepish ? "rgba(150,255,175,.18)" : "rgba(2,18,26,.55)";
    g.strokeStyle = deepish ? "rgba(170,255,190,.7)" : "transparent";
    g.lineWidth = 1;
    g.beginPath(); g.ellipse(0, 0, 11, 4.2, 0, 0, 6.28); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-9, 0); g.lineTo(-17, -5 + wag * 6); g.lineTo(-17, 5 + wag * 6); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }

  // bubbles
  g.strokeStyle = "rgba(220,255,245,.7)"; g.lineWidth = 1;
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    b.y += b.vy; b.w += 0.12; b.life -= 0.006;
    const x = b.x + Math.sin(b.w) * 3;
    g.globalAlpha = Math.max(0, b.life);
    g.beginPath(); g.arc(x, b.y, b.r, 0, 6.28); g.stroke();
    g.beginPath(); g.arc(x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.25, 0, 6.28); g.fillStyle = "rgba(255,255,255,.8)"; g.fill();
    if (b.life <= 0 || b.y < -10) bubbles.splice(i, 1);
  }
  g.globalAlpha = 1;

  // cursor lantern (the sprout's light follows your hand)
  if (mouse.x > -100 && depthFrac > 0.08) {
    const r = 220;
    const gr = g.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, r);
    gr.addColorStop(0, `rgba(150,255,175,${0.05 + depthFrac * 0.12})`); gr.addColorStop(1, "rgba(150,255,175,0)");
    g.fillStyle = gr; g.fillRect(mouse.x - r, mouse.y - r, r * 2, r * 2);
  }
}
requestAnimationFrame(draw);

// reef: instruments release bubbles
document.querySelectorAll(".instruments button").forEach((b) => {
  b.addEventListener("click", () => {
    const r = b.getBoundingClientRect();
    for (let i = 0; i < 16; i++) bubbles.push(bubble(r.left + rand(0, r.width), r.top + rand(0, r.height), rand(2, 6)));
    b.classList.add("is-touched");
  });
});

// ---------- gauge + sprout ----------
const sprout = $("#sprout");
sprout.innerHTML = sproutSVG();
const gauge = $(".gauge"), stops = $("#stops"), depthNow = $("#depthNow");
stops.innerHTML = chapters.map((c) => `<li data-id="${c.id}"><a href="#${c.id}" aria-label="${c.title}">${c.num}</a><span class="tip">${c.title} · ${c.depth} m</span></li>`).join("");
const stopEls = [...stops.children];

function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  const prog = max > 0 ? Math.min(1, scrollY / max) : 0;
  depthFrac = prog;
  const h = gauge.clientHeight;
  stopEls.forEach((li) => {
    const sec = document.getElementById(li.dataset.id);
    li.style.top = Math.min(1, sec.offsetTop / max) * h + "px";
    li.classList.toggle("is-found", journal.has(li.dataset.id));
  });
  sprout.style.transform = `translateY(${Math.max(-10, prog * h - sprout.offsetHeight / 2)}px)`;

  // metres: interpolate between chapter depths at their scroll positions
  const pts = [[0, 0], ...chapters.map((c) => [Math.min(1, document.getElementById(c.id).offsetTop / max), c.depth])];
  let m = pts[pts.length - 1][1];
  for (let i = 1; i < pts.length; i++) {
    if (prog <= pts[i][0]) { const [a, da] = pts[i - 1], [b, db] = pts[i]; m = da + (db - da) * ((prog - a) / Math.max(1e-6, b - a)); break; }
  }
  depthNow.textContent = Math.round(m);
}
addEventListener("scroll", onScroll, { passive: true });
addEventListener("resize", () => { sizeDeep(); sizeSurface(); onScroll(); });
onScroll();

const io = new IntersectionObserver((entries) => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    en.target.classList.add("is-in");
    if (journal.discover(en.target.id)) {
      sprout.classList.add("is-happy");
      setTimeout(() => sprout.classList.remove("is-happy"), 1200);
      onScroll();
    }
  }
}, { threshold: 0.3 });
sections.forEach((s) => io.observe(s));

// the surface keeps rippling gently
setInterval(() => {
  if (reduced || document.hidden || scrollY > innerHeight) return;
  water.drop(Math.random() * surface.clientWidth, surface.clientHeight * (0.55 + Math.random() * 0.4), 9, 0.4);
}, 900);
