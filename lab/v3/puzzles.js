// ============================================================
// PUZZLES — two optional bonus games in the Puzzle Grotto.
// Nothing on the site is locked behind them.
//
//  1) "Sort the catch": a Connections-style grouping game.
//     Find the three groups of four. Four lives.
//  2) "How deep can you go?": a rare-answer dive. Name tools and
//     skills I use; rarer answers take you deeper. Three misses.
//
//   mountSort(hostEl, { onWin, onSolveGroup })
//   mountDive(hostEl, { onDepth, onBadge })
// Edit the GROUPS and ANSWERS lists to change the puzzles.
// ============================================================

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------------- 1) Sort the catch ----------------
export const GROUPS = [
  { name: "Code & query", items: ["SQL", "Python", "R", "NLP"], tone: "a" },
  { name: "Dashboards & storytelling", items: ["Tableau", "Power BI", "Data Storytelling", "Excel"], tone: "b" },
  { name: "Planning & operations", items: ["SAP", "Forecast Pro", "Notion", "Glide"], tone: "c" },
];

export function mountSort(host, { onWin, onSolveGroup, onMiss } = {}) {
  let tiles, picked, solved, lives, over;
  host.innerHTML = `
    <div class="sort">
      <div class="sort__solved"></div>
      <div class="sort__grid" role="group" aria-label="Tiles"></div>
      <div class="sort__foot">
        <span class="sort__lives" aria-label="Lives left"></span>
        <span class="sort__msg" role="status" aria-live="polite"></span>
      </div>
      <div class="sort__actions">
        <button type="button" class="pz-btn pz-btn--ghost" data-act="shuffle">Shuffle</button>
        <button type="button" class="pz-btn pz-btn--ghost" data-act="clear">Deselect</button>
        <button type="button" class="pz-btn" data-act="submit" disabled>Submit</button>
      </div>
    </div>`;
  const grid = host.querySelector(".sort__grid"), solvedEl = host.querySelector(".sort__solved");
  const livesEl = host.querySelector(".sort__lives"), msg = host.querySelector(".sort__msg");
  const submit = host.querySelector('[data-act="submit"]');

  function reset() {
    tiles = shuffle(GROUPS.flatMap((g) => g.items));
    picked = new Set(); solved = []; lives = 4; over = false;
    solvedEl.innerHTML = ""; msg.textContent = "Pick four that belong together.";
    render();
  }
  function render() {
    grid.innerHTML = tiles.map((t) => `<button type="button" class="sort__tile${picked.has(t) ? " is-picked" : ""}" aria-pressed="${picked.has(t)}" ${over ? "disabled" : ""}>${esc(t)}</button>`).join("");
    livesEl.innerHTML = "Lives " + Array.from({ length: 4 }, (_, i) => `<i class="${i < lives ? "is-on" : ""}"></i>`).join("");
    submit.disabled = picked.size !== 4 || over;
  }
  function band(g) {
    const d = document.createElement("div");
    d.className = `sort__band sort__band--${g.tone}`;
    d.innerHTML = `<strong>${esc(g.name)}</strong><span>${g.items.map(esc).join(" · ")}</span>`;
    solvedEl.appendChild(d);
  }
  grid.addEventListener("click", (e) => {
    const b = e.target.closest(".sort__tile");
    if (!b || over) return;
    const t = b.textContent;
    if (picked.has(t)) picked.delete(t);
    else if (picked.size < 4) picked.add(t);
    render();
  });
  host.querySelector(".sort__actions").addEventListener("click", (e) => {
    const act = e.target.closest("button")?.dataset.act;
    if (!act || over) return;
    if (act === "shuffle") { tiles = shuffle(tiles); render(); }
    if (act === "clear") { picked.clear(); render(); }
    if (act === "submit") check();
  });
  function check() {
    const sel = [...picked];
    const hit = GROUPS.find((g) => !solved.includes(g) && sel.every((s) => g.items.includes(s)));
    if (hit) {
      solved.push(hit); band(hit);
      tiles = tiles.filter((t) => !hit.items.includes(t));
      picked.clear();
      msg.textContent = solved.length === GROUPS.length ? "All sorted. Nicely done." : "Got one!";
      onSolveGroup && onSolveGroup(hit, solved.length);
      if (solved.length === GROUPS.length) { over = true; finish(true); }
      render();
      return;
    }
    const best = Math.max(...GROUPS.filter((g) => !solved.includes(g)).map((g) => sel.filter((s) => g.items.includes(s)).length));
    lives--;
    msg.textContent = best === 3 ? "One away…" : "Not quite.";
    grid.querySelectorAll(".is-picked").forEach((el) => { el.classList.remove("is-shake"); void el.offsetWidth; el.classList.add("is-shake"); });
    onMiss && onMiss(best === 3);
    if (lives <= 0) {
      over = true;
      GROUPS.filter((g) => !solved.includes(g)).forEach(band);
      tiles = [];
      msg.textContent = "Out of lives. Here's how they sort.";
      finish(false);
    }
    setTimeout(render, 420);
  }
  function finish(won) {
    host.querySelector(".sort__actions").hidden = true;
    again.hidden = false;
    if (won) onWin && onWin();
  }
  const again = document.createElement("button");
  again.type = "button"; again.className = "pz-btn pz-btn--ghost sort__again"; again.textContent = "Play again"; again.hidden = true;
  again.addEventListener("click", () => { again.hidden = true; host.querySelector(".sort__actions").hidden = false; reset(); });
  host.querySelector(".sort").appendChild(again);
  reset();
}

// ---------------- 2) How deep can you go? ----------------
// depth = how rare the answer is (metres). Aliases are what people might type.
export const ANSWERS = [
  { name: "Excel", depth: 40, alias: ["excel", "advanced excel", "ms excel", "microsoft excel", "spreadsheets", "spreadsheet"] },
  { name: "SQL", depth: 60, alias: ["sql", "mysql", "postgres", "postgresql", "tsql", "t-sql", "sql server"] },
  { name: "Python", depth: 80, alias: ["python", "pandas", "py"] },
  { name: "Tableau", depth: 100, alias: ["tableau"] },
  { name: "Power BI", depth: 100, alias: ["power bi", "powerbi", "pbi", "dax"] },
  { name: "R", depth: 140, alias: ["r", "rstudio", "r studio", "r language"] },
  { name: "Data Storytelling", depth: 180, alias: ["data storytelling", "storytelling", "data story", "data stories"] },
  { name: "Machine Learning", depth: 200, alias: ["machine learning", "ml", "machine learning fundamentals"] },
  { name: "SAP", depth: 260, alias: ["sap", "sap erp", "sap s4", "s4hana"] },
  { name: "Notion", depth: 300, alias: ["notion"] },
  { name: "NLP", depth: 320, alias: ["nlp", "natural language processing", "sentiment", "sentiment analysis", "nlp for market sentiment"] },
  { name: "Forecast Pro", depth: 420, alias: ["forecast pro", "forecastpro", "forecasting pro"] },
  { name: "Glide", depth: 480, alias: ["glide", "glide apps", "glideapps"] },
];
export const BADGE_DEPTH = 600;
const MAX_DEPTH = ANSWERS.reduce((s, a) => s + a.depth, 0);

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function lev(a, b) {
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
  {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); // swapped letters
  }
  return d[m][n];
}
export function matchAnswer(raw) {
  const q = norm(raw);
  if (!q) return null;
  const tight = q.replace(/ /g, "");
  for (const a of ANSWERS) if (a.alias.some((x) => norm(x) === q || norm(x).replace(/ /g, "") === tight)) return a;
  if (q.length < 4) return null;
  let best = null, bestD = 99;
  for (const a of ANSWERS) for (const x of a.alias) {
    const nx = norm(x);
    if (nx.length < 4) continue;
    const dd = lev(q, nx);
    if (dd < bestD) { bestD = dd; best = a; }
  }
  return bestD <= (q.length >= 8 ? 2 : 1) ? best : null;
}

export function mountDive(host, { onDepth, onBadge, onFind, onMiss } = {}) {
  let found, misses, over, depth, badged;
  host.innerHTML = `
    <div class="dive">
      <div class="dive__meter" aria-hidden="true">
        <div class="dive__fill"></div>
        <div class="dive__badge-line" style="--at:${(BADGE_DEPTH / MAX_DEPTH) * 100}%"><span>${BADGE_DEPTH} m</span></div>
        <div class="dive__diver"></div>
      </div>
      <div class="dive__main">
        <div class="dive__readout"><span class="dive__m">0</span><small> m</small></div>
        <form class="dive__form" autocomplete="off">
          <label class="sr-only" for="diveInput">Name a tool or skill Angelica uses</label>
          <input id="diveInput" class="dive__input" type="text" placeholder="Name a tool or skill I use…" maxlength="40">
          <button class="pz-btn" type="submit">Dive</button>
        </form>
        <div class="dive__foot">
          <span class="dive__misses" aria-label="Misses"></span>
          <span class="dive__msg" role="status" aria-live="polite">Common answers keep you shallow. Rare ones take you deep.</span>
        </div>
        <ol class="dive__log"></ol>
        <button type="button" class="pz-link dive__giveup">Surface and reveal all</button>
      </div>
    </div>`;
  const input = host.querySelector(".dive__input"), msg = host.querySelector(".dive__msg"), log = host.querySelector(".dive__log");
  const mEl = host.querySelector(".dive__m"), fill = host.querySelector(".dive__fill"), diver = host.querySelector(".dive__diver");
  const missEl = host.querySelector(".dive__misses"), giveup = host.querySelector(".dive__giveup");

  function reset() {
    found = []; misses = 0; over = false; depth = 0; badged = false;
    log.innerHTML = ""; input.disabled = false; input.value = "";
    host.querySelector(".dive__form button").disabled = false;
    giveup.textContent = "Surface and reveal all";
    msg.textContent = "Common answers keep you shallow. Rare ones take you deep.";
    paint();
  }
  function paint() {
    const p = Math.min(1, depth / MAX_DEPTH) * 100;
    fill.style.height = p + "%"; diver.style.top = p + "%";
    missEl.innerHTML = "Misses " + Array.from({ length: 3 }, (_, i) => `<i class="${i < misses ? "is-on" : ""}"></i>`).join("");
  }
  function countTo(target) {
    const from = +mEl.textContent, t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 700), e = 1 - Math.pow(1 - k, 3);
      mEl.textContent = Math.round(from + (target - from) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function row(a, revealed = false) {
    const li = document.createElement("li");
    li.className = revealed ? "is-revealed" : "is-new";
    const rarity = a.depth >= 400 ? "Abyssal" : a.depth >= 250 ? "Rare" : a.depth >= 140 ? "Uncommon" : "Common";
    li.innerHTML = `<span>${esc(a.name)}</span><em>${rarity}</em><b>+${a.depth} m</b>`;
    log.prepend(li);
  }
  function end(text) {
    over = true; input.disabled = true;
    host.querySelector(".dive__form button").disabled = true;
    msg.textContent = text;
    ANSWERS.filter((a) => !found.includes(a)).sort((a, b) => a.depth - b.depth).forEach((a) => row(a, true));
    giveup.textContent = "Dive again";
  }
  host.querySelector(".dive__form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (over) return;
    const raw = input.value.trim();
    if (!raw) return;
    input.value = "";
    const a = matchAnswer(raw);
    if (a && found.includes(a)) { msg.textContent = `Already found ${a.name}.`; return; }
    if (a) {
      found.push(a); depth += a.depth; row(a); countTo(depth); paint();
      msg.textContent = a.depth >= 400 ? `${a.name}! That one's from the abyss.` : a.depth >= 250 ? `${a.name}, a rare find.` : `${a.name}. Keep going deeper.`;
      onFind && onFind(a, depth);
      onDepth && onDepth(depth);
      if (!badged && depth >= BADGE_DEPTH) { badged = true; onBadge && onBadge(depth); }
      if (found.length === ANSWERS.length) end(`You found every one. ${depth} m, the very bottom.`);
      return;
    }
    misses++; paint();
    host.querySelector(".dive__form").classList.remove("is-shake"); void host.offsetWidth;
    host.querySelector(".dive__form").classList.add("is-shake");
    onMiss && onMiss(raw);
    if (misses >= 3) end(`Three misses. You reached ${depth} m.`);
    else msg.textContent = `“${raw}” isn't in my kit. ${3 - misses} ${3 - misses === 1 ? "miss" : "misses"} left.`;
  });
  giveup.addEventListener("click", () => { if (over) reset(); else end(`You surfaced at ${depth} m. Here's everything that was down there.`); });
  reset();
}
