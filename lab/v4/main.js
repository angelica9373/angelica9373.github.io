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
// the opening wave plays once per visit; the name resolves as the foam washes back
let intro = false;
try { intro = !reduced && !sessionStorage.getItem("v4-wave") && !!document.createElement("canvas").getContext("webgl2"); sessionStorage.setItem("v4-wave", "1"); } catch (e) { /* private mode */ }
document.querySelectorAll(".hero [data-resolve]").forEach((el, i) => resolve(el, (intro ? 1900 : 150) + i * 180));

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
  // which shape the fish swim into
  const inView = (id, f = 0.5) => { const r = document.getElementById(id).getBoundingClientRect(); return r.top < innerHeight * f && r.bottom > innerHeight * (1 - f); };
  const shape = inView("contact", 0.6) ? "mail" : inView("tools") ? "robot" : inView("p-comp") ? "pin" : inView("projects") ? "arrow" : inView("experience") ? "cart" : null;
  // where it fits: the biggest open patch of water on screen (beside or between the text)
  let spot = null;
  if (shape) {
    const rs = [...document.querySelectorAll("[data-keepout]")].map((el) => el.getBoundingClientRect()).filter((r) => r.bottom > 64 && r.top < innerHeight && r.width > 0).sort((a, b) => a.top - b.top);
    const opts = [];
    const right = Math.max(0, ...rs.map((r) => r.right));
    opts.push({ x: (right + innerWidth) / 2, y: innerHeight * 0.5, w: innerWidth - right - 24, h: innerHeight - 80 });
    let y0 = 72;
    for (const r of rs) { if (r.top - y0 > 0) opts.push({ x: innerWidth / 2, y: (y0 + r.top) / 2, w: innerWidth, h: r.top - y0 }); y0 = Math.max(y0, r.bottom); }
    if (innerHeight - y0 > 0) opts.push({ x: innerWidth / 2, y: (y0 + innerHeight) / 2, w: innerWidth, h: innerHeight - y0 });
    const best = opts.reduce((a, b) => (Math.min(b.w, b.h * 1.2) > Math.min(a.w, a.h * 1.2) ? b : a));
    if (Math.min(best.w, best.h * 1.2) > 150) spot = { x: best.x, y: best.y };
  }
  deep.setScene({ shape, spot,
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

// ---------- back to the top: a fishing line drops, hooks the cursor and reels you up ----------
$("#reel").addEventListener("click", (e) => {
  const home = () => { const h = $("#name"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); } };
  if (reduced || $(".line")) { scrollTo({ top: 0, behavior: "instant" }); home(); return; }
  const r = e.currentTarget.getBoundingClientRect();
  const x0 = e.clientX || r.left + r.width / 2, y0 = e.clientY || r.top + r.height / 2;
  const mouse = e.pointerType === "mouse" || (e.detail > 0 && matchMedia("(hover: hover)").matches);
  const wrap = document.createElement("div");
  wrap.className = "line"; wrap.setAttribute("aria-hidden", "true");
  wrap.innerHTML = `<div class="line__cord"></div><div class="line__lure"><b></b><i>|</i><i>J</i>${mouse ? '<svg width="14" height="20" viewBox="0 0 14 20"><path d="M1 1v15l4-4 3 7 2-1-3-7h6z" fill="#E8EFEA" stroke="#04090C"/></svg>' : ""}</div>`;
  document.body.append(wrap);
  if (mouse) document.documentElement.classList.add("reeling");
  const cord = wrap.firstChild, lure = wrap.lastChild;
  const H = innerHeight, start = scrollY, t0 = performance.now();
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  let stop = false;
  const cancel = () => { stop = true; };
  ["wheel", "touchstart", "keydown"].forEach((k) => addEventListener(k, cancel, { once: true, passive: true }));
  const place = (y) => { lure.style.left = x0 + "px"; lure.style.top = y - 34 + "px"; cord.style.left = x0 + "px"; cord.style.height = Math.max(0, y - 34) + "px"; };
  const end = () => {
    wrap.remove(); document.documentElement.classList.remove("reeling");
    ["wheel", "touchstart", "keydown"].forEach((k) => removeEventListener(k, cancel));
    if (!stop) home();
  };
  const step = (now) => {
    if (stop) return end();
    const t = (now - t0) / 1000;
    if (t < 0.6) place(y0 * (1 - Math.pow(1 - t / 0.6, 3)));                 // the line drops to you
    else if (t < 0.9) place(y0 + Math.sin((t - 0.6) * 20) * 6);               // a tug
    else if (t < 3.3) {                                                          // reel up through the water
      const k = ease((t - 0.9) / 2.4);
      scrollTo({ top: start * (1 - k), behavior: "instant" });
      place(y0 + (H * 0.3 - y0) * k);
      if (deep && Math.random() < 0.5) deep.bubble(x0, y0 + (H * 0.3 - y0) * k, 1);
    } else if (t < 3.8) place(H * 0.3 * (1 - (t - 3.3) / 0.5) );               // and off the top
    else return end();
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
});

// ---------- the scene (loaded after the text is already on screen) ----------
const keepout = () => [...document.querySelectorAll(".bar, [data-keepout]")].map((el) => el.getBoundingClientRect());
import("./deep.js")
  .then(({ Deep }) => Deep.create($("#deep"), { keepout, reduced, intro }))
  .then((d) => {
    if (!d) { document.documentElement.classList.add("no-3d"); return; }
    deep = d;
    onScroll();
  })
  .catch((e) => { console.warn(e); document.documentElement.classList.add("no-3d"); });
