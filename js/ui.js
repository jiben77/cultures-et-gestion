// Composants d'interface réutilisables : icônes, feuilles de formulaire, confirmations, notifications.
import { esc, parseNum } from "./util.js";

const P = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
export const ICONS = {
  home: `<svg viewBox="0 0 24 24" ${P}><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/></svg>`,
  cal: `<svg viewBox="0 0 24 24" ${P}><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" ${P}><path d="M12 5v14M5 12h14"/></svg>`,
  parc: `<svg viewBox="0 0 24 24" ${P}><path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3z"/><path d="M9 4v13M15 7v13"/></svg>`,
  more: `<svg viewBox="0 0 24 24" ${P}><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>`,
  wheat: `<svg viewBox="0 0 24 24" ${P}><path d="M12 22V8"/><path d="M12 8c-3-1-4-3-4-6 3 1 4 3 4 6zM12 8c3-1 4-3 4-6-3 1-4 3-4 6zM12 13c-3-1-4-3-4-5 3 0 4 2 4 5zM12 13c3-1 4-3 4-5-3 0-4 2-4 5zM12 18c-3-1-4-3-4-5 3 0 4 2 4 5zM12 18c3-1 4-3 4-5-3 0-4 2-4 5z"/></svg>`,
  flag: `<svg viewBox="0 0 24 24" ${P}><path d="M5 21V4h11l-2 4 2 4H5"/></svg>`,
  farm: `<svg viewBox="0 0 24 24" ${P}><path d="M3 21V10l7-5 7 5v11"/><path d="M8 21v-6h4v6M17 13h4v8h-4"/></svg>`,
  save: `<svg viewBox="0 0 24 24" ${P}><path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/></svg>`,
  journal: `<svg viewBox="0 0 24 24" ${P}><path d="M5 3h11l3 3v15H5z"/><path d="M9 9h6M9 13h6M9 17h4"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" ${P}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  gear: `<svg viewBox="0 0 24 24" ${P}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>`,
  eur: `<svg viewBox="0 0 24 24" ${P}><path d="M17 6a7 7 0 100 12"/><path d="M4 10h10M4 14h10"/></svg>`,
  chart: `<svg viewBox="0 0 24 24" ${P}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>`,
  ha: `<svg viewBox="0 0 24 24" ${P}><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 12h18M12 3v18"/></svg>`,
  info: `<svg viewBox="0 0 24 24" ${P}><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>`,
  search: `<svg viewBox="0 0 24 24" ${P}><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>`,
  warn: `<svg viewBox="0 0 24 24" ${P}><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>`,
  share: `<svg viewBox="0 0 24 24" ${P}><path d="M12 3v13M7 8l5-5 5 5"/><path d="M5 12v8h14v-8"/></svg>`,
};

// ---------- Notification avec « Annuler » ----------
let toastTimer;
export function toast(msg, { action = null, label = "Annuler", ms = 5000 } = {}) {
  document.querySelector(".toast")?.remove(); clearTimeout(toastTimer);
  const el = document.createElement("div");
  el.className = "toast"; el.setAttribute("role", "status");
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(label)}</button>` : ""}`;
  if (action) el.querySelector("button").onclick = () => { el.remove(); action(); };
  document.body.append(el);
  toastTimer = setTimeout(() => el.remove(), ms);
}

// ---------- Feuille (panneau qui monte du bas) ----------
export function sheet({ title, body, actions = [], onClose = null, wide = false }) {
  const ov = document.createElement("div");
  ov.className = "overlay";
  ov.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header><h2>${esc(title)}</h2><button type="button" data-close>Fermer</button></header>
    <div class="body">${body}</div>
    ${actions.length ? `<footer>${actions.map((a, i) => `<button type="button" class="btn block ${a.cls || ""}" data-act="${i}">${esc(a.label)}</button>`).join("")}</footer>` : ""}
  </div>`;
  const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); onClose?.(); };
  const onKey = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  ov.addEventListener("click", async e => {
    if (e.target === ov || e.target.closest("[data-close]")) return close();
    const b = e.target.closest("[data-act]");
    if (b) { const a = actions[+b.dataset.act]; b.disabled = true; try { const r = await a.run?.(ov); if (r !== false) close(); } finally { b.disabled = false; } }
  });
  document.body.append(ov);
  const first = ov.querySelector("input:not([type=hidden]),select,textarea");
  if (first && matchMedia("(min-width: 700px)").matches) first.focus();
  return { el: ov, close };
}

export function confirmBox(title, text, { ok = "Confirmer", danger = false } = {}) {
  return new Promise(res => {
    let answered = false;
    sheet({
      title, body: `<p style="margin:0">${text}</p>`,
      actions: [{ label: ok, cls: danger ? "danger" : "", run: () => { answered = true; res(true); } }, { label: "Annuler", cls: "ghost" }],
      onClose: () => { if (!answered) res(false); },
    });
  });
}

// ---------- Champs de formulaire ----------
export function field({ name, label, value = "", type = "text", required = false, help = "", suffix = "", options = null, attrs = "", placeholder = "" }) {
  const id = "f_" + name;
  let input;
  if (options) {
    input = `<select id="${id}" name="${name}" ${attrs}>${options.map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(value ?? "") ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>`;
  } else if (type === "textarea") {
    input = `<textarea id="${id}" name="${name}" placeholder="${esc(placeholder)}" ${attrs}>${esc(value)}</textarea>`;
  } else {
    const t = type === "decimal" ? `type="text" inputmode="decimal" autocomplete="off"` : type === "int" ? `type="text" inputmode="numeric" autocomplete="off"` : `type="${type}"`;
    const v = type === "decimal" && typeof value === "number" ? String(value).replace(".", ",") : value ?? "";
    input = `<input id="${id}" name="${name}" ${t} value="${esc(v)}" placeholder="${esc(placeholder)}" ${attrs}>`;
    if (suffix) input = `<div class="suffix">${input}<span>${esc(suffix)}</span></div>`;
  }
  return `<div class="field" data-field="${name}"><label for="${id}">${esc(label)}${required ? ' <span class="req">*</span>' : ""}</label>${input}${help ? `<div class="help">${help}</div>` : ""}</div>`;
}

/** Lit un formulaire. rules: { name: { required, decimal, min, max, label } } → { values, ok } et affiche les erreurs. */
export function readForm(root, rules = {}) {
  const values = {}; let ok = true;
  root.querySelectorAll(".field .err").forEach(e => e.remove());
  root.querySelectorAll(".field.invalid").forEach(e => e.classList.remove("invalid"));
  root.querySelectorAll("[name]").forEach(el => { values[el.name] = el.type === "checkbox" ? el.checked : el.value.trim(); });
  for (const [name, r] of Object.entries(rules)) {
    let v = values[name], err = null;
    if (r.decimal || r.int) {
      if (v === "" || v == null) v = null;
      else { const n = parseNum(v); if (n === null || (r.int && !Number.isInteger(n))) err = r.int ? "Entrez un nombre entier." : "Entrez un nombre, par exemple 12,5."; else v = n; }
      if (!err && v !== null && r.min !== undefined && v < r.min) err = `La valeur doit être au moins ${String(r.min).replace(".", ",")}.`;
      if (!err && v !== null && r.max !== undefined && v > r.max) err = `La valeur doit être au plus ${String(r.max).replace(".", ",")}.`;
    }
    if (!err && r.required && (v === "" || v === null)) err = "Ce champ est obligatoire.";
    if (!err && r.check) err = r.check(v, values);
    values[name] = v;
    if (err) {
      ok = false;
      const f = root.querySelector(`[data-field="${name}"]`);
      if (f) { f.classList.add("invalid"); f.insertAdjacentHTML("beforeend", `<div class="err">${esc(err)}</div>`); }
    }
  }
  if (!ok) root.querySelector(".field.invalid")?.scrollIntoView({ block: "center", behavior: "smooth" });
  return { values, ok };
}

export function swatches(name, colors, value) {
  return `<div class="field" data-field="${name}"><label>Couleur</label><input type="hidden" name="${name}" value="${esc(value)}">
    <div class="swatches">${colors.map(c => `<button type="button" data-swatch="${c}" class="${c === value ? "on" : ""}" style="background:${c}" aria-label="Couleur ${c}"></button>`).join("")}</div></div>`;
}
export function bindSwatches(root) {
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-swatch]"); if (!b) return;
    const box = b.closest(".field"); box.querySelector("input").value = b.dataset.swatch;
    box.querySelectorAll("[data-swatch]").forEach(x => x.classList.toggle("on", x === b));
  });
}
