// ============================================================
// ROUND 3 — "The Descent", refined.
// Base: the underwater dive (style C). Brought over from the
// painterly version (style D): sunken framed oil paintings and
// the museum gallery, now hung on a shipwreck's hull.
// New: a real 3D sprout companion, a living world per depth,
// and two optional puzzles in the Puzzle Grotto.
// ============================================================
import * as C from "../shared/content.js";
import { Water } from "../shared/water.js";
import { createBottle } from "../shared/bottle.js";
import { chapterHead, body } from "../v2/shared/sections.js";
import { sproutSVG, whisper } from "../v2/shared/mascot.js";
import { Journal, notice } from "../v2/shared/journal.js";
import { mountVignettes } from "../v2/shared/vignettes.js";
import { mountGallery } from "../v2/shared/gallery.js";
import { Deep } from "./scenery.js";
import { Sprout3D } from "./sprout3d.js";
import { mountSort, mountDive, BADGE_DEPTH } from "./puzzles.js";

const ART = "../shared/art/";
const RESUME = "../../assets/resume.pdf";
const $ = (s, el = document) => el.querySelector(s);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- the chapters (edit names, depths, paintings and scenery here) ----------
// scene: which landmark the deep paints behind the chapter (see scenery.js)
// art:   which public-domain painting hangs, sunken, beside the panel (or null)
const CHAPTERS = [
  { id: "about", num: "I", kicker: "About", title: "The Shallows", depth: 40, scene: "shallows", art: null, line: "Hi! I'm Sprout. Let's dive." },
  { id: "experience", num: "II", kicker: "Experience", title: "The Kelp Archive", depth: 120, scene: "kelp", art: "village", line: "The kelp keeps the records." },
  { id: "projects", num: "III", kicker: "Projects", title: "The Sunken Gallery", depth: 260, scene: "wreck", art: null, line: "A shipwreck full of art!" },
  { id: "tools", num: "IV", kicker: "Tools", title: "The Reef", depth: 480, scene: "reef", art: "pond", line: "Touch the instruments!" },
  { id: "puzzles", num: "V", kicker: "Bonus", title: "The Puzzle Grotto", depth: 620, scene: "grotto", art: "home", line: "Puzzles! Totally optional." },
  { id: "faq", num: "VI", kicker: "Questions", title: "The Trench Oracle", depth: 820, scene: "trench", art: "oracle", line: "Is that… a whale?" },
  { id: "contact", num: "VII", kicker: "Contact", title: "The Seafloor", depth: 1000, scene: "seafloor", art: null, line: "There's a bottle down here!" },
];

body.puzzles = () => `
  <p class="lead narrow">Two little games, if you like puzzles as much as I do. Entirely optional. <a class="pz-skip" href="#faq">Skip the grotto</a></p>
  <div class="pz-tabs" role="tablist">
    <button type="button" role="tab" class="pz-tab is-on" aria-selected="true" data-tab="sort">Sort the catch</button>
    <button type="button" role="tab" class="pz-tab" aria-selected="false" data-tab="dive">How deep can you go?</button>
  </div>
  <div class="pz-pane" data-pane="sort"><p class="pz-how">Group my skills into three sets of four. Four lives.</p><div data-sort></div></div>
  <div class="pz-pane" data-pane="dive" hidden><p class="pz-how">Name tools and skills I use. Rarer answers dive deeper. Reach ${BADGE_DEPTH} m for a badge. Three misses and you surface.</p><div data-dive></div></div>`;

// ---------- surface ----------
$(".hero__kicker").textContent = C.hero.eyebrow;
$(".hero__lede").textContent = C.hero.lede;
const surface = $(".surface"), surf = $("#surfaceWater");
const water = new Water(surf, { cell: 5, strength: 0.8 });
const sizeSurface = () => { water.resize(surface.clientWidth, surface.clientHeight); water.setWorld(surface.clientWidth, surface.clientHeight); };
sizeSurface();
water.setImage(ART + C.art.shore.file);
water.bindPointer(surface, (e) => { const r = surface.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; });

// ---------- build chapters ----------
const main = $("#chapters");
for (const ch of CHAPTERS) {
  const s = document.createElement("section");
  s.className = `chapter chapter--${ch.id}${ch.art ? " has-art" : ""}`;
  s.id = ch.id;
  const a = ch.art && C.art[ch.art];
  s.innerHTML = `
    ${a ? `<figure class="sunken" tabindex="0">
      <div class="sunken__frame"><img src="${ART + a.file}" alt="${a.title} by ${a.artist}" loading="lazy"><i class="sunken__caustics" aria-hidden="true"></i></div>
      <figcaption><em>${a.title}</em> ${a.artist}, ${a.date}<br><a href="${a.url}" target="_blank" rel="noopener">${a.museum}</a> · public domain</figcaption>
    </figure>` : ""}
    <article class="panel">${chapterHead(`${ch.num}<span class="ch-depth">${ch.depth} m</span>`, ch.kicker, ch.title)}${body[ch.id]()}</article>`;
  main.appendChild(s);
}
const sections = [...document.querySelectorAll(".chapter")];

// fix the relative résumé links from the shared templates
document.querySelectorAll('a[href$="assets/resume.pdf"]').forEach((a) => (a.href = RESUME));

// ---------- journal (with badges) ----------
class DiveJournal extends Journal {
  constructor(...args) {
    super(...args);
    this.badgeKey = this.key + "-badges";
    this.badges = JSON.parse(localStorage.getItem(this.badgeKey) || "{}");
    const box = document.createElement("div");
    box.className = "journal__badges";
    this.el.querySelector(".journal__panel").insertBefore(box, this.el.querySelector(".journal__reset"));
    this.badgeBox = box;
    this.el.querySelector(".journal__reset").addEventListener("click", () => localStorage.removeItem(this.badgeKey), { capture: true });
    this.renderBadges();
  }
  addBadge(id, label, sub) {
    if (this.badges[id]) return false;
    this.badges[id] = { label, sub };
    localStorage.setItem(this.badgeKey, JSON.stringify(this.badges));
    this.renderBadges();
    notice(`Badge · ${label}`, sub, 4200);
    return true;
  }
  renderBadges() {
    const list = Object.values(this.badges);
    this.badgeBox.innerHTML = `<h4>Badges</h4>` + (list.length
      ? `<ul>${list.map((b) => `<li><i aria-hidden="true"></i><span><strong>${b.label}</strong><small>${b.sub}</small></span></li>`).join("")}</ul>`
      : `<p>None yet. The Puzzle Grotto has a couple.</p>`);
  }
}

const journal = new DiveJournal("descent-v3", CHAPTERS.map((c) => ({ id: c.id, title: c.title, sub: `${c.kicker} · ${c.depth} m` })), {
  resume: RESUME,
  onPick: (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }),
  onComplete: () => say("We reached the bottom! Thanks for diving.", 4200, "celebrate"),
});

mountVignettes($("[data-vignettes]"));
mountGallery($("[data-gallery]"));
const bottle = createBottle({ base: "../shared/" });
$(".chapter--contact").appendChild(bottle.el);

// ---------- the deep ----------
const deep = new Deep($("#deep"));
deep.setLandmarks(CHAPTERS.map((c) => ({ type: c.scene, el: document.getElementById(c.id) })));

document.querySelectorAll(".instruments button").forEach((b) => {
  b.addEventListener("click", () => {
    const r = b.getBoundingClientRect();
    deep.burst(r.left + r.width / 2, r.top + r.height / 2, 16);
    b.classList.add("is-touched");
    buddy?.lookAt(r.left + r.width / 2, r.top);
  });
});

// ---------- companion ----------
let buddy = null;
const gaugeSprout = $("#sprout");
function say(text, ms = 2600, emote) {
  if (buddy) { buddy.say(text, ms); emote && buddy[emote](); }
  else whisper(gaugeSprout, text, ms);
}
Sprout3D.create().then((b) => {
  buddy = b;
  if (!b) { gaugeSprout.innerHTML = sproutSVG(); document.body.classList.add("no-3d"); return; }
  const home = () => b.setHome(innerWidth - (innerWidth < 700 ? 52 : 130), innerHeight - (innerWidth < 700 ? 84 : 160));
  home(); addEventListener("resize", home);
  // let her flip between the wave look and the smooth glossy look (remembered)
  const pick = document.createElement("div");
  pick.className = "style-pick";
  pick.innerHTML = `<span>Sprout</span><button type="button" data-s="wave">Waves</button><button type="button" data-s="smooth">Smooth</button>`;
  const sync = () => pick.querySelectorAll("button").forEach((x) => x.classList.toggle("is-on", x.dataset.s === b.style));
  pick.addEventListener("click", (e) => { const s = e.target.closest("button")?.dataset.s; if (s) { b.setStyle(s); sync(); b.celebrate(); } });
  journal.el.querySelector(".journal__panel").insertBefore(pick, journal.el.querySelector(".journal__reset"));
  sync();
  setTimeout(() => { b.wave(); b.say("Hi! I'm Sprout. Click around, the water reacts.", 3600); }, 900);
  // look at whatever you're hovering
  document.addEventListener("pointerover", (e) => {
    const t = e.target.closest(".gallery__frame, .sunken, .sort__tile, .instruments button, .bottle, .cta");
    if (!t) return;
    const r = t.getBoundingClientRect();
    b.lookAt(r.left + r.width / 2, r.top + r.height / 2);
  });
});

// ---------- puzzles ----------
const tabs = document.querySelectorAll(".pz-tab");
tabs.forEach((t) => t.addEventListener("click", () => {
  tabs.forEach((x) => { const on = x === t; x.classList.toggle("is-on", on); x.setAttribute("aria-selected", on); });
  document.querySelectorAll(".pz-pane").forEach((p) => (p.hidden = p.dataset.pane !== t.dataset.tab));
}));
mountSort($("[data-sort]"), {
  onSolveGroup: (g, n) => say(n < 3 ? `“${g.name}”, nice!` : "All sorted!", 2200, "nod"),
  onMiss: (close) => close && say("So close, one away!", 2000),
  onWin: () => { journal.addBadge("sorter", "Master Sorter", "Solved “Sort the catch”"); say("You sorted the whole catch!", 3000, "celebrate"); },
});
mountDive($("[data-dive]"), {
  onFind: (a) => { if (a.depth >= 250) say(`${a.name}? Deep cut!`, 2200, "celebrate"); else buddy?.nod(); },
  onMiss: () => say("Hmm, not that one.", 1600),
  onBadge: (d) => { journal.addBadge("abyss", "Abyssal Diver", `Reached ${d} m in the rare-answer dive`); say(`${d} m! Abyssal Diver!`, 3000, "celebrate"); },
});

// ---------- gauge + depth ----------
const gauge = $(".gauge"), stops = $("#stops"), depthNow = $("#depthNow");
stops.innerHTML = CHAPTERS.map((c) => `<li data-id="${c.id}"><a href="#${c.id}" aria-label="${c.title}">${c.num}</a><span class="tip">${c.title} · ${c.depth} m</span></li>`).join("");
const stopEls = [...stops.children];

function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  const prog = max > 0 ? Math.min(1, scrollY / max) : 0;
  // the water only starts darkening once you leave the surface
  const surfH = surface.offsetHeight;
  deep.depth = Math.max(0, Math.min(1, (scrollY - surfH * 0.5) / Math.max(1, max - surfH * 0.5)));
  const h = gauge.clientHeight;
  stopEls.forEach((li) => {
    const sec = document.getElementById(li.dataset.id);
    li.style.top = Math.min(1, sec.offsetTop / max) * h + "px";
    li.classList.toggle("is-found", journal.has(li.dataset.id));
  });
  gaugeSprout.style.transform = `translateY(${Math.max(-10, prog * h - gaugeSprout.offsetHeight / 2)}px)`;
  const pts = [[0, 0], ...CHAPTERS.map((c) => [Math.min(1, document.getElementById(c.id).offsetTop / max), c.depth])];
  let m = pts[pts.length - 1][1];
  for (let i = 1; i < pts.length; i++) {
    if (prog <= pts[i][0]) { const [a, da] = pts[i - 1], [b, db] = pts[i]; m = da + (db - da) * ((prog - a) / Math.max(1e-6, b - a)); break; }
  }
  depthNow.textContent = Math.round(m);
  document.body.classList.toggle("is-under", scrollY > surfH * 0.6);
}
addEventListener("scroll", onScroll, { passive: true });
addEventListener("resize", () => { sizeSurface(); onScroll(); });
onScroll();

const io = new IntersectionObserver((entries) => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    en.target.classList.add("is-in");
    if (journal.discover(en.target.id)) {
      const ch = CHAPTERS.find((c) => c.id === en.target.id);
      say(ch.line, 2800, ch.id === "about" ? "wave" : "celebrate");
      onScroll();
    }
  }
}, { threshold: 0.25 });
sections.forEach((s) => io.observe(s));

// the surface keeps rippling gently
setInterval(() => {
  if (reduced || document.hidden || scrollY > innerHeight) return;
  water.drop(Math.random() * surface.clientWidth, surface.clientHeight * (0.55 + Math.random() * 0.4), 9, 0.4);
}, 900);

// credits
$("#credits").innerHTML = [C.art.shore, ...CHAPTERS.filter((c) => c.art).map((c) => C.art[c.art])]
  .map((a) => `<a href="${a.url}" target="_blank" rel="noopener"><em>${a.title}</em>, ${a.artist}</a> (${a.museum})`).join(" · ");
