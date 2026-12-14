// ============================================================
// SPROUT — round 2 mascot. An original little glow-in-the-dark
// figure: round head, small soft body, stubby limbs, and a
// two-leaf sprout on top. Colours come from CSS custom props:
//   --glow (light green), --glow-deep, --leaf
//
//   el.innerHTML = sproutSVG();             // the main character
//   sproutSVG({ body: "#ffd6a8", leaf: "#7cc46a" }) // a friend
// ============================================================

let uid = 0;
export function sproutSVG({ body, deep, leaf, eyes = true, cls = "" } = {}) {
  const id = "sp" + uid++;
  const b = body || "var(--glow, #c9ffcf)";
  const d = deep || "var(--glow-deep, #6fe08a)";
  const l = leaf || "var(--leaf, #5fd16f)";
  return `
<svg class="sprout ${cls}" viewBox="0 0 60 90" aria-hidden="true">
  <defs>
    <radialGradient id="${id}h" cx="40%" cy="35%" r="70%">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".95"/>
      <stop offset=".5" stop-color="${b}"/>
      <stop offset="1" stop-color="${d}"/>
    </radialGradient>
  </defs>
  <ellipse class="sprout__shadow" cx="30" cy="87" rx="13" ry="2.6" fill="rgba(0,0,0,.25)"/>
  <g class="sprout__all">
    <!-- sprout -->
    <g class="sprout__leaves">
      <path d="M30 17 C30 12 30 9 30 6" stroke="${l}" stroke-width="2" stroke-linecap="round" fill="none"/>
      <path d="M30 8 C24 2 16 4 15 8 C20 11 26 11 30 8 Z" fill="${l}"/>
      <path d="M30 7 C35 0 44 1 46 5 C41 9 34 10 30 7 Z" fill="${l}"/>
    </g>
    <!-- legs -->
    <g class="sprout__leg sprout__leg--l"><rect x="22" y="70" width="7" height="14" rx="3.5" fill="url(#${id}h)"/></g>
    <g class="sprout__leg sprout__leg--r"><rect x="31" y="70" width="7" height="14" rx="3.5" fill="url(#${id}h)"/></g>
    <!-- arms -->
    <g class="sprout__arm sprout__arm--l"><rect x="12" y="47" width="6.5" height="17" rx="3.25" fill="url(#${id}h)" transform="rotate(14 15 48)"/></g>
    <g class="sprout__arm sprout__arm--r"><rect x="41.5" y="47" width="6.5" height="17" rx="3.25" fill="url(#${id}h)" transform="rotate(-14 45 48)"/></g>
    <!-- body -->
    <path d="M19 52 C19 44 24 41 30 41 C36 41 41 44 41 52 L41 66 C41 73 36 76 30 76 C24 76 19 73 19 66 Z" fill="url(#${id}h)"/>
    <!-- head -->
    <circle cx="30" cy="30" r="15.5" fill="url(#${id}h)"/>
    ${eyes ? `<g class="sprout__eyes"><ellipse cx="25" cy="31" rx="1.7" ry="2.2" fill="#1d3a26" opacity=".85"/><ellipse cx="35" cy="31" rx="1.7" ry="2.2" fill="#1d3a26" opacity=".85"/></g>` : ""}
    <ellipse cx="24" cy="24" rx="3.5" ry="5" fill="#fff" opacity=".45" transform="rotate(25 24 24)"/>
  </g>
</svg>`;
}

/** A tiny speech line under/over the mascot. */
export function whisper(host, text, ms = 2600) {
  let b = host.querySelector(".whisper");
  if (!b) {
    b = document.createElement("div");
    b.className = "whisper";
    host.appendChild(b);
  }
  b.textContent = text;
  b.classList.add("is-on");
  clearTimeout(b._t);
  if (ms) b._t = setTimeout(() => b.classList.remove("is-on"), ms);
}
