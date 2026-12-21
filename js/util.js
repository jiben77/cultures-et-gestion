// Utilitaires communs : identifiants, nombres, dates, échappement HTML.
// Aucune dépendance au navigateur hors de crypto (disponible aussi dans Node 18+).

export function uuid() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  const b = new Uint8Array(16); crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map(x => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const nowISO = () => new Date().toISOString();

/** Arrondi « au plus proche, 0,5 vers le haut » (comme ARRONDI d'Excel), sans erreur binaire. */
export function roundHalfUp(x, d = 2) {
  if (x === null || x === undefined || !isFinite(x)) return null;
  const s = Math.sign(x) || 1, a = Math.abs(x);
  return s * Number(Math.round(Number(a + "e" + d)) + "e-" + d);
}

/** Lit un nombre saisi à la française : « 412,80 », « 1 250 », « 12,5 € ». Renvoie null si vide ou invalide. */
export function parseNum(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return isFinite(v) ? v : null;
  const s = String(v).replace(/[\s  €%]/g, "").replace(",", ".");
  if (s === "" || !/^-?\d*\.?\d+$/.test(s)) return null;
  return Number(s);
}

const nf = {};
export function fmt(x, dec = 2, opts = {}) {
  if (x === null || x === undefined || !isFinite(x)) return "–";
  const k = dec + "|" + (opts.min ?? dec);
  nf[k] ??= new Intl.NumberFormat("fr-FR", { minimumFractionDigits: opts.min ?? dec, maximumFractionDigits: dec });
  return nf[k].format(x);
}
export const fmtHa = x => fmt(x, 2) + " ha";
export const fmtEur = (x, dec = 2) => fmt(x, dec) + " €";

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---- Dates (chaînes « AAAA-MM-JJ », sans fuseau horaire) ----
export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function parseDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 ? d : null;
}
export function fmtDate(s, opts = { day: "2-digit", month: "2-digit", year: "numeric" }) {
  const d = parseDate(s);
  return d ? d.toLocaleDateString("fr-FR", { ...opts, timeZone: "UTC" }) : "–";
}
export function fmtDateTime(iso) {
  if (!iso) return "jamais";
  const d = new Date(iso);
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }) + " à " +
    d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}
export function daysBetween(isoA, isoB) { return Math.floor((new Date(isoB) - new Date(isoA)) / 86400000); }

export function debounce(fn, ms = 200) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

export function sortBy(arr, key) {
  const coll = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
  return [...arr].sort((a, b) => coll.compare(String(key(a) ?? ""), String(key(b) ?? "")));
}
