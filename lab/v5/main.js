// ============================================================
// Page logic: turns scroll position into a chapter number and
// passes the cursor to the scene. All words are plain HTML, so
// the page reads fine before (or without) the 3D.
// ============================================================
const $ = (s) => document.querySelector(s);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const stops = [...document.querySelectorAll("[data-chapter]")];
const steps = [...document.querySelectorAll(".trail li")];

// 0 at the first section's centre, 1 at the second, and so on
function chapterNow() {
  const mid = scrollY + innerHeight / 2, c = stops.map((el) => { const r = el.getBoundingClientRect(); return r.top + scrollY + r.height / 2; });
  if (mid <= c[0]) return 0;
  for (let i = 0; i < c.length - 1; i++) if (mid < c[i + 1]) return i + (mid - c[i]) / (c[i + 1] - c[i]);
  return c.length - 1;
}
let target = 0;
const onScroll = () => { target = chapterNow(); const reef = target > 1.5 ? 1 : 0; steps.forEach((li, i) => { li.classList.toggle("is-now", i === reef); li.classList.toggle("is-done", i < reef); }); };
addEventListener("scroll", onScroll, { passive: true });
onScroll();

const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); seen.unobserve(e.target); } }), { rootMargin: "0px 0px -18% 0px" });
document.querySelectorAll(".rise").forEach((el) => seen.observe(el));

(async () => {
  const canvas = $("#ocean"); let ocean;
  try {
    const { createOcean } = await import("./ocean.js");
    ocean = createOcean(canvas, { light: matchMedia("(pointer: coarse)").matches || innerWidth < 720, reduced });
  } catch (err) { console.warn("3D scene unavailable, showing the still version.", err); document.body.classList.add("no-3d"); return; }

  const at = (e, f) => f((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  addEventListener("pointermove", (e) => at(e, ocean.point), { passive: true });
  addEventListener("touchmove", (e) => at(e.touches[0], ocean.point), { passive: true });
  addEventListener("click", (e) => { if (!e.target.closest("a, button") && !getSelection().toString()) at(e, ocean.burst); });
  addEventListener("resize", () => { ocean.resize(); onScroll(); });

  let last = performance.now(), first = true;
  const tick = (now) => {
    requestAnimationFrame(tick);
    ocean.frame((now - last) / 1000, target); last = now;
    if (first) { first = false; canvas.classList.add("is-on"); }
  };
  requestAnimationFrame(tick);
})();
