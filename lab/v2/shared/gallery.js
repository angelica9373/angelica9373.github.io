// ============================================================
// GALLERY — projects hang as framed works on a museum wall.
// Click a frame: it lifts off the wall and a placard with the
// full context slides in. Esc or click outside to hang it back.
//
//   mountGallery(host, { onView: (i) => ... })
// To use your own images, put them in lab/shared/art/ and set
// IMAGES[i] to the file path (keep the order of content.js projects).
// ============================================================
import { projects } from "../../shared/content.js";
import { ART } from "./project-art.js";

export const IMAGES = [null, null, null, null]; // e.g. ["../../shared/art/tuffy.jpg", ...]

const ROMAN = ["I", "II", "III", "IV"];
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const artFor = (i, suffix) => (IMAGES[i] ? `<img src="${IMAGES[i]}" alt="">` : ART[i](`pa${i}${suffix}`));

export function mountGallery(host, { onView } = {}) {
  host.classList.add("gallery");
  host.innerHTML = `
    <div class="gallery__wall">
      ${projects.map((p, i) => `
        <figure class="gallery__piece" style="--tilt:${[-0.6, 0.4, -0.3, 0.7][i]}deg">
          <span class="gallery__light" aria-hidden="true"></span>
          <button class="gallery__frame" type="button" data-i="${i}" aria-label="View ${esc(p.title)}">${artFor(i, "w")}</button>
          <figcaption class="gallery__plaque">
            <span class="gallery__no">No. ${ROMAN[i]}</span>
            <strong>${esc(p.title)}</strong>
            <em>${esc(p.tag)}</em>
          </figcaption>
        </figure>`).join("")}
    </div>`;

  const dlg = document.createElement("dialog");
  dlg.className = "viewer";
  dlg.innerHTML = `
    <div class="viewer__inner">
      <div class="viewer__art"></div>
      <article class="viewer__card">
        <p class="viewer__no"></p>
        <h3 class="viewer__title"></h3>
        <p class="viewer__relic"></p>
        <p class="viewer__text"></p>
        <dl class="viewer__stats"></dl>
        <div class="viewer__actions">
          <a class="viewer__link" target="_blank" rel="noopener">Read the full case study</a>
          <button class="viewer__close" type="button">Hang it back <kbd>Esc</kbd></button>
        </div>
        <nav class="viewer__nav"><button type="button" data-d="-1" aria-label="Previous work">←</button><button type="button" data-d="1" aria-label="Next work">→</button></nav>
      </article>
    </div>`;
  document.body.appendChild(dlg);
  let cur = 0;

  function fill(i) {
    cur = (i + projects.length) % projects.length;
    const p = projects[cur];
    dlg.querySelector(".viewer__art").innerHTML = artFor(cur, "v");
    dlg.querySelector(".viewer__no").textContent = `No. ${ROMAN[cur]} · ${p.tag}`;
    dlg.querySelector(".viewer__title").textContent = p.title;
    dlg.querySelector(".viewer__relic").textContent = `“${p.relic}”`;
    dlg.querySelector(".viewer__text").textContent = p.text;
    dlg.querySelector(".viewer__stats").innerHTML = p.stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");
    dlg.querySelector(".viewer__link").href = p.url;
    dlg.classList.remove("is-in"); void dlg.offsetWidth; dlg.classList.add("is-in");
    onView && onView(cur);
  }

  host.querySelectorAll(".gallery__frame").forEach((b) => {
    b.addEventListener("click", () => {
      const r = b.getBoundingClientRect();
      dlg.style.setProperty("--fx", r.left + r.width / 2 - innerWidth / 2 + "px");
      dlg.style.setProperty("--fy", r.top + r.height / 2 - innerHeight / 2 + "px");
      fill(+b.dataset.i);
      dlg.showModal();
    });
  });
  dlg.querySelector(".viewer__close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.querySelectorAll(".viewer__nav button").forEach((b) => b.addEventListener("click", () => fill(cur + +b.dataset.d)));
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") fill(cur + 1);
    if (e.key === "ArrowLeft") fill(cur - 1);
  });
}
