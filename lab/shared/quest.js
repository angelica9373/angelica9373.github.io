// ============================================================
// QUEST — the game-feel layer shared by both prototypes:
// quest log, XP + levels, "+XP" pops, sparkles on every click,
// toasts and the "explored everything" achievement.
//
//   const quest = new Quest("map", [{id, quest}, ...]);
//   quest.complete("village", x, y);   // ticks the log, +50 XP
//   quest.xp(10, x, y);                // just a pop
// Progress is saved in localStorage, per prototype.
// ============================================================

const LEVELS = [
  [0, "Wanderer"], [100, "Pathfinder"], [220, "Adventurer"], [360, "Guildmate"], [520, "Legend"],
];

export class Quest {
  constructor(key, quests, { onAllDone, peek = false } = {}) {
    this.peek = peek;
    this.key = "angelica-quest-" + key;
    this.quests = quests;
    this.onAllDone = onAllDone;
    const saved = JSON.parse(localStorage.getItem(this.key) || "{}");
    this.done = new Set(saved.done || []);
    this.points = saved.points || 0;
    this.seen = new Set(saved.seen || []);
    this._buildLog();
    this._render();
    document.addEventListener("pointerdown", (e) => {
      if (e.target.closest("input, textarea")) return;
      sparkle(e.clientX, e.clientY, 6);
    });
  }

  _save() {
    localStorage.setItem(this.key, JSON.stringify({ done: [...this.done], points: this.points, seen: [...this.seen] }));
  }

  level() {
    let i = 0;
    for (let k = 0; k < LEVELS.length; k++) if (this.points >= LEVELS[k][0]) i = k;
    const cur = LEVELS[i][0], next = LEVELS[i + 1] ? LEVELS[i + 1][0] : cur + 200;
    return { n: i + 1, title: LEVELS[i][1], pct: Math.min(1, (this.points - cur) / (next - cur)) };
  }

  _buildLog() {
    const log = document.createElement("aside");
    log.className = "quest-log";
    log.setAttribute("aria-label", "Quest log");
    log.innerHTML = `
      <button class="quest-log__toggle" aria-expanded="true">
        <span class="quest-log__title">📜 <span class="quest-log__word">Quest Log</span></span>
        <span class="quest-log__count"></span>
      </button>
      <div class="quest-log__body">
        <div class="quest-log__level"><span class="quest-log__lv"></span><span class="quest-log__xp"></span></div>
        <div class="quest-log__bar"><i></i></div>
        <ul class="quest-log__list"></ul>
        <button class="quest-log__reset" type="button">Reset quest</button>
      </div>`;
    document.body.appendChild(log);
    this.log = log;
    const toggle = log.querySelector(".quest-log__toggle");
    toggle.addEventListener("click", () => {
      const open = log.classList.toggle("is-collapsed");
      toggle.setAttribute("aria-expanded", String(!open));
    });
    if (innerWidth < 700 || this.peek) { log.classList.add("is-collapsed"); toggle.setAttribute("aria-expanded", "false"); }
    toggle.addEventListener("click", () => { this.pinned = !log.classList.contains("is-collapsed"); });
    log.querySelector(".quest-log__reset").addEventListener("click", () => {
      localStorage.removeItem(this.key);
      location.reload();
    });
  }

  _render() {
    const list = this.log.querySelector(".quest-log__list");
    list.innerHTML = this.quests
      .map((q) => `<li data-id="${q.id}" class="${this.done.has(q.id) ? "is-done" : ""}">
        <span class="quest-log__check" aria-hidden="true">${this.done.has(q.id) ? "✔" : ""}</span>
        <span>${q.quest}</span></li>`)
      .join("");
    this.log.querySelector(".quest-log__count").textContent = `${this.done.size}/${this.quests.length}`;
    const lv = this.level();
    this.log.querySelector(".quest-log__lv").textContent = `Lv ${lv.n} · ${lv.title}`;
    this.log.querySelector(".quest-log__xp").textContent = `${this.points} XP`;
    this.log.querySelector(".quest-log__bar i").style.width = lv.pct * 100 + "%";
  }

  /** Fire `fn(id)` when a quest row is clicked (e.g. walk there). */
  onPick(fn) {
    this.log.querySelector(".quest-log__list").addEventListener("click", (e) => {
      const li = e.target.closest("li");
      if (li) fn(li.dataset.id);
    });
  }

  xp(amount, x, y) {
    const before = this.level().n;
    this.points += amount;
    this._save();
    this._render();
    if (x != null) pop(`+${amount} XP`, x, y);
    const after = this.level();
    if (after.n > before) toast(`⭐ Level up! You are now a ${after.title}`, "level");
  }

  /** XP only the first time `id` happens (e.g. each lily pad). */
  once(id, amount, x, y) {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    this.xp(amount, x, y);
    return true;
  }

  isDone(id) { return this.done.has(id); }

  complete(id, x = innerWidth / 2, y = innerHeight / 2) {
    if (this.done.has(id)) return false;
    const q = this.quests.find((q) => q.id === id);
    if (!q) return false;
    this.done.add(id);
    this.xp(50, x, y);
    sparkle(x, y, 22);
    toast(`Quest updated: ${q.quest} ✔`);
    if (this.peek && !this.pinned && innerWidth >= 700) { // pop the log open for a moment
      this.log.classList.remove("is-collapsed");
      clearTimeout(this._peekT);
      this._peekT = setTimeout(() => { if (!this.pinned) this.log.classList.add("is-collapsed"); }, 2800);
    }
    const li = this.log.querySelector(`li[data-id="${id}"]`);
    if (li) li.classList.add("just-done");
    if (this.done.size === this.quests.length) {
      setTimeout(() => {
        toast("🏆 Achievement unlocked: Cartographer. You explored every corner!", "achievement", 5200);
        bubbles();
        this.onAllDone && this.onAllDone();
      }, 900);
    }
    return true;
  }
}

// ---------- little effects (exported so pages can use them directly) ----------

export function pop(text, x, y, cls = "") {
  const el = document.createElement("div");
  el.className = "xp-pop " + cls;
  el.textContent = text;
  el.style.left = x + "px";
  el.style.top = y + "px";
  document.body.appendChild(el);
  el.addEventListener("animationend", () => el.remove());
}

export function sparkle(x, y, n = 8) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) n = Math.min(n, 3);
  for (let i = 0; i < n; i++) {
    const s = document.createElement("i");
    s.className = "spark";
    const a = Math.random() * Math.PI * 2, d = 18 + Math.random() * (n > 10 ? 70 : 34);
    s.style.left = x + "px";
    s.style.top = y + "px";
    s.style.setProperty("--dx", Math.cos(a) * d + "px");
    s.style.setProperty("--dy", Math.sin(a) * d + "px");
    s.style.setProperty("--s", (0.5 + Math.random() * 0.9).toFixed(2));
    s.style.animationDelay = Math.random() * 80 + "ms";
    document.body.appendChild(s);
    s.addEventListener("animationend", () => s.remove());
  }
}

let toastHost;
export function toast(text, kind = "", ms = 3200) {
  if (!toastHost) {
    toastHost = document.createElement("div");
    toastHost.className = "toasts";
    toastHost.setAttribute("role", "status");
    toastHost.setAttribute("aria-live", "polite");
    document.body.appendChild(toastHost);
  }
  const t = document.createElement("div");
  t.className = "toast " + (kind ? "toast--" + kind : "");
  t.textContent = text;
  toastHost.appendChild(t);
  setTimeout(() => { t.classList.add("is-out"); setTimeout(() => t.remove(), 500); }, ms);
}

export function bubbles(n = 40) {
  for (let i = 0; i < n; i++) {
    const b = document.createElement("i");
    b.className = "bubble";
    b.style.left = Math.random() * 100 + "vw";
    b.style.setProperty("--size", 6 + Math.random() * 22 + "px");
    b.style.animationDuration = 2.5 + Math.random() * 3 + "s";
    b.style.animationDelay = Math.random() * 1.2 + "s";
    document.body.appendChild(b);
    b.addEventListener("animationend", () => b.remove());
  }
}

/** Painting credits dialog. */
export function creditsDialog(art, base) {
  const d = document.createElement("dialog");
  d.className = "parchment-dialog credits";
  d.innerHTML = `
    <h2>Paintings in this world</h2>
    <p class="muted">All public domain, from museum Open Access collections.</p>
    <ul>${Object.values(art)
      .map((a) => `<li><img src="${base}${a.file}" alt="" loading="lazy"><span><a href="${a.url}" target="_blank" rel="noopener"><em>${a.title}</em></a><br>${a.artist}, ${a.date}<br><small>${a.museum}</small></span></li>`)
      .join("")}</ul>
    <form method="dialog"><button class="btn">Close</button></form>`;
  document.body.appendChild(d);
  return d;
}
