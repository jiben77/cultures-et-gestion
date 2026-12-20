// Tests de la sauvegarde / restauration et du dépôt de données (stockage en mémoire).
import test from "node:test";
import assert from "node:assert/strict";
import { MemoryAdapter } from "../js/db.js";
import { Store } from "../js/store.js";
import { buildBackup, validateBackup, restoreBackup, backupReminder } from "../js/backup.js";

async function newStore() { return new Store(await new MemoryAdapter().open()).load(); }

test("enveloppe de synchronisation posée sur chaque fiche", async () => {
  const s = await newStore();
  await s.setMeta("farmId", "farm-1");
  const p = await s.save("parcel", { name: "Les Grands Champs", surface: 18.5 });
  assert.match(p.id, /^[0-9a-f-]{36}$/);
  assert.equal(p.farmId, "farm-1"); assert.equal(p.rev, 1); assert.equal(p.deletedAt, null);
  assert.ok(p.createdAt && p.updatedAt && p.deviceId);
  const p2 = await s.save("parcel", { id: p.id, surface: 18.6 });
  assert.equal(p2.rev, 2); assert.equal(p2.name, "Les Grands Champs"); assert.equal(p2.createdAt, p.createdAt);
  assert.equal((await s.db.getAll("outbox")).length, 2, "chaque modification est journalisée");
});

test("suppression logique et annulation", async () => {
  const s = await newStore();
  const p = await s.save("parcel", { name: "La Butte", surface: 12.3 });
  await s.remove(p.id);
  assert.equal(s.get(p.id), null); assert.equal(s.list("parcel").length, 0);
  await s.undoRemove([p.id]);
  assert.equal(s.get(p.id).name, "La Butte");
});

test("sauvegarde puis restauration complète à l'identique", async () => {
  const a = await newStore();
  await a.setMeta("farmId", "farm-1");
  await a.save("farm", { name: "EARL du Val Fictif" });
  const c = await a.save("campaign", { year: 2027 });
  await a.setMeta("activeCampaignId", c.id);
  for (let i = 0; i < 6; i++) await a.save("parcel", { name: "P" + i, surface: 10 + i });
  const b = await buildBackup(a);
  assert.equal(b.counts.parcel, 6);
  const json = JSON.parse(JSON.stringify(b)); // passage par un fichier texte
  const v = await validateBackup(json);
  assert.ok(v.ok, v.errors.join()); assert.equal(v.summary.total, 8);

  const dest = await newStore();
  await dest.save("parcel", { name: "à écraser", surface: 1 });
  await restoreBackup(dest, json, "replace");
  assert.equal(dest.list("parcel").length, 6);
  assert.equal(dest.farmId, "farm-1"); assert.equal(dest.meta.activeCampaignId, c.id);
  assert.deepEqual(dest.all().map(r => r.id).sort(), a.all().map(r => r.id).sort());
  const snaps = await dest.listSnapshots();
  assert.equal(snaps[0].reason, "avant restauration d'une sauvegarde", "copie de sécurité faite avant");
  await dest.restoreSnapshot(snaps.find(x => x.reason === "avant restauration d'une sauvegarde").id);
  assert.equal(dest.list("parcel")[0].name, "à écraser", "retour possible à l'état d'avant");
});

test("fichier abîmé ou étranger refusé", async () => {
  const a = await newStore();
  await a.save("parcel", { name: "Le Moulin", surface: 22 });
  const b = JSON.parse(JSON.stringify(await buildBackup(a)));
  b.records[0].surface = 220; // modification à la main
  const v = await validateBackup(b);
  assert.equal(v.ok, false); assert.match(v.errors[0], /empreinte/);
  assert.equal((await validateBackup({ hello: 1 })).ok, false);
  assert.equal((await validateBackup({ ...b, schemaVersion: 99 })).ok, false);
  await assert.rejects(restoreBackup(a, { hello: 1 }));
  assert.equal(a.list("parcel")[0].surface, 22, "aucune donnée touchée après un refus");
});

test("fusion : la modification la plus récente l'emporte, suppressions comprises", async () => {
  const a = await newStore();
  const p = await a.save("parcel", { name: "Les Noues", surface: 15.75 });
  const q = await a.save("parcel", { name: "La Croix", surface: 14.2 });
  const backup = JSON.parse(JSON.stringify(await buildBackup(a)));
  // l'autre appareil (b) part de la sauvegarde puis modifie
  const b = await newStore();
  await restoreBackup(b, backup, "replace");
  await new Promise(r => setTimeout(r, 5));
  await b.save("parcel", { id: p.id, surface: 16 });
  await b.remove(q.id);
  const fromB = JSON.parse(JSON.stringify(await buildBackup(b)));
  const n = await restoreBackup(a, fromB, "merge");
  assert.equal(n, 2);
  assert.equal(a.get(p.id).surface, 16); assert.equal(a.get(q.id), null);
  // refusionner l'ancienne sauvegarde ne revient pas en arrière
  assert.equal(await restoreBackup(a, backup, "merge"), 0);
  assert.equal(a.get(p.id).surface, 16);
});

test("rappel de sauvegarde", () => {
  assert.equal(backupReminder({}, 0), null);
  assert.match(backupReminder({}, 3), /jamais/);
  assert.match(backupReminder({ lastBackupAt: "2026-11-01T10:00:00Z" }, 3, "2026-11-28T10:00:00Z"), /27 jours/);
  assert.equal(backupReminder({ lastBackupAt: "2026-11-25T10:00:00Z" }, 3, "2026-11-28T10:00:00Z"), null);
  assert.match(backupReminder({ lastBackupAt: "2026-11-27T10:00:00Z", changesSinceBackup: 120 }, 3, "2026-11-28T10:00:00Z"), /120/);
  assert.equal(backupReminder({ lastBackupAt: "2026-11-25T10:00:00Z", backupEveryDays: 2 }, 3, "2026-11-28T10:00:00Z") !== null, true);
});
