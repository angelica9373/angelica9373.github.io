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
let told = -1, telling = 0; const more = $(".more");              // the little arrow: this page has more to read
function onScroll() {
  target = chapterAt(scrollY); const here = Math.round(target);
  if (here !== told) { const first = told < 0; told = here; clearTimeout(telling); tale.classList.add("is-changing"); telling = setTimeout(() => { tale.textContent = pages[here].dataset.tale; tale.classList.remove("is-changing"); }, first ? 0 : 420); }
  root.classList.toggle("is-top", target < 0.35);
  // words fade out between pages, so you never read two at once
  cols.forEach((c, i) => { const d = Math.abs(target - i), o = clamp(1.25 - d * 2.6, 0, 1); c.style.opacity = o; c.style.visibility = o ? "visible" : "hidden"; });
  more.classList.toggle("is-on", tops[here][1] - scrollY > 12 && Math.abs(target - here) < 0.02);
  let now = 0; steps.forEach((a, i) => { if (+a.dataset.from <= here) now = i; });
  steps.forEach((a, i) => { a.classList.toggle("is-now", i === now); a.classList.toggle("is-done", i < now); if (i === now) a.setAttribute("aria-current", "step"); else a.removeAttribute("aria-current"); });
}
measure(); onScroll();
addEventListener("scroll", onScroll, { passive: true });
addEventListener("resize", () => { measure(); onScroll(); ocean?.resize(); });   // (the scene ignores this when nothing changed, such as a phone's toolbar sliding away)
new ResizeObserver(() => { measure(); onScroll(); }).observe($("main"));

// ---------- glide to a page ----------
const LONG = { 0: 1500, 4: 2300, 10: 1900, 11: 2200 };       // these trips have more to see: the dive, the way to the market and back out
let gliding = 0;
// speed: how fast the page is already moving (pixels per ms), so letting go of a swipe carries on instead of stopping and starting again
function glide(to, ms, speed = 0) {
  const from = scrollY, id = ++gliding, start = performance.now(); root.classList.add("is-gliding");
  const done = () => { if (id === gliding) { gliding = 0; root.classList.remove("is-gliding"); } };
  if (reduced || Math.abs(to - from) < 2) { scrollTo(0, to); return done(); }
  const push = clamp((speed * ms) / (to - from), 0, 2.9);
  const go = (now) => { if (id !== gliding) return; const t = clamp((now - start) / ms, 0, 1), e = touch ? t * t * (3 - 2 * t) + push * t * (1 - t) * (1 - t) : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; scrollTo(0, from + (to - from) * e); if (t < 1) requestAnimationFrame(go); else done(); };
  requestAnimationFrame(go);
}
const nextTo = (i, dir, speed) => { const to = clamp(i + dir, 0, pages.length - 1); glide(dir > 0 ? tops[to][0] : tops[to][1], (LONG[Math.min(i, to)] || 1050) * (touch ? 0.85 : 1), speed); };
// far jumps go through a rush of foam instead of racing past every page
function visit(i) {
  root.classList.remove("is-riding");
  if (!ocean || reduced || Math.abs(i - target) <= 1.2) return glide(tops[i][0], LONG[Math.min(i, Math.round(target))] || 1050);
  const id = ++gliding; root.classList.add("is-gliding"); ocean.veil(true);
  setTimeout(() => { if (id !== gliding) return; scrollTo(0, tops[i][0]); onScroll(); ocean.jump(i); setTimeout(() => { ocean.veil(false); if (id === gliding) { gliding = 0; root.classList.remove("is-gliding"); } }, 160); }, 420);
}
// the end: the fish takes the bait, gets pulled up, and slips away at the top
function ride() {
  const id = ++gliding; root.classList.add("is-gliding", "is-riding");
  ocean.ride(() => { // breaking the surface: the page behind the scene is now the first one, its words still hidden
    if (id !== gliding) return; scrollTo(0, 0); onScroll(); clearTimeout(telling); tale.textContent = cols[0].dataset.tale = "Nice try."; tale.classList.remove("is-changing");
  }, () => { root.classList.remove("is-riding"); if (id === gliding) { gliding = 0; root.classList.remove("is-gliding"); } });
}
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]'); if (!a || e.metaKey || e.ctrlKey) return; const el = $(a.getAttribute("href")), i = pages.indexOf(el); if (i < 0) return;
  e.preventDefault(); history.replaceState(null, "", a.getAttribute("href")); if (a.id === "ride" && ocean && !reduced && !gliding) ride(); else visit(i); el.focus({ preventScroll: true });
});

// ---------- the wheel: a normal scroll lands on the next page, a slow one moves freely ----------
let recent = [], lastWheel = 0, lastSize = 0, settle = 0, held = false;
addEventListener("wheel", (e) => {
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
// ---------- phones: the page follows your finger. Long pages scroll to their end first; only a new swipe from there moves on ----------
let drag = null, coast = 0;
if (touch) {
  root.classList.add("is-touch");                                                                              // the browser's own scrolling is off, so nothing fights over the page
  const card = (e) => e.target.closest?.(".story.is-open"), stop = () => { cancelAnimationFrame(coast); coast = 0; };
  addEventListener("touchstart", (e) => {
    drag = null; if (e.touches.length > 1 || gliding || card(e)) return; stop(); const t = e.touches[0], i = Math.round(chapterAt(scrollY)), [a, b] = tops[i];
    drag = { y0: t.clientY, y: t.clientY, at: performance.now(), v: 0, from: scrollY, i, a, b, up: scrollY - a < 4, down: b - scrollY < 4 };
  }, { passive: true });
  addEventListener("touchmove", (e) => {
    if (card(e)) return; if (e.touches.length > 1) { drag = null; return; } if (e.cancelable) e.preventDefault(); if (gliding || !drag) return;
    const t = e.touches[0], now = performance.now(), dt = Math.max(1, now - drag.at); drag.v = drag.v * 0.5 + ((drag.y - t.clientY) / dt) * 0.5; drag.y = t.clientY; drag.at = now;
    let y = drag.from + drag.y0 - t.clientY; if (y > drag.b && !drag.down) y = drag.b + Math.min(26, (y - drag.b) * 0.18); if (y < drag.a && !drag.up) y = drag.a - Math.min(26, (drag.a - y) * 0.18); scrollTo(0, y);
  }, { passive: false });
  const drop = () => {
    if (!drag) return; const { i, a, b, v, at, up, down } = drag, y = scrollY, speed = performance.now() - at > 90 ? 0 : v; drag = null;
    if (y > b + 1 || y < a - 1) { // pulled past the end of this page
      const dir = y > b ? 1 : -1, far = dir > 0 ? y - b : a - y, go = (dir > 0 ? down : up) && (speed * dir > 0.25 || (far > vh * 0.16 && speed * dir > -0.2)) && i + dir >= 0 && i + dir < pages.length;
      return go ? nextTo(i, dir, speed) : glide(dir > 0 ? b : a, 320);
    }
    let pos = y, sp = speed, last = performance.now(); if (Math.abs(sp) < 0.05) return;                        // inside a long page: roll on and slow down
    const roll = (now) => { const dt = Math.min(40, now - last); last = now; pos = clamp(pos + sp * dt, a, b); sp *= Math.exp(-dt * 0.0026); scrollTo(0, pos); coast = Math.abs(sp) > 0.02 && pos > a && pos < b ? requestAnimationFrame(roll) : 0; }; coast = requestAnimationFrame(roll);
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
const stories = $$(".story"), asks = $$(".asks button"), FAQ = pages.findIndex((p) => p.id === "questions"), TOOLS = pages.findIndex((p) => p.id === "tools"); let open = -1, reveal = 0;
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

// ---------- skills: tap one and the octopus acts it out ----------
const skills = $$(".tools button"), HUES = { Microsoft: [0.1, 0.75, 0.95], Independent: [0.95, 0.72, 0.12] }; let shown = -1;
const lightUp = (i) => { if (i === shown) return; shown = i; skills.forEach((b) => b.setAttribute("aria-pressed", +b.dataset.skill === i)); };
skills.forEach((b) => { b.setAttribute("aria-pressed", "false"); b.addEventListener("click", () => { const i = +b.dataset.skill; $("#used").textContent = `${b.textContent}: used in ${b.dataset.used}.`; ocean?.skill(i, { name: b.textContent, used: b.dataset.used, hue: HUES[b.closest("div").querySelector("dt").textContent] }); lightUp(i); }); });

// ---------- the scene ----------
(async () => {
  const canvas = $("#ocean");
  try {
    const { createOcean } = await import("./ocean.js");
    ocean = createOcean(canvas, { light: touch || innerWidth < 720, reduced, answers: stories.map((s) => [s.querySelector("h3").textContent, [...s.querySelectorAll("p")].map((p) => p.textContent).join(" ")]) });
  } catch (err) { console.warn("3D scene unavailable, showing the still version.", err); ocean = null; document.body.classList.add("no-3d"); return; }

  const at = (e, f) => f((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  addEventListener("pointermove", (e) => { at(e, ocean.point); document.body.style.cursor = ocean.crabAt() >= 0 || ocean.octoAt() || ocean.chestAt() ? "pointer" : ""; }, { passive: true });
  addEventListener("touchmove", (e) => at(e.touches[0], ocean.point), { passive: true });
  addEventListener("click", (e) => { if (e.target.closest("a, button, .story") || getSelection().toString()) return; at(e, ocean.burst); setTimeout(() => { const i = ocean.crabAt(); if (i >= 0) openStory(i); if (ocean.octoAt()) ocean.pokeOcto(); if (ocean.chestAt()) ocean.pokeChest(); }, 60); });

  ocean.jump(target); let last = performance.now(), n = 0;
  const tick = (now) => {
    requestAnimationFrame(tick);
    ocean.frame((now - last) / 1000, target); last = now;
    if (open >= 0) placeStory(ocean.crabs());
    if (Math.abs(target - TOOLS) < 0.5) lightUp(ocean.skillNow());
    if (++n === 2) { canvas.classList.add("is-on"); }
  };
  requestAnimationFrame(tick);
})();
