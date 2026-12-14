// ============================================================
// MAP prototype — walk a little sprite around a painted world.
// Places come from ../shared/content.js (places[].mapX / mapY).
// ============================================================
import * as C from "../shared/content.js";
import { Water } from "../shared/water.js";
import { mascotSVG, say } from "../shared/mascot.js";
import { Quest, creditsDialog, sparkle, toast } from "../shared/quest.js";
import { sectionHTML, wireSection } from "../shared/sections.js";
import { createBottle } from "../shared/bottle.js";

const ART = "../shared/art/";
const SPEED = 280;              // world px per second
const WALK_MIN_Y = 0.6;         // the walkable ground: lower part of the painting
const WALK_MAX_Y = 0.97;
const START = { x: 0.27, y: 0.93 };       // the little path, bottom-left
const FALLS = { x: 0.61, y: 0.8 };        // waterfall splash point (ambient ripples)
const POOL = { x0: 0.5, x1: 0.76, y0: 0.84, y1: 0.97 };

const $ = (s) => document.querySelector(s);
const stage = $("#stage"), layer = $("#layer"), prompt = $("#prompt");
const zone = $("#zone"), zonePanel = $("#zonePanel");

// ---------- quest ----------
const quest = new Quest("map", [...C.places, ...C.bonusQuests], {
  onAllDone: () => say(hero.el, "We did it! ✨", 4000),
});
quest.onPick((id) => {
  const p = C.places.find((p) => p.id === id);
  if (p) walkTo(p.mapX * W, p.mapY * H, p);
  else if (id === "bottle") walkTo(markerOf("shore").x, markerOf("shore").y, C.places.find((p) => p.id === "shore"));
});

// ---------- world ----------
const water = new Water($("#world"), { cell: 6 });
let W = 1, H = 1, cam = { x: 0, y: 0 }, img;
const hero = { x: 0, y: 0, el: document.createElement("div"), target: null, enterOnArrive: null };
hero.el.className = "mascot";
hero.el.innerHTML = mascotSVG();
layer.appendChild(hero.el);

const markers = C.places.map((p) => {
  const b = document.createElement("button");
  b.className = "marker" + (quest.isDone(p.id) ? " is-done" : "");
  b.type = "button";
  b.innerHTML = `<span class="marker__orb" aria-hidden="true">${p.icon}</span><span class="marker__label">${p.name}<small>${p.section}</small></span>`;
  b.setAttribute("aria-label", `${p.name}, ${p.section}. Walk here and enter.`);
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    walkTo(p.mapX * W, p.mapY * H, p);
  });
  layer.appendChild(b);
  return { place: p, el: b };
});
const markerOf = (id) => {
  const p = C.places.find((p) => p.id === id);
  return { x: p.mapX * W, y: p.mapY * H };
};

function layout() {
  const vw = innerWidth, vh = innerHeight, A = img.width / img.height;
  const fx = W ? hero.x / W : START.x, fy = H ? hero.y / H : START.y;
  H = Math.max(vh * 1.25, (vw / A) * 1.1);
  W = H * A;
  water.resize(vw, vh);
  water.setWorld(W, H);
  layer.style.width = W + "px";
  layer.style.height = H + "px";
  hero.x = fx * W; hero.y = fy * H;
  markers.forEach((m) => { m.el.style.left = m.place.mapX * W + "px"; m.el.style.top = m.place.mapY * H + "px"; });
}

// ---------- input ----------
const keys = new Set();
addEventListener("keydown", (e) => {
  if (zone.classList.contains("is-open")) {
    if (e.key === "Escape") { e.preventDefault(); leaveZone(); }
    return;
  }
  if (document.querySelector("dialog[open]")) return;
  const k = e.key.toLowerCase();
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
    keys.add(k); hero.target = null; e.preventDefault();
  }
  if (k === "e" && near) enterZone(near.place);
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
addEventListener("blur", () => keys.clear());

const toWorld = (e) => ({ x: e.clientX + cam.x, y: e.clientY + cam.y });
water.bindPointer(stage, toWorld);
stage.addEventListener("pointerdown", (e) => {
  if (e.target.closest(".marker")) return;
  const p = toWorld(e);
  walkTo(p.x, p.y);
});

function walkTo(x, y, place = null) {
  hero.target = { x, y: clampY(y) };
  hero.enterOnArrive = place;
  const t = document.createElement("i");
  t.className = "target";
  t.style.left = x + "px"; t.style.top = clampY(y) + "px";
  layer.appendChild(t);
  t.addEventListener("animationend", () => t.remove());
}
const clampY = (y) => Math.min(WALK_MAX_Y * H, Math.max(WALK_MIN_Y * H, y));

// ---------- game loop ----------
let last = performance.now(), stepT = 0, fallsT = 0, near = null;
water.onFrame = (t) => {
  if (!img) return;
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (zone.classList.contains("is-open")) return;

  let dx = 0, dy = 0;
  if (keys.has("a") || keys.has("arrowleft")) dx -= 1;
  if (keys.has("d") || keys.has("arrowright")) dx += 1;
  if (keys.has("w") || keys.has("arrowup")) dy -= 1;
  if (keys.has("s") || keys.has("arrowdown")) dy += 1;
  if (!dx && !dy && hero.target) {
    const tx = hero.target.x - hero.x, ty = hero.target.y - hero.y, d = Math.hypot(tx, ty);
    if (d < 6) {
      hero.target = null;
      if (hero.enterOnArrive) { const p = hero.enterOnArrive; hero.enterOnArrive = null; enterZone(p); }
    } else { dx = tx / d; dy = ty / d; }
  }
  const moving = dx || dy;
  if (moving) {
    const len = Math.hypot(dx, dy);
    hero.x = Math.min(W * 0.98, Math.max(W * 0.02, hero.x + (dx / len) * SPEED * dt));
    hero.y = clampY(hero.y + (dy / len) * SPEED * dt);
    if (dx) hero.el.classList.toggle("is-left", dx < 0);
    stepT += dt;
    if (stepT > 0.14) { // little splashy footsteps
      stepT = 0;
      const inPool = hero.x > POOL.x0 * W && hero.x < POOL.x1 * W && hero.y > POOL.y0 * H;
      water.drop(hero.x, hero.y, inPool ? 22 : 9, inPool ? 1.2 : 0.25);
    }
  }
  hero.el.classList.toggle("is-walking", !!moving);
  hero.el.style.transform = `translate(${hero.x - 35}px, ${hero.y - 86}px)`;
  hero.el.style.zIndex = 4;

  // waterfall keeps the pool rippling
  fallsT += dt;
  if (fallsT > 0.18 && !water.reduced) {
    fallsT = 0;
    water.drop(FALLS.x * W + (Math.random() - 0.5) * 60, FALLS.y * H + Math.random() * 40, 12, 0.6);
    if (Math.random() < 0.15) water.drop((POOL.x0 + Math.random() * (POOL.x1 - POOL.x0)) * W, (POOL.y0 + Math.random() * 0.1) * H, 8, 0.5);
  }

  // camera follows the sprite
  const vw = innerWidth, vh = innerHeight;
  const cx = Math.min(W - vw, Math.max(0, hero.x - vw / 2));
  const cy = Math.min(H - vh, Math.max(0, hero.y - vh * 0.6));
  cam.x += (cx - cam.x) * Math.min(1, dt * 4);
  cam.y += (cy - cam.y) * Math.min(1, dt * 4);
  water.setCamera(cam.x, cam.y);
  layer.style.transform = `translate(${-cam.x}px, ${-cam.y}px)`;

  // nearest place → "Press E" prompt
  let best = null, bd = 120;
  for (const m of markers) {
    const d = Math.hypot(m.place.mapX * W - hero.x, m.place.mapY * H - hero.y);
    if (d < bd) { bd = d; best = m; }
  }
  if (best !== near) {
    markers.forEach((m) => m.el.classList.toggle("is-near", m === best));
    near = best;
    prompt.hidden = !near;
    if (near) {
      prompt.textContent = `Press E to enter ${near.place.name}`;
      say(hero.el, near.place.icon + " ooh!", 1200);
    }
  }
  if (near) {
    prompt.style.left = near.place.mapX * W - cam.x + "px";
    prompt.style.top = near.place.mapY * H - cam.y + 14 + "px";
  }
};
prompt.addEventListener("click", () => near && enterZone(near.place));

// ---------- zones ----------
const zoneWater = new Water($("#zoneWater"), { cell: 5 });
const zoneMascot = $("#zoneMascot");
zoneMascot.innerHTML = mascotSVG();
zoneWater.bindPointer(zone, (e) => ({ x: e.clientX, y: e.clientY }));
let bottle = null, current = null;

async function enterZone(place) {
  if (current) return;
  current = place;
  keys.clear(); hero.target = null;
  const art = C.art[place.art];
  zoneWater.resize(innerWidth, innerHeight);
  zoneWater.setWorld(innerWidth, innerHeight);
  await zoneWater.setImage(ART + art.file);
  zonePanel.innerHTML = sectionHTML(place.id);
  zonePanel.querySelector(".place-title").id = "zoneTitle";
  wireSection(zonePanel, quest, (x, y) => zoneWater.drop(x, y, 40, 3));
  $("#zoneCredit").innerHTML = `🖼️ <a href="${art.url}" target="_blank" rel="noopener"><em>${art.title}</em></a>, ${art.artist} (${art.date}) · ${art.museum}`;

  // the bottle washes up on the Far Shore
  $("#zoneBottle").innerHTML = "";
  if (place.id === "shore") {
    bottle = bottle || createBottle({
      base: "../shared/",
      onOpen: (e) => quest.complete("bottle", e.clientX || innerWidth / 2, e.clientY || innerHeight / 2),
    });
    $("#zoneBottle").appendChild(bottle.el);
    $("#zoneBottle").style.cssText = "left:30%;top:72%";
  }

  const sx = hero.x - cam.x, sy = hero.y - cam.y - 40;
  zone.style.setProperty("--px", sx + "px");
  zone.style.setProperty("--py", sy + "px");
  zone.hidden = false;
  void zone.offsetWidth;
  zone.classList.add("is-open");
  prompt.hidden = true;
  setTimeout(() => {
    zonePanel.focus({ preventScroll: true });
    zoneWater.drop(innerWidth * 0.2, innerHeight * 0.8, 60, 4);
    const done = quest.complete(place.id, innerWidth * 0.18, innerHeight * 0.7);
    zoneMascot.classList.add("is-happy");
    say(zoneMascot, done ? `Welcome to ${place.name}!` : "Back again!", 2600);
    setTimeout(() => zoneMascot.classList.remove("is-happy"), 1100);
    markers.find((m) => m.place === place).el.classList.add("is-done");
  }, 650);
}

function leaveZone() {
  if (!current) return;
  zone.classList.remove("is-open");
  setTimeout(() => {
    zone.hidden = true;
    current = null;
    near = null;
    water.drop(hero.x, hero.y, 40, 3);
    sparkle(hero.x - cam.x, hero.y - cam.y - 40, 10);
  }, 900);
}
$("#zoneBack").addEventListener("click", leaveZone);

// ---------- dialogs ----------
const intro = $("#intro");
$("#introEyebrow").textContent = C.hero.eyebrow;
$("#introTitle").textContent = `Hey! I'm ${C.hero.name}`;
$("#introLede").textContent = C.hero.lede;
$("#helpBtn").addEventListener("click", () => intro.showModal());
intro.addEventListener("close", () => {
  hero.el.classList.add("is-happy");
  say(hero.el, "Let's go adventuring! ✨", 2600);
  setTimeout(() => hero.el.classList.remove("is-happy"), 1100);
  localStorage.setItem("angelica-quest-map-intro", "1");
});
const credits = creditsDialog(C.art, ART);
$("#creditsBtn").addEventListener("click", () => credits.showModal());

// ---------- boot ----------
img = await water.setImage(ART + C.art.home.file);
W = 0; H = 0;
layout();
hero.x = START.x * W; hero.y = START.y * H;
cam.x = Math.min(W - innerWidth, Math.max(0, hero.x - innerWidth / 2));
cam.y = Math.max(0, H - innerHeight);
addEventListener("resize", () => { layout(); if (current) { zoneWater.resize(innerWidth, innerHeight); zoneWater.setWorld(innerWidth, innerHeight); } });
if (!localStorage.getItem("angelica-quest-map-intro")) intro.showModal();
else setTimeout(() => say(hero.el, "Welcome back!", 2200), 400);
if (quest.done.size === 0) setTimeout(() => toast("Tip: click a glowing place and I'll walk you there"), 1500);
