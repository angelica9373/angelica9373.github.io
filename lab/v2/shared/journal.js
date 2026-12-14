// ============================================================
// JOURNAL — the modern quest log. A slim bar that's always there:
// progress line, "Résumé" and "LinkedIn" so a busy visitor can
// skip the whole adventure. Click "Journal" to see the chapters.
//
//   const journal = new Journal("painterly", entries, { onPick });
//   journal.discover("gallery");
// ============================================================
import { LINKEDIN, RESUME } from "../../shared/content.js";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

export class Journal {
  constructor(key, entries, { onPick, resume = "../../../assets/resume.pdf", onComplete } = {}) {
    this.key = "angelica-journal-" + key;
    this.entries = entries; // [{ id, title, sub }]
    this.onComplete = onComplete;
    this.found = new Set(JSON.parse(localStorage.getItem(this.key) || "[]"));

    const el = document.createElement("aside");
    el.className = "journal";
    el.setAttribute("aria-label", "Journal");
    el.innerHTML = `
      <div class="journal__bar">
        <button class="journal__toggle" type="button" aria-expanded="false">
          <span class="journal__label">Journal</span>
          <span class="journal__count"></span>
        </button>
        <a class="journal__cta" href="${resume}" target="_blank" rel="noopener">Résumé</a>
        <a class="journal__cta journal__cta--ghost" href="${LINKEDIN}" target="_blank" rel="noopener" aria-label="LinkedIn">in</a>
      </div>
      <div class="journal__line"><i></i></div>
      <div class="journal__panel" hidden>
        <p class="journal__hint">Short on time? The résumé above has everything.</p>
        <ol class="journal__list"></ol>
        <button class="journal__reset" type="button">Start over</button>
      </div>`;
    document.body.appendChild(el);
    this.el = el;

    const toggle = el.querySelector(".journal__toggle"), panel = el.querySelector(".journal__panel");
    toggle.addEventListener("click", () => {
      const open = panel.hidden;
      panel.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      el.classList.toggle("is-open", open);
    });
    el.querySelector(".journal__list").addEventListener("click", (e) => {
      const li = e.target.closest("li");
      if (li && onPick) onPick(li.dataset.id);
    });
    el.querySelector(".journal__reset").addEventListener("click", () => {
      localStorage.removeItem(this.key);
      location.reload();
    });
    this.render();
  }

  render() {
    const n = this.entries.length, k = this.entries.filter((e) => this.found.has(e.id)).length;
    this.el.querySelector(".journal__count").textContent = `${k} / ${n}`;
    this.el.querySelector(".journal__line i").style.width = (k / n) * 100 + "%";
    this.el.querySelector(".journal__list").innerHTML = this.entries
      .map((e, i) => `<li data-id="${e.id}" class="${this.found.has(e.id) ? "is-found" : ""}" tabindex="0">
          <span class="journal__num">${ROMAN[i] || i + 1}</span>
          <span class="journal__entry"><strong>${e.title}</strong><small>${this.found.has(e.id) ? e.sub : "Undiscovered"}</small></span>
        </li>`)
      .join("");
  }

  has(id) { return this.found.has(id); }

  discover(id) {
    if (this.found.has(id)) return false;
    const e = this.entries.find((e) => e.id === id);
    if (!e) return false;
    this.found.add(id);
    localStorage.setItem(this.key, JSON.stringify([...this.found]));
    this.render();
    this.el.classList.remove("is-pulse"); void this.el.offsetWidth; this.el.classList.add("is-pulse");
    notice(`Journal · ${e.title}`, e.sub);
    if (this.found.size === this.entries.length) {
      setTimeout(() => {
        notice("Every chapter discovered", "Thank you for exploring. The résumé is always one click away.", 5200);
        this.onComplete && this.onComplete();
      }, 1200);
    }
    return true;
  }
}

let host;
/** Discreet notification, bottom-left. */
export function notice(title, sub = "", ms = 3400) {
  if (!host) {
    host = document.createElement("div");
    host.className = "notices";
    host.setAttribute("role", "status");
    host.setAttribute("aria-live", "polite");
    document.body.appendChild(host);
  }
  const n = document.createElement("div");
  n.className = "notice";
  n.innerHTML = `<strong>${title}</strong>${sub ? `<span>${sub}</span>` : ""}`;
  host.appendChild(n);
  setTimeout(() => { n.classList.add("is-out"); setTimeout(() => n.remove(), 600); }, ms);
}

/** Subtle click feedback: a thin ring that expands and fades. */
export function ringFeedback(color = "rgba(190,255,190,.8)") {
  addEventListener("pointerdown", (e) => {
    const r = document.createElement("i");
    r.className = "ring";
    r.style.left = e.clientX + "px";
    r.style.top = e.clientY + "px";
    r.style.borderColor = color;
    document.body.appendChild(r);
    r.addEventListener("animationend", () => r.remove());
  });
}
