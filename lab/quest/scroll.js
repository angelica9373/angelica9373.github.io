// ============================================================
// SCROLL prototype — the page is a quest; each section is a
// chapter with its own painting that washes in like a tide.
// Chapters are built from ../shared/content.js.
// ============================================================
import * as C from "../shared/content.js";
import { Water } from "../shared/water.js";
import { mascotSVG, say } from "../shared/mascot.js";
import { Quest } from "../shared/quest.js";
import { sectionHTML, wireSection } from "../shared/sections.js";
import { createBottle } from "../shared/bottle.js";

const ART = "../shared/art/";
const $ = (s) => document.querySelector(s);
const mascot = $("#mascot");
mascot.innerHTML = mascotSVG();

const quest = new Quest("scroll", [...C.places, ...C.bonusQuests], {
  peek: true,
  onAllDone: () => say(mascot, "We did it! ✨", 4000),
});

// ---------- hero ----------
$(".hero__eyebrow").textContent = C.hero.eyebrow;
$(".hero__title").innerHTML = `Hey! I'm <span>${C.hero.name}</span>`;
$(".hero__lede").textContent = C.hero.lede;

// ---------- chapters ----------
const main = $("#chapters");
for (const p of C.places) {
  const art = C.art[p.art];
  const s = document.createElement("section");
  s.className = `chapter chapter--${p.id}`;
  s.id = p.id;
  s.dataset.art = p.art;
  s.innerHTML = `<article class="parchment">${sectionHTML(p.id)}</article>
    <p class="chapter__credit">🖼️ <a href="${art.url}" target="_blank" rel="noopener"><em>${art.title}</em></a>, ${art.artist} (${art.date}) · ${art.museum}</p>`;
  main.appendChild(s);
}
const chapters = [...document.querySelectorAll(".chapter")];

// ---------- water backdrop ----------
const water = new Water($("#bg"), { cell: 5 });
function size() {
  water.resize(innerWidth, innerHeight);
  water.setWorld(innerWidth, innerHeight);
}
size();
await water.setImage(ART + C.art.home.file);
water.bindPointer(window, (e) => ({ x: e.clientX, y: e.clientY }));
chapters.forEach((c) => wireSection(c, quest, (x, y) => water.drop(x, y, 44, 3)));

// tide-wipe to the painting of whichever chapter is in the middle of the screen
let shownArt = "home", wantArt = "home", busy = false;
async function syncArt() {
  if (busy || wantArt === shownArt) return;
  busy = true;
  const next = wantArt;
  await water.transitionTo(ART + C.art[next].file, 1300);
  shownArt = next;
  busy = false;
  syncArt();
}

// ---------- bottle on the shore ----------
const bottle = createBottle({
  base: "../shared/",
  onOpen: (e) => quest.complete("bottle", e.clientX || innerWidth / 2, e.clientY || innerHeight / 2),
});
$(".chapter--shore").appendChild(bottle.el);

// ---------- chapter reveal + quest ticks ----------
const io = new IntersectionObserver((entries) => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    const c = en.target;
    c.classList.add("is-in");
    if (c.id !== "home") {
      const r = c.querySelector(".parchment").getBoundingClientRect();
      if (quest.complete(c.id, r.left + 60, Math.max(80, r.top + 40))) {
        const place = C.places.find((p) => p.id === c.id);
        mascot.classList.add("is-happy");
        say(mascot, `${place.icon} ${place.name}!`, 2000);
        setTimeout(() => mascot.classList.remove("is-happy"), 1100);
      }
    }
  }
}, { threshold: 0.35 });
chapters.forEach((c) => io.observe(c));

// ---------- the trail ----------
const path = $("#trailPath"), done = $("#trailDone"), svg = $(".trail__svg"), stopsEl = $("#stops");
const LEN = path.getTotalLength();
done.style.strokeDasharray = LEN;

const stops = chapters.map((c, i) => {
  const b = document.createElement("button");
  b.className = "stop";
  b.type = "button";
  const place = C.places.find((p) => p.id === c.id);
  const label = place ? `${place.name} · ${place.section}` : "Start";
  b.innerHTML = `<span aria-hidden="true">${place ? place.icon : "✨"}</span><span class="stop__label">${label}</span>`;
  b.setAttribute("aria-label", label);
  b.addEventListener("click", () => c.scrollIntoView({ behavior: "smooth" }));
  stopsEl.appendChild(b);
  return { c, b, i };
});
quest.onPick((id) => {
  const el = document.getElementById(id === "bottle" ? "shore" : id);
  el && el.scrollIntoView({ behavior: "smooth" });
});

function pointAt(frac) {
  const pt = path.getPointAtLength(Math.max(0, Math.min(1, frac)) * LEN);
  const r = svg.getBoundingClientRect();
  return { x: (pt.x / 100) * r.width, y: (pt.y / 1000) * r.height + (r.top - svg.parentElement.getBoundingClientRect().top) };
}

let lastX = -1, lastY = -1, walkTimer;
function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  const prog = max > 0 ? scrollY / max : 0;
  done.style.strokeDashoffset = LEN * (1 - prog);

  // stops sit at each chapter's scroll position
  stops.forEach((s) => {
    const f = Math.min(1, s.c.offsetTop / max);
    const p = pointAt(f);
    s.b.style.left = p.x + "px";
    s.b.style.top = p.y + "px";
    s.b.classList.toggle("is-done", quest.isDone(s.c.id) || s.c.id === "home");
  });

  const p = pointAt(prog);
  const mw = mascot.offsetWidth, mh = mascot.offsetHeight;
  mascot.style.transform = `translate(${p.x - mw / 2}px, ${p.y - mh + 6}px)`;
  if (lastX >= 0) {
    mascot.classList.toggle("is-left", p.x < lastX - 0.5 ? true : p.x > lastX + 0.5 ? false : mascot.classList.contains("is-left"));
    if (Math.abs(p.y - lastY) > 1) {
      mascot.classList.add("is-walking");
      clearTimeout(walkTimer);
      walkTimer = setTimeout(() => mascot.classList.remove("is-walking"), 160);
    }
  }
  lastX = p.x; lastY = p.y;

  // which chapter is centred?
  const mid = innerHeight / 2;
  const cur = chapters.find((c) => { const r = c.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
  if (cur) {
    stops.forEach((s) => s.b.classList.toggle("is-here", s.c === cur));
    if (cur.dataset.art !== wantArt) { wantArt = cur.dataset.art; syncArt(); }
  }
}
addEventListener("scroll", onScroll, { passive: true });
addEventListener("resize", () => { size(); onScroll(); });
onScroll();

// little splashes now and then so the water feels alive
setInterval(() => {
  if (water.reduced || document.hidden) return;
  water.drop(Math.random() * innerWidth, innerHeight * (0.6 + Math.random() * 0.4), 10, 0.5);
}, 900);

// ---------- credits ----------
$("#creditList").innerHTML = Object.values(C.art)
  .map((a) => `<li><img src="${ART}${a.file}" alt="" loading="lazy"><span><a href="${a.url}" target="_blank" rel="noopener"><em>${a.title}</em></a><br>${a.artist}, ${a.date} · ${a.museum}</span></li>`)
  .join("");

setTimeout(() => say(mascot, "Scroll and I'll lead the way!", 3000), 900);
