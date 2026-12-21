// Tests des règles métier : campagnes, assolement, surfaces par culture.
import test from "node:test";
import assert from "node:assert/strict";
import { MemoryAdapter } from "../js/db.js";
import { Store } from "../js/store.js";
import { Farm } from "../js/model.js";

async function farm() { const s = await new Store(await new MemoryAdapter().open()).load(); return new Farm(s); }

test("exploitation d'exemple : 92,15 ha, surfaces par culture et précédents", async () => {
  const f = await farm();
  await f.loadDemo();
  const sum = f.summary();
  assert.equal(sum.parcelCount, 6); assert.equal(sum.totalSurface, 92.15); assert.equal(sum.croppedSurface, 92.15);
  const by = Object.fromEntries(sum.crops.map(c => [c.crop.name, c.surface]));
  assert.deepEqual(by, { "Blé": 27.9, "Colza": 22, "Maïs": 15.75, "Tournesol": 14.2, "Orge": 12.3 });
  const moulin = f.parcels.find(p => p.name === "Le Moulin");
  assert.equal(f.previousCrop(moulin.id).name, "Orge");
  assert.equal(f.history(moulin.id).length, 2);
  assert.equal(f.crops.length, 7);
});

test("nouvelle campagne : parcelles reprises, cultures à choisir, anciennes campagnes intactes", async () => {
  const f = await farm();
  await f.loadDemo();
  const old = f.campaign;
  const c = await f.createCampaign(old.year + 1, { copyFrom: old.id });
  await assert.rejects(f.createCampaign(old.year + 1));
  await f.setActiveCampaign(c.id);
  assert.equal(f.campaign.year, old.year + 1);
  const s = f.summary();
  assert.equal(s.croppedSurface, 0); assert.equal(s.withoutCrop.length, 6);
  assert.equal(f.previousCrop(f.parcels.find(p => p.name === "Le Moulin").id).name, "Colza");
  assert.equal(f.summary(old).croppedSurface, 92.15);
  assert.equal(f.campaigns.length, 3);
});

test("surface d'assolement différente de la parcelle, suppression et annulation", async () => {
  const f = await farm();
  await f.setup({ farmName: "Test", year: 2027 });
  const ble = f.crops.find(c => c.name === "Blé").id;
  const p = await f.saveParcel({ name: "Grande pièce", surface: 20 }, { cropId: ble, plotSurface: 19.4 });
  assert.equal(f.summary().crops[0].surface, 19.4);
  assert.equal(f.summary().totalSurface, 20);
  const ids = await f.removeParcel(p.id);
  assert.equal(f.summary().parcelCount, 0); assert.equal(f.summary().croppedSurface, 0);
  await f.s.undoRemove(ids);
  assert.equal(f.summary().crops[0].surface, 19.4);
  assert.equal(f.cropUsage(ble), 1);
});
