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
document.querySelectorAll("[data-resolve]").forEach((el, i) => resolve(el, 150 + i * 180));

// ---------- depth: page scroll is the only thing that moves the dive ----------
const depthNow = $("#depthNow");
const MAX_M = 40; // this test stretch ends at 40 m
let deep = null;
function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  const p = max > 0 ? Math.min(1, scrollY / max) : 0;
  depthNow.textContent = Math.round(p * MAX_M);
  deep && deep.setDepth(p);
}
addEventListener("scroll", onScroll, { passive: true });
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
