// ============================================================
// STYLE D — painterly, refined. One page; each chapter has its
// own oil painting that washes in like a tide. The sprout walks
// down the gold rail as you scroll.
// ============================================================
import * as C from "../../shared/content.js";
import { Water } from "../../shared/water.js";
import { createBottle } from "../../shared/bottle.js";
import { CHAPTERS } from "../shared/chapters.js";
import { chapterHead, body } from "../shared/sections.js";
import { sproutSVG, whisper } from "../shared/mascot.js";
import { Journal, ringFeedback } from "../shared/journal.js";
import { mountVignettes } from "../shared/vignettes.js";
import { mountGallery } from "../shared/gallery.js";

const ART = "../../shared/art/";
const $ = (s) => document.querySelector(s);
const BODY_KEY = { about: "about", experience: "experience", projects: "projects", tools: "tools", faq: "faq", contact: "contact" };

// ---------- hero ----------
$(".hero__kicker").textContent = C.hero.eyebrow;
$(".hero__name").innerHTML = `Angelica <em>Mora</em>`;
$(".hero__lede").textContent = C.hero.lede;

// ---------- chapters ----------
const main = $("#chapters");
for (const ch of CHAPTERS) {
  const a = C.art[ch.art];
  const s = document.createElement("section");
  s.className = `chapter chapter--${ch.id}`;
  s.id = ch.id;
  s.dataset.art = ch.art;
  s.innerHTML = `<article class="panel">${chapterHead(ch.num, ch.kicker, ch.title)}${body[BODY_KEY[ch.id]]()}</article>
    <p class="chapter__credit"><a href="${a.url}" target="_blank" rel="noopener"><em>${a.title}</em></a>, ${a.artist}, ${a.date}</p>`;
  main.appendChild(s);
}
const sections = [...document.querySelectorAll(".chapter")];

// ---------- journal ----------
const journal = new Journal("painterly", CHAPTERS.map((c) => ({ id: c.id, title: c.title, sub: c.kicker })), {
  onPick: (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }),
  onComplete: () => whisper(sprout, "Thank you for walking with me.", 4000),
});
ringFeedback();

// ---------- water backdrop ----------
const water = new Water($("#bg"), { cell: 5, strength: 0.75 });
const size = () => { water.resize(innerWidth, innerHeight); water.setWorld(innerWidth, innerHeight); };
size();
await water.setImage(ART + C.art.home.file);
water.bindPointer(window, (e) => ({ x: e.clientX, y: e.clientY }));
let shown = "home", want = "home", busy = false;
async function sync() {
  if (busy || want === shown) return;
  busy = true;
  const next = want;
  await water.transitionTo(ART + C.art[next].file, 1500);
  shown = next; busy = false;
  sync();
}

// ---------- pieces ----------
mountVignettes($("[data-vignettes]"));
mountGallery($("[data-gallery]"));
document.querySelectorAll(".instruments button").forEach((b) => {
  b.addEventListener("click", () => {
    const r = b.getBoundingClientRect();
    water.drop(r.left + r.width / 2, r.top + r.height / 2, 46, 3.2);
    b.classList.add("is-touched");
  });
});
const bottle = createBottle({ base: "../../shared/" });
$(".chapter--contact").appendChild(bottle.el);

// ---------- rail + sprout ----------
const sprout = $("#sprout");
sprout.innerHTML = sproutSVG();
const rail = $(".rail"), stops = $("#stops"), railDone = $("#railDone");
stops.innerHTML = sections.slice(1).map((s, i) => `<li data-id="${s.id}"><a href="#${s.id}" aria-label="${CHAPTERS[i].title}">${CHAPTERS[i].num}</a><span class="tip">${CHAPTERS[i].title}</span></li>`).join("");
const stopEls = [...stops.children];

let lastY = 0, walkT;
function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  const prog = max > 0 ? Math.min(1, scrollY / max) : 0;
  const h = rail.clientHeight;
  railDone.style.height = prog * 100 + "%";
  stopEls.forEach((li) => {
    const sec = document.getElementById(li.dataset.id);
    li.style.top = Math.min(1, sec.offsetTop / max) * h + "px";
    li.classList.toggle("is-found", journal.has(li.dataset.id));
  });
  const y = Math.max(-sprout.offsetHeight * 0.3, prog * h - sprout.offsetHeight + 4);
  sprout.style.transform = `translateY(${y}px)`;
  if (Math.abs(y - lastY) > 0.5) {
    sprout.classList.add("is-walking");
    clearTimeout(walkT);
    walkT = setTimeout(() => sprout.classList.remove("is-walking"), 180);
  }
  lastY = y;

  const mid = innerHeight * 0.5;
  const cur = sections.find((s) => { const r = s.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
  if (cur) {
    stopEls.forEach((li) => li.classList.toggle("is-here", li.dataset.id === cur.id));
    if (cur.dataset.art !== want) { want = cur.dataset.art; sync(); }
  }
}
addEventListener("scroll", onScroll, { passive: true });
addEventListener("resize", () => { size(); onScroll(); });
onScroll();

// ---------- reveal + journal ----------
const io = new IntersectionObserver((entries) => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    en.target.classList.add("is-in");
    const ch = CHAPTERS.find((c) => c.id === en.target.id);
    if (ch && journal.discover(ch.id)) {
      sprout.classList.add("is-happy");
      setTimeout(() => sprout.classList.remove("is-happy"), 1200);
      onScroll();
    }
  }
}, { threshold: 0.3 });
sections.forEach((s) => io.observe(s));

// gentle life on the water
setInterval(() => {
  if (water.reduced || document.hidden) return;
  water.drop(Math.random() * innerWidth, innerHeight * (0.65 + Math.random() * 0.35), 9, 0.4);
}, 1100);

// ---------- credits ----------
$("#credits").innerHTML = Object.values(C.art)
  .map((a) => `<li><a href="${a.url}" target="_blank" rel="noopener"><em>${a.title}</em></a><br>${a.artist}, ${a.date} · ${a.museum}</li>`)
  .join("");
