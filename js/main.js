// =========================================================
// main.js: small helpers. No frameworks, no build step.
// =========================================================

// Add a layer name here when you create a new layer file, so it shows in the ?remix panel.
const LAYERS = {
  type:   ["y2k"],
  color:  ["y2k"],
  layout: ["y2k"],
  fx:     ["sparkles", "grain", "marquee", "reveal"],
};

const root = document.documentElement;
const hasFx = (name) => (root.dataset.fx || "").split(/\s+/).includes(name);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Footer year
document.querySelectorAll("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));

// FX: reveal on scroll
const revealObserver = new IntersectionObserver(
  (entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("is-visible"); revealObserver.unobserve(e.target); }
  }),
  { threshold: 0.15 }
);
document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));

// FX: sparkle cursor trail
let lastSpark = 0;
window.addEventListener("pointermove", (e) => {
  if (!hasFx("sparkles") || reducedMotion || e.pointerType !== "mouse") return;
  const now = performance.now();
  if (now - lastSpark < 45) return;
  lastSpark = now;
  const s = document.createElement("span");
  s.className = "fx-spark";
  s.textContent = Math.random() > 0.5 ? "✦" : "✧";
  s.style.left = e.clientX + "px";
  s.style.top = e.clientY + "px";
  document.body.appendChild(s);
  s.addEventListener("animationend", () => s.remove());
});

// Remix panel: open the site with ?remix to try combos live.
// It prints the attributes to paste into index.html when you like a combo.
if (new URLSearchParams(location.search).has("remix")) {
  const panel = document.createElement("div");
  panel.className = "remix";
  const select = (key) => `
    <label>${key}
      <select data-key="${key}">
        ${LAYERS[key].map((v) => `<option ${root.dataset[key] === v ? "selected" : ""}>${v}</option>`).join("")}
        <option value="" ${root.dataset[key] ? "" : "selected"}>(none)</option>
      </select>
    </label>`;
  const fxBoxes = LAYERS.fx.map((v) =>
    `<label style="display:flex;gap:.4rem"><input type="checkbox" value="${v}" ${hasFx(v) ? "checked" : ""}>${v}</label>`
  ).join("");
  panel.innerHTML = `<strong>Remix</strong>${select("type")}${select("color")}${select("layout")}<span>fx</span>${fxBoxes}<code></code>`;
  document.body.appendChild(panel);

  const code = panel.querySelector("code");
  const print = () => {
    code.textContent = ["type", "color", "layout", "fx"]
      .map((k) => `data-${k}="${root.dataset[k] || ""}"`).join(" ");
  };
  panel.querySelectorAll("select").forEach((sel) =>
    sel.addEventListener("change", () => { root.dataset[sel.dataset.key] = sel.value; print(); })
  );
  panel.querySelectorAll("input[type=checkbox]").forEach((box) =>
    box.addEventListener("change", () => {
      root.dataset.fx = [...panel.querySelectorAll("input:checked")].map((b) => b.value).join(" ");
      print();
    })
  );
  print();
}
