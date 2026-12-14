// ============================================================
// SECTIONS (round 2) — refined templates, no emoji, no XP.
// Each prototype supplies its own chapter names; the bodies
// come from ../../shared/content.js.
// ============================================================
import * as C from "../../shared/content.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

export function chapterHead(num, kicker, title) {
  return `<header class="ch-head">
    <span class="ch-num">${num}</span>
    <p class="ch-kicker">${kicker}</p>
    <h2 class="ch-title">${title}</h2>
    <span class="ch-rule" aria-hidden="true"></span>
  </header>`;
}

export const body = {
  about: () => `
    <div class="about-grid">
      <div>
        <p class="lead">${esc(C.about)}</p>
        <h3 class="mini">Skills</h3>
        <ul class="tags">${C.skills.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      </div>
      <div class="about-life">
        <h3 class="mini">Outside the spreadsheet</h3>
        <div data-vignettes></div>
      </div>
    </div>`,

  experience: () => `
    <ol class="chronicle">${C.experience
      .map((e) => `<li><span class="chronicle__date">${e.date}</span><span class="chronicle__role">${esc(e.role)}</span><span class="chronicle__org">${esc(e.org)}</span></li>`)
      .join("")}</ol>`,

  projects: () => `<p class="lead narrow">Four works hang in the gallery. Select one to read its placard.</p><div data-gallery></div>`,

  tools: () => `<p class="lead narrow">The instruments I reach for. Touch one and watch the water.</p>
    <ul class="instruments">${C.tools.map((t) => `<li><button type="button">${esc(t)}</button></li>`).join("")}</ul>`,

  faq: () => `<div class="oracle">${C.faq
    .map((f, i) => `<details><summary><span class="oracle__n">${["i", "ii", "iii"][i]}</span>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`)
    .join("")}</div>`,

  contact: () => `
    <p class="lead narrow">Whether it's a role, a project or a good game recommendation, I'd love to hear from you.</p>
    <div class="contact-row">
      <a class="cta" href="mailto:${C.EMAIL}">Write to me</a>
      <a class="cta cta--ghost" href="${C.LINKEDIN}" target="_blank" rel="noopener">LinkedIn</a>
      <a class="cta cta--ghost" href="../../../assets/resume.pdf" target="_blank" rel="noopener">Résumé</a>
    </div>
    <p class="bottle-hint">Or find the message in the bottle.</p>`,
};
