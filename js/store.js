// Dépôt de données : la seule porte d'entrée vers les fiches.
// Chaque fiche porte une « enveloppe » standard qui rend possible une synchronisation future :
//   id (UUID), type, farmId, createdAt, updatedAt, deletedAt (suppression logique), rev, deviceId
// Toute modification est aussi inscrite dans le journal « outbox ». Le jour où un serveur existera,
// un module de synchronisation enverra ce journal et appliquera les changements reçus avec la règle
// « la modification la plus récente l'emporte » (la même que la fusion de sauvegardes, voir merge()).

import { uuid, nowISO } from "./util.js";

export const SCHEMA_VERSION = 1;
export const ENVELOPE = ["id", "type", "farmId", "createdAt", "updatedAt", "deletedAt", "rev", "deviceId"];

export class Store {
  constructor(db) {
    this.db = db; this.byId = new Map(); this.meta = {}; this.listeners = new Set();
  }

  async load() {
    for (const r of await this.db.getAll("records")) this.byId.set(r.id, r);
    for (const m of await this.db.getAll("meta")) this.meta[m.key] = m.value;
    if (!this.meta.deviceId) await this.setMeta("deviceId", uuid());
    if (!this.meta.installedAt) await this.setMeta("installedAt", nowISO());
    return this;
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(change) { for (const fn of this.listeners) fn(change); }

  async setMeta(key, value) { this.meta[key] = value; await this.db.put("meta", { key, value }); }

  get farmId() { return this.meta.farmId || null; }

  /** Fiches actives d'un type, avec filtre optionnel. */
  list(type, filter = null, { includeDeleted = false } = {}) {
    const out = [];
    for (const r of this.byId.values()) {
      if (r.type !== type) continue;
      if (!includeDeleted && r.deletedAt) continue;
      if (filter && !filter(r)) continue;
      out.push(r);
    }
    return out;
  }
  get(id) { const r = this.byId.get(id); return r && !r.deletedAt ? r : null; }
  all({ includeDeleted = true } = {}) { return [...this.byId.values()].filter(r => includeDeleted || !r.deletedAt); }
  countActive() { let n = 0; for (const r of this.byId.values()) if (!r.deletedAt) n++; return n; }

  _stamp(rec, isNew) {
    const t = nowISO();
    return {
      ...rec,
      id: rec.id || uuid(), farmId: rec.farmId ?? this.farmId,
      createdAt: isNew ? t : rec.createdAt, updatedAt: t,
      deletedAt: rec.deletedAt ?? null, rev: (rec.rev || 0) + 1, deviceId: this.meta.deviceId,
    };
  }

  /** Crée ou met à jour une ou plusieurs fiches (transaction unique). */
  async saveMany(items) {
    const recs = items.map(({ type, ...fields }) => {
      const prev = fields.id ? this.byId.get(fields.id) : null;
      return this._stamp({ ...(prev || {}), ...fields, type: type || prev?.type }, !prev);
    });
    const ops = recs.map(r => ({ op: "upsert", id: r.id, type: r.type, rev: r.rev, at: r.updatedAt }));
    await this.db.writeRecords(recs, ops);
    for (const r of recs) this.byId.set(r.id, r);
    await this._noteChange(recs.length);
    this.emit({ kind: "save", records: recs });
    return recs;
  }
  async save(type, fields) { return (await this.saveMany([{ type, ...fields }]))[0]; }

  /** Suppression logique (récupérable par undo()). */
  async remove(ids) {
    ids = [].concat(ids);
    const t = nowISO();
    const recs = ids.map(id => this.byId.get(id)).filter(Boolean)
      .map(r => ({ ...r, deletedAt: t, updatedAt: t, rev: r.rev + 1, deviceId: this.meta.deviceId }));
    await this.db.writeRecords(recs, recs.map(r => ({ op: "delete", id: r.id, type: r.type, rev: r.rev, at: t })));
    for (const r of recs) this.byId.set(r.id, r);
    await this._noteChange(recs.length);
    this.emit({ kind: "remove", records: recs });
    return recs.map(r => r.id);
  }
  async undoRemove(ids) {
    const recs = ids.map(id => this.byId.get(id)).filter(Boolean).map(r => ({ ...r, deletedAt: null }));
    return this.saveMany(recs);
  }

  async _noteChange(n) { await this.setMeta("changesSinceBackup", (this.meta.changesSinceBackup || 0) + n); }

  /** Remplace toutes les fiches (restauration complète d'une sauvegarde). */
  async replaceAll(records, meta = {}) {
    await this.db.replaceAllRecords(records);
    this.byId = new Map(records.map(r => [r.id, r]));
    for (const [k, v] of Object.entries(meta)) await this.setMeta(k, v);
    this.emit({ kind: "reset" });
  }

  /** Fusion : pour chaque id, la version la plus récente (updatedAt, puis rev) l'emporte. */
  async merge(records) {
    const winners = [];
    for (const r of records) {
      const cur = this.byId.get(r.id);
      if (!cur || r.updatedAt > cur.updatedAt || (r.updatedAt === cur.updatedAt && r.rev > cur.rev)) winners.push(r);
    }
    if (winners.length) {
      await this.db.writeRecords(winners, winners.map(r => ({ op: "merge", id: r.id, type: r.type, rev: r.rev, at: r.updatedAt })));
      for (const r of winners) this.byId.set(r.id, r);
    }
    this.emit({ kind: "reset" });
    return winners.length;
  }

  // ---------- Copies de sécurité internes ----------
  async snapshot(reason) {
    const snap = { id: nowISO() + "-" + uuid().slice(0, 4), at: nowISO(), reason, records: this.all() };
    await this.db.put("snapshots", snap);
    const all = (await this.db.getAll("snapshots")).sort((a, b) => b.at.localeCompare(a.at));
    for (const old of all.slice(8)) await this.db.del("snapshots", old.id);
    return snap;
  }
  async listSnapshots() {
    return (await this.db.getAll("snapshots")).sort((a, b) => b.at.localeCompare(a.at))
      .map(s => ({ id: s.id, at: s.at, reason: s.reason, count: s.records.filter(r => !r.deletedAt).length }));
  }
  async restoreSnapshot(id) {
    const snap = await this.db.get("snapshots", id);
    if (!snap) throw new Error("Copie introuvable");
    await this.snapshot("avant retour à une copie interne");
    await this.replaceAll(snap.records);
  }
  /** Une copie automatique par jour, au démarrage, s'il y a des données. */
  async dailySnapshot() {
    if (!this.countActive()) return;
    const snaps = await this.listSnapshots();
    const last = snaps.find(s => s.reason === "copie quotidienne automatique");
    if (!last || Date.now() - Date.parse(last.at) > 20 * 3600 * 1000) await this.snapshot("copie quotidienne automatique");
  }

  async wipe() {
    await this.snapshot("avant effacement complet");
    await this.replaceAll([]);
    for (const k of ["farmId", "activeCampaignId", "lastBackupAt", "changesSinceBackup", "demo"]) await this.setMeta(k, null);
    await this.db.clear("outbox");
  }
}
