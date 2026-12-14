// ============================================================
// MASCOT — an original little glowing water-drop sprite with an
// explorer satchel. Pure SVG + CSS, so you can restyle it in
// lab.css (look for "MASCOT"). Change the glow colour with the
// --sprite / --sprite-glow custom properties.
//
//   el.innerHTML = mascotSVG();
//   el.classList.add("is-walking")   // legs + arms swing
//   el.classList.add("is-happy")     // little hop
//   el.classList.toggle("is-left")   // face left
// ============================================================

export function mascotSVG() {
  return `
<svg class="sprite" viewBox="0 0 80 100" aria-hidden="true">
  <defs>
    <radialGradient id="spriteBody" cx="42%" cy="38%" r="70%">
      <stop offset="0" stop-color="#f2fffb"/>
      <stop offset=".45" stop-color="var(--sprite, #8ee8d6)"/>
      <stop offset="1" stop-color="var(--sprite-deep, #3fb3a3)"/>
    </radialGradient>
    <linearGradient id="spriteBag" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="#c98a4b"/><stop offset="1" stop-color="#8d5a2b"/>
    </linearGradient>
  </defs>
  <ellipse class="sprite__shadow" cx="40" cy="96" rx="18" ry="3.5" fill="rgba(0,0,0,.28)"/>
  <g class="sprite__bob">
    <g class="sprite__foot sprite__foot--l"><ellipse cx="31" cy="88" rx="6.5" ry="4.5" fill="var(--sprite-deep, #3fb3a3)"/></g>
    <g class="sprite__foot sprite__foot--r"><ellipse cx="49" cy="88" rx="6.5" ry="4.5" fill="var(--sprite-deep, #3fb3a3)"/></g>
    <g class="sprite__arm sprite__arm--l"><ellipse cx="17" cy="62" rx="5" ry="8" fill="var(--sprite, #8ee8d6)" transform="rotate(20 17 62)"/></g>
    <!-- body: a water drop with a little curl on top -->
    <path class="sprite__body" fill="url(#spriteBody)"
      d="M40 6 C44 18 66 36 66 60 C66 77 54 88 40 88 C26 88 14 77 14 60 C14 36 36 18 40 6 Z"/>
    <path d="M40 6 C43 3 48 4 49 8" fill="none" stroke="var(--sprite-deep, #3fb3a3)" stroke-width="2.4" stroke-linecap="round"/>
    <!-- shine -->
    <ellipse cx="29" cy="44" rx="5" ry="9" fill="#fff" opacity=".55" transform="rotate(25 29 44)"/>
    <!-- satchel strap + bag -->
    <path d="M58 72 Q64 58 60 42" fill="none" stroke="#7a4b22" stroke-width="3" stroke-linecap="round"/>
    <rect x="50" y="71" width="16" height="13" rx="3.5" fill="url(#spriteBag)"/>
    <rect x="50" y="71" width="16" height="5" rx="2.5" fill="#a96d36"/>
    <circle cx="58" cy="76" r="1.6" fill="#f4d27a"/>
    <!-- face -->
    <g class="sprite__face">
      <g class="sprite__eyes">
        <ellipse cx="33" cy="60" rx="3" ry="3.8" fill="#16343a"/>
        <ellipse cx="48" cy="60" rx="3" ry="3.8" fill="#16343a"/>
        <circle cx="34" cy="58.6" r="1" fill="#fff"/><circle cx="49" cy="58.6" r="1" fill="#fff"/>
      </g>
      <ellipse cx="27" cy="67" rx="4" ry="2.4" fill="#ff9fb2" opacity=".6"/>
      <ellipse cx="54" cy="67" rx="4" ry="2.4" fill="#ff9fb2" opacity=".6"/>
      <path class="sprite__mouth" d="M37 67 Q40.5 70.5 44 67" fill="none" stroke="#16343a" stroke-width="1.8" stroke-linecap="round"/>
    </g>
    <g class="sprite__arm sprite__arm--r"><ellipse cx="63" cy="60" rx="5" ry="8" fill="var(--sprite, #8ee8d6)" transform="rotate(-20 63 60)"/></g>
  </g>
</svg>`;
}

/** Speech bubble helper: say(el, "Hi!") */
export function say(host, text, ms = 2600) {
  let b = host.querySelector(".sprite-bubble");
  if (!b) {
    b = document.createElement("div");
    b.className = "sprite-bubble";
    host.appendChild(b);
  }
  b.textContent = text;
  b.classList.add("is-on");
  clearTimeout(b._t);
  if (ms) b._t = setTimeout(() => b.classList.remove("is-on"), ms);
  return b;
}
