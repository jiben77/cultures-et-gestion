// Sauvegarde complète au format JSON, vérification et restauration.
// Le fichier contient toutes les fiches (y compris les suppressions récentes, pour que la fusion
// sache qu'une fiche a été supprimée) et une empreinte SHA-256 qui détecte un fichier abîmé ou modifié.

import { SCHEMA_VERSION, ENVELOPE } from "./store.js";
import { nowISO, daysBetween } from "./util.js";

export const FORMAT = "cultures-gestion-sauvegarde";
export const APP_VERSION = "1.0.0-etape1";
const TYPES = ["farm", "campaign", "crop", "parcel", "plot"]; // types connus à l'étape 1 (d'autres s'ajouteront)

function stable(records) { return JSON.stringify([...records].sort((a, b) => (a.id < b.id ? -1 : 1))); }

export async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function buildBackup(store) {
  const records = store.all({ includeDeleted: true });
  const counts = {};
  for (const r of records) if (!r.deletedAt) counts[r.type] = (counts[r.type] || 0) + 1;
  const farm = records.find(r => r.type === "farm" && !r.deletedAt);
  return {
    format: FORMAT, schemaVersion: SCHEMA_VERSION, appVersion: APP_VERSION, exportedAt: nowISO(),
    deviceId: store.meta.deviceId, farmId: store.farmId, farmName: farm?.name || "",
    activeCampaignId: store.meta.activeCampaignId || null,
    counts, records, checksum: await sha256(stable(records)),
  };
}

export function backupFileName(d = new Date()) {
  const p = n => String(n).padStart(2, "0");
  return `CulturesGestion_sauvegarde_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}h${p(d.getMinutes())}.json`;
}

/** Vérifie un fichier de sauvegarde. Renvoie { ok, errors[], warnings[], summary }. */
export async function validateBackup(data) {
  const errors = [], warnings = [];
  if (!data || typeof data !== "object") return { ok: false, errors: ["Le fichier n'est pas une sauvegarde lisible."], warnings };
  if (data.format !== FORMAT) errors.push("Ce fichier n'est pas une sauvegarde CULTURES & GESTION.");
  if (typeof data.schemaVersion !== "number") errors.push("Version de sauvegarde absente.");
  else if (data.schemaVersion > SCHEMA_VERSION) errors.push("Sauvegarde créée par une version plus récente de l'application : mettez l'application à jour avant de la restaurer.");
  if (!Array.isArray(data.records)) errors.push("Aucune donnée dans le fichier.");
  if (errors.length) return { ok: false, errors, warnings };

  const ids = new Set();
  data.records.forEach((r, i) => {
    for (const k of ["id", "type", "createdAt", "updatedAt"]) if (!r || typeof r[k] !== "string") { errors.push(`Fiche n°${i + 1} incomplète (${k} manquant).`); return; }
    if (ids.has(r.id)) errors.push(`Identifiant en double : ${r.id}.`);
    ids.add(r.id);
    if (!TYPES.includes(r.type)) warnings.push(`Type de fiche inconnu « ${r.type} » : il sera conservé tel quel.`);
  });
  if (errors.length > 5) errors.splice(5, errors.length, "… et d'autres erreurs.");
  if (!errors.length) {
    if (!data.checksum) warnings.push("Pas d'empreinte de contrôle dans ce fichier.");
    else if (data.checksum !== (await sha256(stable(data.records)))) errors.push("L'empreinte de contrôle ne correspond pas : le fichier a été abîmé ou modifié.");
  }
  const counts = {};
  for (const r of data.records) if (!r.deletedAt) counts[r.type] = (counts[r.type] || 0) + 1;
  return {
    ok: errors.length === 0, errors, warnings: [...new Set(warnings)],
    summary: { exportedAt: data.exportedAt, farmName: data.farmName, counts, total: data.records.filter(r => !r.deletedAt).length },
  };
}

/** Restaure : "replace" (remplace tout) ou "merge" (garde la version la plus récente de chaque fiche).
 *  Une copie de sécurité interne est toujours faite avant. */
export async function restoreBackup(store, data, mode = "replace") {
  const v = await validateBackup(data);
  if (!v.ok) throw new Error(v.errors.join(" "));
  await store.snapshot(mode === "replace" ? "avant restauration d'une sauvegarde" : "avant fusion d'une sauvegarde");
  const records = data.records.map(r => { const o = { ...r }; for (const k of ENVELOPE) if (!(k in o)) o[k] = k === "deletedAt" ? null : o[k] ?? null; return o; });
  if (mode === "replace") {
    await store.replaceAll(records, { farmId: data.farmId || null, activeCampaignId: data.activeCampaignId || null, lastBackupAt: nowISO(), changesSinceBackup: 0 });
    return records.length;
  }
  const n = await store.merge(records);
  if (!store.farmId && data.farmId) await store.setMeta("farmId", data.farmId);
  return n;
}

/** Faut-il rappeler de sauvegarder ? Renvoie null ou un message. */
export function backupReminder(meta, activeCount, now = nowISO()) {
  if (!activeCount) return null;
  const every = meta.backupEveryDays || 7;
  if (!meta.lastBackupAt) return "Vous n'avez encore jamais fait de sauvegarde.";
  const d = daysBetween(meta.lastBackupAt, now);
  if (d >= every) return `Dernière sauvegarde il y a ${d} jours.`;
  if ((meta.changesSinceBackup || 0) >= 100) return `${meta.changesSinceBackup} modifications depuis la dernière sauvegarde.`;
  return null;
}
