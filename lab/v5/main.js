// ============================================================
// Page logic: which page you are on, how scrolling lands, the
// crab stories, and passing the cursor to the scene. All words
// are plain HTML, so the page reads fine without the 3D.
// ============================================================
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches, touch = matchMedia("(pointer: coarse)").matches;
const root = document.documentElement, pages = $$("main > section"), steps = $$(".trail a"), cols = pages.map((p) => p.querySelector(".col"));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
let ocean = null, target = 0, tops = [], vh = innerHeight;

// ---------- where are we? 0 = first page, 1.5 = halfway from the second to the third ----------
function measure() { vh = innerHeight; tops = pages.map((p) => { const t = p.offsetTop; return [t, Math.max(t, t + p.offsetHeight - vh)]; }); }
function chapterAt(y) {
  for (let i = 0; i < tops.length; i++) { if (y <= tops[i][1] + 1) return i === 0 || y >= tops[i][0] - 1 ? i : i - (tops[i][0] - y) / Math.max(1, tops[i][0] - tops[i - 1][1]); }
  return tops.length - 1;
}
const tale = $(".tale"); cols.forEach((c, i) => { c.dataset.tale = pages[i].dataset.tale; });   // phones show the line above each heading
let told = -1, telling = 0;
function onScroll() {
  target = chapterAt(scrollY); const here = Math.round(target);
  if (here !== told) { const first = told < 0; told = here; clearTimeout(telling); tale.classList.add("is-changing"); telling = setTimeout(() => { tale.textContent = pages[here].dataset.tale; tale.classList.remove("is-changing"); }, first ? 0 : 420); }
  // words fade out between pages, so you never read two at once
  cols.forEach((c, i) => { const d = Math.abs(target - i), o = clamp(1.25 - d * 2.6, 0, 1); c.style.opacity = o; c.style.visibility = o ? "visible" : "hidden"; });
  let now = 0; steps.forEach((a, i) => { if (+a.dataset.from <= here) now = i; });
  steps.forEach((a, i) => { a.classList.toggle("is-now", i === now); a.classList.toggle("is-done", i < now); if (i === now) a.setAttribute("aria-current", "step"); else a.removeAttribute("aria-current"); });
}
measure(); onScroll();
addEventListener("scroll", onScroll, { passive: true });
addEventListener("resize", () => { measure(); onScroll(); ocean?.resize(); });
new ResizeObserver(() => { measure(); onScroll(); }).observe($("main"));

// ---------- glide to a page ----------
const LONG = { 0: 1500, 4: 2300, 10: 1900, 11: 1400 };       // these trips have more to see: the dive, the way to the market and back out
let gliding = 0;
function glide(to, ms) {
  const from = scrollY, id = ++gliding, start = performance.now(); root.classList.add("is-gliding");
  const done = () => { if (id === gliding) { gliding = 0; root.classList.remove("is-gliding"); } };
  if (reduced || Math.abs(to - from) < 2) { scrollTo(0, to); return done(); }
  const go = (now) => { if (id !== gliding) return; const t = clamp((now - start) / ms, 0, 1), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; scrollTo(0, from + (to - from) * e); if (t < 1) requestAnimationFrame(go); else done(); };
  requestAnimationFrame(go);
}
const nextTo = (i, dir) => { const to = clamp(i + dir, 0, pages.length - 1); glide(dir > 0 ? tops[to][0] : tops[to][1], LONG[Math.min(i, to)] || 1050); };
// far jumps go through a rush of foam instead of racing past every page
function visit(i) {
  if (!ocean || reduced || Math.abs(i - target) <= 1.2) return glide(tops[i][0], LONG[Math.min(i, Math.round(target))] || 1050);
  const id = ++gliding; root.classList.add("is-gliding"); ocean.veil(true);
  setTimeout(() => { if (id !== gliding) return; scrollTo(0, tops[i][0]); onScroll(); ocean.jump(i); setTimeout(() => { ocean.veil(false); if (id === gliding) { gliding = 0; root.classList.remove("is-gliding"); } }, 160); }, 420);
}
// the end: the fish takes the bait, gets pulled up, and slips away at the top
function ride() {
  const id = ++gliding; root.classList.add("is-gliding", "is-riding");
  ocean.ride(() => { root.classList.remove("is-riding"); if (id !== gliding) return; gliding = 0; scrollTo(0, 0); onScroll(); ocean.jump(0); clearTimeout(telling); tale.textContent = cols[0].dataset.tale = "It slips away and swims free. The end, or the start."; tale.classList.remove("is-changing"); root.classList.remove("is-gliding"); });
}
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]'); if (!a || e.metaKey || e.ctrlKey) return; const el = $(a.getAttribute("href")), i = pages.indexOf(el); if (i < 0) return;
  e.preventDefault(); history.replaceState(null, "", a.getAttribute("href")); if (a.id === "ride" && ocean && !reduced && !gliding) ride(); else visit(i); el.focus({ preventScroll: true });
});

// ---------- the wheel: a normal scroll lands on the next page, a slow one moves freely ----------
let recent = [], lastWheel = 0, lastSize = 0, settle = 0, held = false;
if (!touch) addEventListener("wheel", (e) => {
  if (e.ctrlKey || e.defaultPrevented) return;
  const card = e.target.closest?.(".story"); if (card && card.scrollHeight > card.clientHeight + 1) return;      // a long card scrolls by itself
  const now = performance.now(), d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? vh : 1), size = Math.abs(d), quiet = now - lastWheel > 140, harder = size > lastSize * 1.6 + 12; lastWheel = now; lastSize = size; clearTimeout(settle); if (!d) return;
  const dir = Math.sign(d);
  if (gliding) { held = true; return e.preventDefault(); }
  if (held && !quiet && !harder) return e.preventDefault();      // the tail of the same swipe
  held = false; if (quiet) recent = [];
  recent = recent.filter((r) => now - r[0] < 130); recent.push([now, d]);
  const push = Math.abs(recent.reduce((s, r) => s + r[1], 0)), c = chapterAt(scrollY), i = Math.round(c), [a, b] = tops[i], inside = Math.abs(c - i) < 0.001, room = dir > 0 ? b - scrollY : scrollY - a;
  if (inside && room > 3) { if (room < size) { e.preventDefault(); scrollTo(0, dir > 0 ? b : a); held = true; } return; }   // a page taller than the window scrolls normally first
  if (push > 55) { e.preventDefault(); held = true; const base = inside ? i : dir > 0 ? Math.floor(c) : Math.ceil(c); if (base + dir >= 0 && base + dir < pages.length) nextTo(base, dir); return; }
  // slow scroll: leave it where it is, unless it stops right beside a page
  settle = setTimeout(() => { const c = chapterAt(scrollY), i = Math.round(c), off = Math.abs(c - i); if (!gliding && off > 0.001 && off < 0.16) glide(c > i ? tops[i][1] : tops[i][0], 500); }, 260);
}, { passive: false });
// ---------- phones: the page follows your finger, then lands on the next one ----------
let drag = null;
if (touch) {
  addEventListener("touchstart", (e) => { drag = null; if (e.touches.length > 1 || gliding || e.target.closest(".story")) return; const t = e.touches[0]; drag = { y0: t.clientY, x0: t.clientX, y: t.clientY, at: performance.now(), v: 0, from: scrollY, i: Math.round(chapterAt(scrollY)), mine: null }; }, { passive: true });
  addEventListener("touchmove", (e) => {
    if (gliding) return e.preventDefault(); if (!drag || e.touches.length > 1) return; const t = e.touches[0], d = drag.y0 - t.clientY, now = performance.now();
    if (drag.mine === null) { if (Math.abs(d) < 1) return; const [a, b] = tops[drag.i]; drag.mine = Math.abs(d) > Math.abs(t.clientX - drag.x0) && (d > 0 ? b - scrollY : scrollY - a) < 4; if (drag.mine) root.classList.add("is-gliding"); }   // tall pages scroll normally until their end
    if (!drag.mine) return; e.preventDefault(); drag.v = drag.v * 0.4 + ((drag.y - t.clientY) / Math.max(1, now - drag.at)) * 0.6; drag.y = t.clientY; drag.at = now; scrollTo(0, drag.from + d);
  }, { passive: false });
  const drop = () => {
    if (!drag?.mine) return; const moved = scrollY - drag.from, dir = Math.sign(moved), go = dir && (Math.abs(moved) > vh * 0.16 || (Math.abs(drag.v) > 0.3 && Math.sign(drag.v) === dir)), i = drag.i; drag = null;
    if (go && i + dir >= 0 && i + dir < pages.length) nextTo(i, dir); else glide(dir > 0 ? tops[i][1] : tops[i][0], 350);
  };
  addEventListener("touchend", drop); addEventListener("touchcancel", drop);
}
addEventListener("keydown", (e) => {
  if (e.target.closest?.(".story") && e.target.closest(".story").scrollHeight > e.target.closest(".story").clientHeight + 1) return;
  const dir = { ArrowDown: 1, PageDown: 1, " ": e.shiftKey ? -1 : 1, ArrowUp: -1, PageUp: -1 }[e.key]; if (!dir || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === " " && e.target.closest?.("a, button")) return;
  const c = chapterAt(scrollY), i = Math.round(c), room = dir > 0 ? tops[i][1] - scrollY : scrollY - tops[i][0]; if (Math.abs(c - i) < 0.001 && room > 3) return;
  e.preventDefault(); if (!gliding && i + dir >= 0 && i + dir < pages.length) nextTo(i, dir);
});

// ---------- crab stories: one card open at a time ----------
const stories = $$(".story"), asks = $$(".asks button"), FAQ = pages.findIndex((p) => p.id === "questions"); let open = -1, reveal = 0;
function openStory(i, focus = false) {
  const was = open; open = i === open ? -1 : i; ocean?.pick(open); clearTimeout(reveal); if (was >= 0) stories[was].classList.remove("is-open");
  asks.forEach((b, j) => b.setAttribute("aria-expanded", j === open));
  // the crab pulls the answer out from behind its card first, then the readable card takes its place
  if (open >= 0) reveal = setTimeout(() => { const s = stories[open]; if (ocean) placeStory(ocean.crabs(), true); s.scrollTop = 0; s.classList.add("is-open"); if (focus) s.focus({ preventScroll: true }); }, ocean && !reduced ? 600 : 0);
}
asks.forEach((b, i) => b.addEventListener("click", () => openStory(i, true)));
stories.forEach((s, i) => s.querySelector(".story__close").addEventListener("click", () => { openStory(-1); asks[i].focus({ preventScroll: true }); }));
addEventListener("keydown", (e) => { if (e.key === "Escape" && open >= 0) { const i = open; openStory(-1); asks[i].focus({ preventScroll: true }); } });
addEventListener("scroll", () => { if (open >= 0 && Math.abs(target - FAQ) > 0.3) openStory(-1); }, { passive: true });
// keep the open card in the crab's claws, but always fully on screen
function placeStory(spots, first = false) {
  const s = stories[open]; if (!s || !spots) return; const w = s.offsetWidth, h = s.offsetHeight, tall = innerWidth / vh < 0.85;
  const x = tall ? innerWidth / 2 : clamp(((spots[open][0] + 1) / 2) * innerWidth, w / 2 + 20, innerWidth - w / 2 - 20), y = clamp(((1 - spots[open][1]) / 2) * vh, h + 84, vh - 80);
  if (first) { s.style.setProperty("--from", (spots[open][2] * innerWidth / 2 / w).toFixed(3)); s.style.setProperty("--shift", `${(((spots[open][0] + 1) / 2) * innerWidth - x).toFixed(1)}px`); s.offsetWidth; }   // start at the size and place of the small card
  s.style.setProperty("--x", `${x.toFixed(1)}px`); s.style.setProperty("--y", `${y.toFixed(1)}px`);
}

// ---------- the scene ----------
(async () => {
  const canvas = $("#ocean");
  try {
    const { createOcean } = await import("./ocean.js");
    ocean = createOcean(canvas, { light: touch || innerWidth < 720, reduced, answers: stories.map((s) => [s.querySelector("h3").textContent, [...s.querySelectorAll("p")].map((p) => p.textContent).join(" ")]) });
  } catch (err) { console.warn("3D scene unavailable, showing the still version.", err); ocean = null; document.body.classList.add("no-3d"); return; }

  const at = (e, f) => f((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  addEventListener("pointermove", (e) => { at(e, ocean.point); document.body.style.cursor = ocean.crabAt() >= 0 ? "pointer" : ""; }, { passive: true });
  addEventListener("touchmove", (e) => at(e.touches[0], ocean.point), { passive: true });
  addEventListener("click", (e) => { if (e.target.closest("a, button, .story") || getSelection().toString()) return; at(e, ocean.burst); setTimeout(() => { const i = ocean.crabAt(); if (i >= 0) openStory(i); }, 60); });

  ocean.jump(target); let last = performance.now(), n = 0;
  const tick = (now) => {
    requestAnimationFrame(tick);
    ocean.frame((now - last) / 1000, target); last = now;
    if (open >= 0) placeStory(ocean.crabs());
    if (++n === 2) { canvas.classList.add("is-on"); }
  };
  requestAnimationFrame(tick);
})();
