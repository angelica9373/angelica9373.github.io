// ============================================================
// SECTIONS — turns content.js into HTML for each place.
// Like a Liquid include: one template per place, used by both
// prototypes. wireSection() adds the click feedback.
// ============================================================
import * as C from "./content.js";
import { pop, sparkle } from "./quest.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

export function sectionHTML(id) {
  const place = C.places.find((p) => p.id === id);
  const head = place
    ? `<p class="place-eyebrow">${place.icon} ${place.section}</p><h2 class="place-title">${place.name}</h2>`
    : "";

  switch (id) {
    case "village":
      return `${head}
        <p>${esc(C.about)}</p>
        <h3 class="subhead">Skills in my satchel</h3>
        <ul class="chips">${C.skills.map((s) => `<li tabindex="0">${esc(s)}</li>`).join("")}</ul>
        <p style="margin-top:1.2rem"><a class="btn" href="${C.RESUME}" target="_blank" rel="noopener">📜 Read my resume</a></p>`;
    case "guild":
      return `${head}
        <p class="muted">The guild's record of every quest I've taken on.</p>
        <ol class="timeline">${C.experience
          .map((e) => `<li><span class="date">${e.date}</span><strong>${esc(e.role)}</strong><span>${esc(e.org)}</span></li>`)
          .join("")}</ol>`;
    case "ruins":
      return `${head}
        <p class="muted">Four relics lie in the ruins. Click one to study it.</p>
        <div class="relics">${C.projects
          .map((p, i) => `<button class="relic" type="button" data-relic="${i}" aria-expanded="false">
            <span class="relic__tag">${esc(p.tag)}</span>
            <div class="relic__name">${esc(p.title)}</div>
            <div class="relic__sub">${esc(p.relic)}</div>
            <div class="relic__more">
              <p>${esc(p.text)}</p>
              <dl class="stats">${p.stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
              <a href="${p.url}" target="_blank" rel="noopener">See full breakdown →</a>
            </div></button>`)
          .join("")}</div>`;
    case "pond":
      return `${head}
        <p class="muted">Every lily pad is a tool I use. Tap them to skip a stone.</p>
        <div class="pads">${C.tools
          .map((t, i) => `<button class="pad" type="button" style="--rot:${(i * 37) % 30 - 15}deg;animation-delay:${-i * 0.6}s">${esc(t)}</button>`)
          .join("")}</div>`;
    case "oracle":
      return `${head}
        <p class="muted">The oracle answers three questions.</p>
        <div class="faq">${C.faq
          .map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`)
          .join("")}</div>`;
    case "shore":
      return `${head}
        <p>You made it to the edge of the world. Something is bobbing in the waves… or you can just send a raven.</p>
        <p style="display:flex;gap:.6rem;flex-wrap:wrap">
          <a class="btn" href="mailto:${C.EMAIL}">✉️ Email me</a>
          <a class="btn btn--glow" href="${C.LINKEDIN}" target="_blank" rel="noopener">LinkedIn</a>
        </p>`;
    default:
      return "";
  }
}

/** Adds click feedback inside a rendered section. `quest` is a Quest instance. */
export function wireSection(root, quest, onSplash) {
  root.querySelectorAll(".relic").forEach((r) => {
    r.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      const open = r.classList.toggle("is-open");
      r.setAttribute("aria-expanded", String(open));
      if (open) quest.once("relic-" + r.dataset.relic, 15, e.clientX, e.clientY);
    });
  });
  root.querySelectorAll(".chips li").forEach((c) => {
    c.addEventListener("click", (e) => quest.once("skill-" + c.textContent, 5, e.clientX, e.clientY));
  });
  root.querySelectorAll(".pad").forEach((p) => {
    p.addEventListener("click", (e) => {
      p.classList.remove("is-hit"); void p.offsetWidth; p.classList.add("is-hit");
      onSplash && onSplash(e.clientX, e.clientY);
      if (!quest.once("pad-" + p.textContent, 5, e.clientX, e.clientY)) pop("splash!", e.clientX, e.clientY, "xp-pop--soft");
    });
  });
  root.querySelectorAll(".faq details").forEach((d, i) => {
    d.addEventListener("toggle", () => {
      if (!d.open) return;
      const r = d.querySelector("summary").getBoundingClientRect();
      sparkle(r.left + 14, r.top + r.height / 2, 10);
      quest.once("faq-" + i, 10, r.left + 40, r.top);
    });
  });
}
