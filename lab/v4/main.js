// ============================================================
// v4 page logic: the readable layer (HTML) and the scene glue.
// The name and Resume button are plain HTML, so they appear
// before the 3D scene loads, and the page works without it.
// ============================================================
const $ = (s) => document.querySelector(s);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Skip to menu ----------
const skipBtn = $(".skip__btn"), skipMenu = $("#skipMenu");
skipBtn.addEventListener("click", () => {
  const open = skipMenu.hidden;
  skipMenu.hidden = !open;
  skipBtn.setAttribute("aria-expanded", String(open));
});
skipMenu.addEventListener("click", (e) => { if (e.target.closest("a")) { skipMenu.hidden = true; skipBtn.setAttribute("aria-expanded", "false"); } });
addEventListener("keydown", (e) => { if (e.key === "Escape" && !skipMenu.hidden) { skipMenu.hidden = true; skipBtn.setAttribute("aria-expanded", "false"); skipBtn.focus(); } });

// ---------- the name resolves from characters, once ----------
const POOL = "-\\|/.:;=+*0123456789";
function resolve(el, delay = 0) {
  const final = el.textContent;
  if (reduced) return;
  const start = performance.now() + delay, dur = 900;
  const step = (now) => {
    const k = Math.max(0, (now - start) / dur);
    let out = "";
    for (let i = 0; i < final.length; i++) {
      const lock = (i + 1) / final.length <= k;
      out += lock ? final[i] : POOL[(Math.random() * POOL.length) | 0];
    }
    el.textContent = out;
    if (k < 1) requestAnimationFrame(step); else el.textContent = final;
  };
  requestAnimationFrame(step);
}
document.querySelectorAll(".hero [data-resolve]").forEach((el, i) => resolve(el, 150 + i * 180));

// section headings resolve once, when they first come into view; body text fades in
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    seen.unobserve(e.target);
    if (e.target.matches("[data-resolve]")) resolve(e.target);
    else e.target.classList.add("is-in");
  }
}, { rootMargin: "0px 0px -15% 0px" });
document.querySelectorAll(".sec [data-resolve]").forEach((el) => seen.observe(el));
if (!reduced) document.querySelectorAll(".sec p, .sec ul, .sec ol, .sec dl, .lights, .proj__scene").forEach((el) => { el.classList.add("fade"); seen.observe(el); });

// ---------- depth: page scroll is the only thing that moves the dive ----------
// Each section has a real depth (data-depth). Between two sections the depth
// is interpolated, so the marker reads 0 -> 40 -> 120 -> 260 -> 480 -> 1000 m.
const depthNow = $("#depthNow");
const MAX_M = 1000;
const stops = [...document.querySelectorAll("[data-depth]")];
const projects = [...document.querySelectorAll(".proj")];
const calmEls = [...document.querySelectorAll(".bar, .hero__text, .sec__text, .lights, .proj__text, .proj__scene")];
let deep = null, lastSec = null;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
// how much a section fills the view (0 far away, 1 centered)
function presence(el, reach = 0.9) {
  const r = el.getBoundingClientRect(), mid = innerHeight / 2;
  const d = r.bottom < mid ? mid - r.bottom : r.top > mid ? r.top - mid : 0;
  return clamp01(1 - d / (innerHeight * reach));
}
function metres() {
  const y = scrollY + innerHeight * 0.5;
  const pts = stops.map((el) => [el.offsetTop + (el.id === "top" ? 0 : el.offsetHeight * 0.2), +el.dataset.depth]);
  if (y <= pts[0][0]) return 0;
  for (let i = 1; i < pts.length; i++) {
    if (y <= pts[i][0]) { const [y0, m0] = pts[i - 1], [y1, m1] = pts[i]; return m0 + (m1 - m0) * (y - y0) / (y1 - y0); }
  }
  return MAX_M;
}
function onScroll() {
  const m = metres();
  depthNow.textContent = Math.round(m);
  if (!deep) return;
  deep.setDepth(m / MAX_M);
  const zone = (id) => presence(document.getElementById(id));
  // project scene: the one nearest the middle of the screen
  let slot = null, best = 0;
  projects.forEach((el) => {
    const box = el.querySelector(".proj__scene"), r = box.getBoundingClientRect(), kind = +box.dataset.scene;
    const a = clamp01(1 - Math.abs(r.top + r.height / 2 - innerHeight / 2) / (innerHeight * 0.75));
    if (a > best) { best = a; slot = { rect: r, kind, a: Math.min(1, a * 1.6), p: clamp01((innerHeight * 0.95 - r.top) / (innerHeight * 0.75)) }; }
  });
  deep.setScene({
    zones: [zone("about"), zone("experience"), zone("projects"), zone("tools")],
    floor: presence(document.getElementById("contact"), 0.7),
    slot, calm: calmEls.map((el) => el.getBoundingClientRect()),
  });
  // the ray brightens briefly as each section arrives
  const cur = stops.find((el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight * 0.6 && r.bottom > innerHeight * 0.4; });
  if (cur && cur !== lastSec) { if (lastSec) deep.pulse(); lastSec = cur; }
}
addEventListener("scroll", onScroll, { passive: true });
addEventListener("resize", onScroll);
onScroll();

// ---------- the scene (loaded after the text is already on screen) ----------
const keepout = () => [...document.querySelectorAll(".bar, [data-keepout]")].map((el) => el.getBoundingClientRect());
import("./deep.js")
  .then(({ Deep }) => Deep.create($("#deep"), { keepout, reduced }))
  .then((d) => {
    if (!d) { document.documentElement.classList.add("no-3d"); return; }
    deep = d;
    onScroll();
  })
  .catch((e) => { console.warn(e); document.documentElement.classList.add("no-3d"); });
