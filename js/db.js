// Couche de stockage local (IndexedDB), avec repli en mémoire si le navigateur la refuse.
// Magasins :
//  - records   : toutes les fiches métier (parcelles, cultures, campagnes…), clé = id (UUID)
//  - meta      : réglages propres à cet appareil (campagne active, date de dernière sauvegarde…)
//  - outbox    : journal des modifications, prêt pour une future synchronisation avec un serveur
//  - snapshots : copies de sécurité internes (avant restauration, et une par jour)

const DB_NAME = "cultures-gestion";
const DB_VERSION = 1;

function req(r) { return new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }); }

class IDBAdapter {
  async open() {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains("records")) {
        const s = db.createObjectStore("records", { keyPath: "id" });
        s.createIndex("type", "type"); s.createIndex("updatedAt", "updatedAt");
      }
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" });
      if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "seq", autoIncrement: true });
      if (!db.objectStoreNames.contains("snapshots")) db.createObjectStore("snapshots", { keyPath: "id" });
    };
    this.db = await req(r);
    this.kind = "indexeddb";
    return this;
  }
  tx(stores, mode = "readonly") { return this.db.transaction(stores, mode); }
  async getAll(store) { return req(this.tx([store]).objectStore(store).getAll()); }
  async get(store, key) { return req(this.tx([store]).objectStore(store).get(key)); }
  /** Écrit des fiches et leurs entrées de journal dans une seule transaction (tout ou rien). */
  async writeRecords(records, outboxEntries = []) {
    const t = this.tx(["records", "outbox"], "readwrite");
    for (const rec of records) t.objectStore("records").put(rec);
    for (const e of outboxEntries) t.objectStore("outbox").add(e);
    return new Promise((ok, ko) => { t.oncomplete = () => ok(); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error); });
  }
  async replaceAllRecords(records) {
    const t = this.tx(["records"], "readwrite");
    const s = t.objectStore("records"); s.clear();
    for (const rec of records) s.put(rec);
    return new Promise((ok, ko) => { t.oncomplete = () => ok(); t.onerror = () => ko(t.error); });
  }
  async put(store, value) { const t = this.tx([store], "readwrite"); t.objectStore(store).put(value); return new Promise((ok, ko) => { t.oncomplete = ok; t.onerror = () => ko(t.error); }); }
  async del(store, key) { const t = this.tx([store], "readwrite"); t.objectStore(store).delete(key); return new Promise((ok, ko) => { t.oncomplete = ok; t.onerror = () => ko(t.error); }); }
  async clear(store) { const t = this.tx([store], "readwrite"); t.objectStore(store).clear(); return new Promise((ok, ko) => { t.oncomplete = ok; t.onerror = () => ko(t.error); }); }
  async count(store) { return req(this.tx([store]).objectStore(store).count()); }
}

/** Repli : tout en mémoire (perdu à la fermeture). Utilisé seulement si IndexedDB est indisponible. */
class MemoryAdapter {
  constructor() { this.s = { records: new Map(), meta: new Map(), outbox: new Map(), snapshots: new Map() }; this.seq = 0; this.kind = "memory"; }
  async open() { return this; }
  key(store, v) { return store === "meta" ? v.key : store === "outbox" ? v.seq : v.id; }
  async getAll(store) { return [...this.s[store].values()].map(v => structuredClone(v)); }
  async get(store, key) { const v = this.s[store].get(key); return v ? structuredClone(v) : undefined; }
  async writeRecords(records, outboxEntries = []) {
    for (const r of records) this.s.records.set(r.id, structuredClone(r));
    for (const e of outboxEntries) { const seq = ++this.seq; this.s.outbox.set(seq, { ...e, seq }); }
  }
  async replaceAllRecords(records) { this.s.records.clear(); for (const r of records) this.s.records.set(r.id, structuredClone(r)); }
  async put(store, v) { this.s[store].set(this.key(store, v), structuredClone(v)); }
  async del(store, key) { this.s[store].delete(key); }
  async clear(store) { this.s[store].clear(); }
  async count(store) { return this.s[store].size; }
}

export async function openDB() {
  try {
    if (!globalThis.indexedDB) throw new Error("IndexedDB absent");
    return await new IDBAdapter().open();
  } catch (e) {
    console.warn("Stockage local indisponible, repli en mémoire :", e);
    return await new MemoryAdapter().open();
  }
}
export { MemoryAdapter };
