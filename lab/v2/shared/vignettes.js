// ============================================================
// VIGNETTES — one frame, many little worlds. The About section's
// "what I like to do" window cycles through scenes with a ripple
// wipe. Add a scene: push { title, caption, svg } into SCENES.
// ============================================================
import { sproutSVG } from "./mascot.js";

// place a character inside a scene: x,y = feet position, h = height
const char = (x, y, h, opts = {}) =>
  sproutSVG(opts).replace('<svg class="sprout ', `<svg x="${x - h / 3}" y="${y - h}" width="${(h * 2) / 3}" height="${h}" class="sprout `);
const FRIEND_A = { body: "#ffe1c4", deep: "#f0a46c", leaf: "#7cc46a" };
const FRIEND_B = { body: "#e6dcff", deep: "#a58cf0", leaf: "#6cc4a8" };

export const SCENES = [
  {
    title: "By the sea",
    caption: "Salt air, sunsets and the sound of waves.",
    svg: `<svg viewBox="0 0 400 260">
      <defs><linearGradient id="vs1" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffb38a"/><stop offset=".55" stop-color="#ffd9a0"/><stop offset="1" stop-color="#ffe9c2"/></linearGradient>
      <linearGradient id="vs1w" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#4fb3c4"/><stop offset="1" stop-color="#2a7f9c"/></linearGradient></defs>
      <rect width="400" height="260" fill="url(#vs1)"/>
      <circle cx="290" cy="118" r="34" fill="#fff1c9"/><circle cx="290" cy="118" r="52" fill="#fff1c9" opacity=".25"/>
      <rect y="128" width="400" height="70" fill="url(#vs1w)"/>
      <g class="v-waves" stroke="#e9fbff" stroke-width="2" fill="none" opacity=".75" stroke-linecap="round">
        <path d="M20 150 q12 -6 24 0 t24 0"/><path d="M150 164 q12 -6 24 0 t24 0"/><path d="M270 146 q12 -6 24 0 t24 0"/><path d="M320 178 q12 -6 24 0 t24 0"/>
      </g>
      <path d="M0 196 Q200 176 400 198 V260 H0 Z" fill="#f3d39a"/>
      <path d="M0 200 Q100 190 200 194" stroke="#fff" stroke-width="3" fill="none" opacity=".6" class="v-foam"/>
      <path d="M96 236 L120 150" stroke="#8a5a34" stroke-width="3"/>
      <path d="M70 160 Q120 116 170 152 Z" fill="#ff7a8a"/><path d="M95 156 Q120 122 145 154" fill="#fff" opacity=".5"/>
      <rect x="150" y="226" width="54" height="10" rx="3" fill="#6fc3d8"/>
      ${char(210, 236, 48)}${char(250, 238, 42, FRIEND_A)}
    </svg>`,
  },
  {
    title: "At my desk",
    caption: "Late nights, a warm lamp and a good dataset.",
    svg: `<svg viewBox="0 0 400 260">
      <rect width="400" height="260" fill="#2a2440"/>
      <rect x="40" y="30" width="120" height="96" rx="6" fill="#1a2350"/><path d="M100 30 V126 M40 78 H160" stroke="#3a3060" stroke-width="4"/>
      <circle cx="132" cy="54" r="10" fill="#fff3c4"/>${[[60, 44], [80, 100], [140, 96], [60, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="#fff"/>`).join("")}
      <path d="M300 60 L330 40 L345 68" stroke="#caa86a" stroke-width="3" fill="none"/><path d="M318 68 Q345 58 360 76 Z" fill="#ffd27a"/>
      <ellipse cx="340" cy="90" rx="60" ry="40" fill="#ffd27a" opacity=".12"/>
      <rect y="190" width="400" height="70" fill="#5b3d2e"/><rect y="186" width="400" height="8" fill="#7a523c"/>
      <rect x="170" y="118" width="120" height="72" rx="6" fill="#1b1f2b"/><rect x="176" y="124" width="108" height="58" rx="3" fill="#10202a"/>
      <g class="v-chart"><path d="M184 170 L204 160 L224 164 L244 146 L264 150 L276 136" stroke="#8dffa8" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      ${[194, 214, 234, 254, 274].map((x, i) => `<rect x="${x - 4}" y="${176 - [10, 16, 12, 24, 30][i]}" width="8" height="${[10, 16, 12, 24, 30][i]}" fill="#8dffa8" opacity=".3"/>`).join("")}</g>
      <path d="M160 190 H300 L290 196 H170 Z" fill="#2b3040"/>
      <rect x="320" y="160" width="26" height="28" rx="4" fill="#c97a4f"/><path d="M333 160 C325 140 312 138 310 130 M333 160 C340 140 352 136 356 128 M333 160 V132" stroke="#5fd16f" stroke-width="3" fill="none"/>
      <rect x="70" y="168" width="20" height="20" rx="4" fill="#fff" opacity=".9"/><path d="M90 174 h6 v8 h-6" stroke="#fff" stroke-width="2" fill="none" opacity=".9"/>
      <path d="M76 162 q4 -8 0 -14 M84 162 q4 -8 0 -14" stroke="#fff" stroke-width="1.5" fill="none" opacity=".5" class="v-steam"/>
      ${char(120, 190, 52)}
    </svg>`,
  },
  {
    title: "Coffee with friends",
    caption: "The best insights come up over a latte.",
    svg: `<svg viewBox="0 0 400 260">
      <rect width="400" height="260" fill="#f1e3cf"/>
      <rect y="0" width="400" height="150" fill="#e7cfae"/>
      <path d="M0 22 Q100 48 200 22 T400 22" stroke="#6b4a32" stroke-width="1.5" fill="none"/>
      ${[30, 80, 130, 180, 230, 280, 330, 380].map((x, i) => `<circle cx="${x}" cy="${22 + Math.sin(i * 1.6) * 10 + 6}" r="5" fill="#ffd27a" class="v-bulb" style="animation-delay:${i * 0.3}s"/>`).join("")}
      <rect x="250" y="56" width="110" height="70" rx="4" fill="#3f6b55"/><text x="305" y="84" text-anchor="middle" font-family="Georgia" font-size="13" fill="#f1e3cf">today</text><text x="305" y="104" text-anchor="middle" font-family="Georgia" font-size="11" fill="#f1e3cf">oat latte · 5</text>
      <rect y="196" width="400" height="64" fill="#b98a5e"/>
      <ellipse cx="200" cy="200" rx="120" ry="14" fill="#7a523c"/><rect x="194" y="204" width="12" height="50" fill="#5b3d2e"/>
      ${char(120, 214, 50, FRIEND_A)}${char(200, 210, 54)}${char(282, 214, 50, FRIEND_B)}
      ${[[160, 190], [240, 190]].map(([x, y]) => `<rect x="${x - 8}" y="${y - 12}" width="16" height="14" rx="3" fill="#fff"/><path d="M${x - 3} ${y - 16} q3 -6 0 -12 M${x + 3} ${y - 16} q3 -6 0 -12" stroke="#a08060" stroke-width="1.3" fill="none" class="v-steam"/>`).join("")}
    </svg>`,
  },
  {
    title: "Questing after dark",
    caption: "Third-person fantasy RPGs, always.",
    svg: `<svg viewBox="0 0 400 260">
      <rect width="400" height="260" fill="#151a2e"/>
      <rect x="100" y="30" width="200" height="118" rx="6" fill="#0c0f1a"/>
      <defs><linearGradient id="vs4" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#4b6cb7"/><stop offset="1" stop-color="#f2a3c0"/></linearGradient></defs>
      <rect x="106" y="36" width="188" height="106" fill="url(#vs4)"/>
      <path d="M106 120 L150 80 L180 104 L222 66 L262 100 L294 86 V142 H106 Z" fill="#2c3a68"/>
      <path d="M210 92 V70 h4 v-6 h4 v6 h4 v-6 h4 v6 h4 V92 Z" fill="#1c2448"/><rect x="218" y="78" width="4" height="6" fill="#ffd27a" class="v-bulb"/>
      <path d="M106 142 Q200 118 294 142 Z" fill="#3fae8c"/>
      <ellipse cx="200" cy="90" rx="130" ry="80" fill="#8aa6ff" opacity=".08"/>
      <rect x="40" y="186" width="320" height="56" rx="18" fill="#6b4fa0"/><rect x="60" y="170" width="280" height="30" rx="12" fill="#7d60b4"/>
      ${char(200, 206, 56)}
      <rect x="186" y="176" width="28" height="14" rx="7" fill="#2b2b3a"/><circle cx="193" cy="183" r="2" fill="#8dffa8"/><circle cx="207" cy="183" r="2" fill="#ff8da1"/>
      ${char(140, 206, 46, FRIEND_B)}
    </svg>`,
  },
];

export function mountVignettes(host, { interval = 4200 } = {}) {
  host.classList.add("vignettes");
  host.innerHTML = `
    <div class="vignettes__frame">
      ${SCENES.map((s, i) => `<figure class="vignettes__scene${i === 0 ? " is-on" : ""}" aria-hidden="${i !== 0}">${s.svg}</figure>`).join("")}
    </div>
    <div class="vignettes__meta">
      <div class="vignettes__text" aria-live="polite"><strong>${SCENES[0].title}</strong><span>${SCENES[0].caption}</span></div>
      <div class="vignettes__dots" role="tablist" aria-label="Scenes">
        ${SCENES.map((s, i) => `<button type="button" role="tab" aria-selected="${i === 0}" aria-label="${s.title}" class="${i === 0 ? "is-on" : ""}"></button>`).join("")}
      </div>
    </div>`;
  const scenes = [...host.querySelectorAll(".vignettes__scene")];
  const dots = [...host.querySelectorAll(".vignettes__dots button")];
  const text = host.querySelector(".vignettes__text");
  let cur = 0, timer, paused = false;

  function show(i, origin) {
    if (i === cur) return;
    const prev = scenes[cur];
    const next = scenes[i];
    const fr = host.querySelector(".vignettes__frame").getBoundingClientRect();
    const ox = origin ? origin.x - fr.left : fr.width / 2, oy = origin ? origin.y - fr.top : fr.height * 0.7;
    next.style.setProperty("--ox", ox + "px");
    next.style.setProperty("--oy", oy + "px");
    prev.classList.remove("is-top"); prev.classList.add("is-under");
    next.classList.add("is-on", "is-top");
    next.setAttribute("aria-hidden", "false");
    setTimeout(() => { prev.classList.remove("is-on", "is-under"); prev.setAttribute("aria-hidden", "true"); }, 1000);
    dots.forEach((d, k) => { d.classList.toggle("is-on", k === i); d.setAttribute("aria-selected", String(k === i)); });
    text.innerHTML = `<strong>${SCENES[i].title}</strong><span>${SCENES[i].caption}</span>`;
    text.classList.remove("is-in"); void text.offsetWidth; text.classList.add("is-in");
    cur = i;
    host.dispatchEvent(new CustomEvent("scene", { detail: i }));
  }
  const tick = () => { if (!paused) show((cur + 1) % scenes.length); };
  const start = () => { clearInterval(timer); timer = setInterval(tick, interval); };
  dots.forEach((d, i) => d.addEventListener("click", (e) => { show(i, { x: e.clientX, y: e.clientY }); start(); }));
  host.querySelector(".vignettes__frame").addEventListener("click", (e) => { show((cur + 1) % scenes.length, { x: e.clientX, y: e.clientY }); start(); });
  host.addEventListener("pointerenter", () => (paused = true));
  host.addEventListener("pointerleave", () => (paused = false));
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) start();
  return { show };
}
