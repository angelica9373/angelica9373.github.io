// ============================================================
// PROJECT ART — illustrated placeholders for the gallery, one per
// project, drawn as gilded engravings in SVG. To use your own
// AI-generated images instead, set `image` on a project in
// GALLERY below (e.g. image: "../shared/art/tuffy.jpg").
// ============================================================

const defs = (id, wash) => `
<defs>
  <radialGradient id="${id}bg" cx="50%" cy="45%" r="75%">
    <stop offset="0" stop-color="${wash[0]}"/><stop offset="1" stop-color="${wash[1]}"/>
  </radialGradient>
  <linearGradient id="${id}gold" x1="0" x2="1" y1="0" y2="1">
    <stop offset="0" stop-color="#f6e2a8"/><stop offset=".5" stop-color="#d4a94f"/><stop offset="1" stop-color="#9a7430"/>
  </linearGradient>
  <filter id="${id}grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/>
    <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .18 0"/>
    <feComposite in2="SourceGraphic" operator="in"/>
  </filter>
  <filter id="${id}glow"><feGaussianBlur stdDeviation="6"/></filter>
</defs>`;

const frame = (id) => `<rect width="400" height="300" fill="url(#${id}bg)"/>`;
const grain = (id) => `<rect width="400" height="300" filter="url(#${id}grain)"/>`;
const G = (id) => `stroke="url(#${id}gold)" fill="none" stroke-linecap="round" stroke-linejoin="round"`;

export const ART = [
  // I. Tuffy IT Solutions: a grand hotel and a constellation calendar
  (id = "pa0") => `<svg viewBox="0 0 400 300" class="project-art">${defs(id, ["#2b3a52", "#0e1420"])}${frame(id)}
    <g opacity=".5">${Array.from({ length: 24 }, (_, i) => `<circle cx="${60 + (i % 6) * 56}" cy="${34 + Math.floor(i / 6) * 22}" r="${i % 5 === 2 ? 3 : 1.4}" fill="#f6e2a8"/>`).join("")}</g>
    <path d="M60 34 H340 M60 56 H340 M60 78 H340 M60 100 H340" ${G(id)} stroke-width=".6" opacity=".35"/>
    <circle cx="172" cy="56" r="9" fill="none" stroke="#9ee6ff" stroke-width="1.5" opacity=".9"/>
    <g ${G(id)} stroke-width="2">
      <path d="M70 270 V150 L200 112 L330 150 V270"/>
      <path d="M58 270 H342"/>
      <path d="M200 112 V96 M192 96 H208"/>
      ${[100, 140, 180, 220, 260, 300].map((x) => `<path d="M${x - 11} 250 V200 Q${x} 186 ${x + 11} 200 V250"/>`).join("")}
      <path d="M182 270 V226 Q200 206 218 226 V270"/>
      <path d="M90 168 H310" stroke-width="1"/>
    </g>
    <g filter="url(#${id}glow)" opacity=".7">${[100, 180, 260].map((x) => `<rect x="${x - 9}" y="205" width="18" height="40" fill="#ffd27a"/>`).join("")}</g>
    ${grain(id)}</svg>`,

  // II. Campus Threadz: a clothing rack whose columns are stacked databases
  (id = "pa1") => `<svg viewBox="0 0 400 300" class="project-art">${defs(id, ["#4a2f3a", "#170d12"])}${frame(id)}
    <g ${G(id)} stroke-width="2">
      ${[90, 310].map((x) => `
        <ellipse cx="${x}" cy="92" rx="26" ry="9"/>
        <path d="M${x - 26} 92 V250 M${x + 26} 92 V250"/>
        <path d="M${x - 26} 145 Q${x} 156 ${x + 26} 145 M${x - 26} 198 Q${x} 209 ${x + 26} 198"/>
        <path d="M${x - 26} 250 Q${x} 261 ${x + 26} 250"/>`).join("")}
      <path d="M116 100 H284"/>
      ${[140, 172, 204, 236, 266].map((x, i) => `
        <path d="M${x} 100 q-6 -8 0 -12 q6 4 0 12"/>
        <path d="M${x} 112 L${x - 18} 126 H${x + 18} Z"/>
        <path d="M${x - 16} 126 L${x - 14} ${190 + (i % 2) * 18} H${x + 14} L${x + 16} 126"/>`).join("")}
      <path d="M50 272 H350"/>
    </g>
    <g fill="#f3b5c5" opacity=".25">${[140, 204, 266].map((x) => `<path d="M${x - 16} 126 L${x - 14} 200 H${x + 14} L${x + 16} 126 Z"/>`).join("")}</g>
    ${grain(id)}</svg>`,

  // III. Vendor Risk & Compliance: a watchtower lens sweeping over properties
  (id = "pa2") => `<svg viewBox="0 0 400 300" class="project-art">${defs(id, ["#20403c", "#0a1514"])}${frame(id)}
    <path d="M118 98 L400 40 L400 175 Z" fill="#fff3c4" opacity=".12"/>
    <path d="M118 98 L400 40" ${G(id)} stroke-width=".8" opacity=".5"/>
    <g ${G(id)} stroke-width="2">
      <path d="M96 270 L106 118 H130 L140 270"/>
      <path d="M100 118 H136 L128 92 H108 Z"/>
      <circle cx="118" cy="104" r="5"/>
      <path d="M40 270 Q200 222 360 270"/>
      ${[[220, 236], [272, 228], [324, 240]].map(([x, y]) => `<path d="M${x - 18} ${y + 22} V${y} L${x} ${y - 16} L${x + 18} ${y} V${y + 22}"/>`).join("")}
      <path d="M250 74 q24 -8 48 0 v26 q0 22 -24 32 q-24 -10 -24 -32 Z"/>
      <path d="M262 100 l9 9 l16 -18"/>
    </g>
    <g filter="url(#${id}glow)"><circle cx="118" cy="104" r="8" fill="#fff3c4" opacity=".9"/></g>
    ${grain(id)}</svg>`,

  // IV. Predicting CKD: a decision tree that is literally a tree
  (id = "pa3") => `<svg viewBox="0 0 400 300" class="project-art">${defs(id, ["#2f3d24", "#0e130a"])}${frame(id)}
    <g ${G(id)} stroke-width="2">
      <path d="M200 272 V196"/>
      <path d="M200 196 L132 146 M200 196 L268 146"/>
      <path d="M132 146 L92 98 M132 146 L168 98 M268 146 L232 98 M268 146 L308 98"/>
      <path d="M150 272 Q200 262 250 272"/>
      ${[[200, 196], [132, 146], [268, 146]].map(([x, y]) => `<rect x="${x - 9}" y="${y - 9}" width="18" height="18" rx="4" transform="rotate(45 ${x} ${y})"/>`).join("")}
    </g>
    ${[[92, 98, "#9fe29a"], [168, 98, "#f2a7a0"], [232, 98, "#9fe29a"], [308, 98, "#9fe29a"]].map(([x, y, c]) => `
      <g><path d="M${x} ${y - 30} c-16 -2 -22 14 -14 24 c6 8 4 14 0 20 c8 6 26 0 28 -16 c2 -14 -2 -26 -14 -28 Z" fill="${c}" opacity=".55"/>
      <path d="M${x} ${y - 30} c-16 -2 -22 14 -14 24 c6 8 4 14 0 20 c8 6 26 0 28 -16 c2 -14 -2 -26 -14 -28 Z" ${G(id)} stroke-width="1.5"/></g>`).join("")}
    ${grain(id)}</svg>`,
];
