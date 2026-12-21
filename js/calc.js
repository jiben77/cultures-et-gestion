// Bibliothèque de calculs agricoles de CULTURES & GESTION.
// Fonctions pures, sans accès aux données ni à l'écran : faciles à tester et à vérifier.
// Conventions : surfaces en hectares (ha), masses en tonnes (t), 1 t = 10 quintaux (q),
// montants en euros. Toute valeur impossible à calculer renvoie null (affichée « – »).
// Ces résultats sont des indicateurs de gestion ; ils ne remplacent ni la comptabilité ni un conseiller.

import { roundHalfUp as r } from "./util.js";

const num = v => (typeof v === "number" && isFinite(v) ? v : null);
const pos = v => (num(v) !== null && v > 0 ? v : null);

// ---------- Unités ----------
export const tToQ = t => (num(t) === null ? null : t * 10);
export const qToT = q => (num(q) === null ? null : q / 10);

// ---------- Surfaces ----------
/** Somme des surfaces (lignes sans surface valide ignorées), arrondie au centiare (0,01 ha). */
export function sumSurfaces(list) {
  return r(list.reduce((s, x) => s + (num(x) ?? 0), 0), 2);
}
/** Surfaces par culture : [{cropId, surface}] → { cropId: ha } */
export function surfacesByCrop(rows) {
  const out = {};
  for (const x of rows) if (x.cropId && num(x.surface) !== null) out[x.cropId] = r((out[x.cropId] ?? 0) + x.surface, 2);
  return out;
}
/** Part d'une surface dans le total, en % (1 décimale). */
export const share = (part, total) => (pos(total) && num(part) !== null ? r((part / total) * 100, 1) : null);

// ---------- Interventions ----------
/** Quantité totale = dose par ha × surface travaillée (dans l'unité de la dose). */
export function totalQuantity(dosePerHa, surface) {
  return num(dosePerHa) !== null && num(surface) !== null ? r(dosePerHa * surface, 2) : null;
}
/** Vrai si la surface travaillée dépasse la surface de la parcelle (tolérance 0,005 ha). */
export const surfaceExceeds = (worked, parcel) => num(worked) !== null && num(parcel) !== null && worked > parcel + 0.005;

// ---------- Heures ----------
/** "7:30" → minutes depuis minuit ; null si invalide. */
export function parseTime(s) {
  const m = /^(\d{1,2})[:hH](\d{2})$/.exec(String(s ?? "").trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return +m[1] * 60 + +m[2];
}
/** Heures nettes = (fin − début) − pause. Un travail qui passe minuit est géré (22:30 → 0:30 = 2 h). */
export function netHours(start, end, pauseMin = 0) {
  const a = parseTime(start), b = parseTime(end), p = num(pauseMin) ?? 0;
  if (a === null || b === null || p < 0) return null;
  let span = b - a; if (span < 0) span += 1440;
  const net = span - p;
  return net < 0 ? null : r(net / 60, 2);
}
/** Coût du travail = heures × coût horaire choisi par l'utilisateur. */
export const laborCost = (hours, rate) => (num(hours) !== null && num(rate) !== null ? r(hours * rate, 2) : null);

// ---------- Dépenses ----------
/** TVA = HT × taux, arrondie au centime. Taux en fraction (0,2 pour 20 %). */
export const vat = (ht, rate) => (num(ht) !== null && num(rate) !== null ? r(ht * rate, 2) : null);
/** TTC = HT + TVA arrondie. */
export const ttc = (ht, rate) => { const t = vat(ht, rate); return t === null ? null : r(ht + t, 2); };
/** Totaux d'une liste de dépenses {ht, vatRate} → {ht, vat, ttc} ; chaque ligne est arrondie avant la somme. */
export function expenseTotals(rows) {
  let h = 0, v = 0;
  for (const x of rows) { if (num(x.ht) === null) continue; h += x.ht; v += vat(x.ht, x.vatRate ?? 0) ?? 0; }
  return { ht: r(h, 2), vat: r(v, 2), ttc: r(h + v, 2) };
}

// ---------- Coûts par hectare ----------
export const perHa = (amount, surface) => (num(amount) !== null && pos(surface) ? r(amount / surface, 2) : null);
/** Répartit des charges communes au prorata des surfaces : {cle: ha} → {cle: €}. Le reste d'arrondi va à la plus grande surface. */
export function allocateBySurface(amount, surfaces) {
  const keys = Object.keys(surfaces).filter(k => pos(surfaces[k]));
  const total = keys.reduce((s, k) => s + surfaces[k], 0);
  const out = {};
  if (!keys.length || num(amount) === null) return out;
  let sum = 0;
  for (const k of keys) { out[k] = r((amount * surfaces[k]) / total, 2); sum += out[k]; }
  const big = keys.reduce((a, b) => (surfaces[b] > surfaces[a] ? b : a));
  out[big] = r(out[big] + r(amount - sum, 2), 2);
  return out;
}

// ---------- Rendements et bilan ----------
/** Production retenue (t) : tonnes récoltées saisies si > 0, sinon surface × rendement estimé (t/ha). Arrondie à 0,01 t. */
export function production(harvestedT, surface, estYieldTHa) {
  if (pos(harvestedT)) return r(harvestedT, 2);
  if (num(surface) !== null && num(estYieldTHa) !== null) return r(surface * estYieldTHa, 2);
  return null;
}
export const yieldTHa = (tonnes, surface) => (num(tonnes) !== null && pos(surface) ? r(tonnes / surface, 2) : null);
/** Rendement en quintaux par hectare. */
export const yieldQHa = (tonnes, surface) => (num(tonnes) !== null && pos(surface) ? r((tonnes * 10) / surface, 1) : null);
/** Produit = tonnes × prix (€/t) + autres produits. */
export function revenue(tonnes, pricePerT, other = 0) {
  if (num(tonnes) === null || num(pricePerT) === null) return num(other) !== null && other !== 0 ? r(other, 2) : null;
  return r(r(tonnes * pricePerT, 2) + (num(other) ?? 0), 2);
}
export const margin = (rev, charges) => (num(rev) !== null ? r(rev - (num(charges) ?? 0), 2) : null);
/** Coût de revient (€/t) = (charges + travail valorisé) ÷ tonnes. */
export function costPerT(charges, labor, tonnes) {
  return pos(tonnes) ? r(((num(charges) ?? 0) + (num(labor) ?? 0)) / tonnes, 2) : null;
}
/** Coût de revient au quintal (€/q). */
export function costPerQ(charges, labor, tonnes) {
  return pos(tonnes) ? r(((num(charges) ?? 0) + (num(labor) ?? 0)) / (tonnes * 10), 2) : null;
}

/** Bilan d'une culture, mêmes règles que le classeur du Pack Saison 2027. */
export function cropBalance({ surface, harvestedT = 0, estYieldTHa = null, pricePerT = null, otherRevenue = 0, charges = 0, hours = 0, laborValue = 0 }) {
  const prod = production(harvestedT, surface, estYieldTHa);
  const sales = num(prod) !== null && num(pricePerT) !== null ? r(prod * pricePerT, 2) : null;
  const total = sales === null && !num(otherRevenue) ? null : r((sales ?? 0) + (num(otherRevenue) ?? 0), 2);
  const m = margin(total, charges);
  return {
    surface, production: prod, yieldTHa: yieldTHa(prod, surface), yieldQHa: yieldQHa(prod, surface),
    sales, revenue: total, charges: r(num(charges) ?? 0, 2), margin: m, marginPerHa: perHa(m, surface),
    chargesPerHa: perHa(charges, surface), hours: r(num(hours) ?? 0, 2), hoursPerHa: perHa(hours, surface),
    laborValue: r(num(laborValue) ?? 0, 2), marginAfterLabor: m === null ? null : r(m - (num(laborValue) ?? 0), 2),
    costPerT: costPerT(charges, laborValue, prod), costPerQ: costPerQ(charges, laborValue, prod),
  };
}

// ---------- Matériel ----------
/** Statut d'entretien selon les seuils saisis : "À FAIRE", "Bientôt" ou "OK" (null si aucun seuil). */
export function maintenanceStatus({ counter = null, nextAt = null, marginH = 50, today = null, nextDate = null, marginDays = 15 }) {
  let level = null;
  if (num(nextAt) !== null && num(counter) !== null) level = counter >= nextAt ? 2 : counter >= nextAt - marginH ? 1 : 0;
  if (nextDate && today) {
    const d = Math.round((Date.parse(nextDate) - Date.parse(today)) / 86400000);
    const l = d <= 0 ? 2 : d <= marginDays ? 1 : 0;
    level = level === null ? l : Math.max(level, l);
  }
  return level === null ? null : ["OK", "Bientôt", "À FAIRE"][level];
}

// ---------- Calendrier ----------
/** Numéro de semaine ISO 8601 d'une date "AAAA-MM-JJ". */
export function isoWeek(s) {
  const d = new Date(s + "T00:00:00Z"); if (isNaN(d)) return null;
  const day = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - y0) / 86400000 + 1) / 7);
}
/** Lundi de la semaine d'une date "AAAA-MM-JJ". */
export function mondayOf(s) {
  const d = new Date(s + "T00:00:00Z"); if (isNaN(d)) return null;
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
/** Campagne par défaut pour une date : récolte de l'année suivante à partir de septembre (convention modifiable). */
export function defaultCampaignYear(s) {
  const [y, m] = s.split("-").map(Number);
  return m >= 9 ? y + 1 : y;
}
