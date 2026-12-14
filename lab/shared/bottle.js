// ============================================================
// BOTTLE — a message in a bottle bobbing on the water.
// Click it: the cork pops, a scroll unrolls, and your LinkedIn
// QR code is inside.
//
//   const bottle = createBottle({ base: "../shared/", onOpen });
//   someContainer.appendChild(bottle.el);
// ============================================================
import { LINKEDIN } from "./content.js";

export function createBottle({ base = "../shared/", onOpen } = {}) {
  const el = document.createElement("button");
  el.className = "bottle";
  el.type = "button";
  el.setAttribute("aria-label", "A message in a bottle. Click to uncork it.");
  el.innerHTML = `
    <svg viewBox="0 0 120 60" aria-hidden="true">
      <defs>
        <linearGradient id="glass" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#d9fff6" stop-opacity=".9"/>
          <stop offset=".5" stop-color="#6fc9b6" stop-opacity=".55"/>
          <stop offset="1" stop-color="#2f8a7b" stop-opacity=".8"/>
        </linearGradient>
      </defs>
      <path d="M12 18 Q8 30 12 42 L74 46 Q86 46 92 38 L104 35 L104 25 L92 22 Q86 14 74 14 Z" fill="url(#glass)" stroke="#e9fffa" stroke-opacity=".7" stroke-width="1.5"/>
      <rect x="30" y="22" width="34" height="16" rx="3" fill="#f3e3bf" transform="rotate(-4 47 30)"/>
      <path d="M34 27 H58 M34 31 H54 M34 35 H50" stroke="#9b7a4a" stroke-width="1.2" transform="rotate(-4 47 30)"/>
      <g class="bottle__cork"><rect x="103" y="24" width="12" height="12" rx="2.5" fill="#b07a43"/></g>
      <path d="M20 20 Q40 16 70 18" stroke="#fff" stroke-opacity=".7" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    </svg>
    <span class="bottle__hint">click me</span>`;

  const dlg = document.createElement("dialog");
  dlg.className = "scroll-dialog";
  dlg.setAttribute("aria-label", "Message in a bottle");
  dlg.innerHTML = `
    <div class="scroll">
      <div class="scroll__rod"></div>
      <div class="scroll__paper">
        <p class="scroll__eyebrow">A message, sealed long ago…</p>
        <h2>Let's connect, traveler</h2>
        <img class="scroll__qr" src="${base}linkedin-qr.svg" alt="QR code that opens Angelica Mora's LinkedIn profile" width="200" height="200">
        <p>Scan with your phone, or</p>
        <a class="btn btn--glow" href="${LINKEDIN}" target="_blank" rel="noopener">Open LinkedIn</a>
        <form method="dialog"><button class="scroll__close" aria-label="Roll the scroll back up">Roll it back up ✕</button></form>
      </div>
      <div class="scroll__rod"></div>
    </div>`;
  document.body.appendChild(dlg);

  el.addEventListener("click", (e) => {
    e.stopPropagation();
    el.classList.add("is-uncorked");
    setTimeout(() => {
      dlg.showModal();
      dlg.classList.remove("is-open");
      void dlg.offsetWidth;
      dlg.classList.add("is-open");
      onOpen && onOpen(e);
    }, 550);
  });
  dlg.addEventListener("close", () => setTimeout(() => el.classList.remove("is-uncorked"), 300));
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  return { el, dialog: dlg };
}
