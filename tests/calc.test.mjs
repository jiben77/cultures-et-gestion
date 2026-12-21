// Tests des calculs agricoles. Lancer : node --test tests/
// Les valeurs attendues viennent du classeur « Pack Saison 2027 – EXEMPLE » (recalculé et vérifié
// indépendamment), complétées d'exemples réalistes pour les betteraves et le sorgho.
import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../js/calc.js";
import { roundHalfUp, parseNum } from "../js/util.js";

const eq = (a, b, msg) => assert.equal(a, b, msg);

test("arrondi au centime, 0,5 vers le haut (comme Excel)", () => {
  eq(roundHalfUp(1.005, 2), 1.01);
  eq(roundHalfUp(78.625, 2), 78.63);
  eq(roundHalfUp(149.625, 2), 149.63);
  eq(roundHalfUp(482.472, 2), 482.47);
  eq(roundHalfUp(-2.345, 2), -2.35);
  eq(roundHalfUp(0, 2), 0);
});

test("lecture des nombres saisis à la française", () => {
  eq(parseNum("412,80"), 412.8);
  eq(parseNum("1 250,5 €"), 1250.5);
  eq(parseNum("12.5"), 12.5);
  eq(parseNum(""), null);
  eq(parseNum("7h30"), null);
  eq(parseNum("abc"), null);
});

test("unités : tonnes et quintaux", () => {
  eq(C.tToQ(7.5), 75);
  eq(C.qToT(75), 7.5);
  eq(C.yieldQHa(209.25, 27.9), 75);
});

test("surfaces de l'exploitation d'exemple (6 parcelles)", () => {
  const parcels = [18.5, 12.3, 22, 15.75, 9.4, 14.2];
  eq(C.sumSurfaces(parcels), 92.15);
  const rows = [
    { cropId: "ble", surface: 18.5 }, { cropId: "orge", surface: 12.3 }, { cropId: "colza", surface: 22 },
    { cropId: "mais", surface: 15.75 }, { cropId: "ble", surface: 9.4 }, { cropId: "tournesol", surface: 14.2 },
  ];
  assert.deepEqual(C.surfacesByCrop(rows), { ble: 27.9, orge: 12.3, colza: 22, mais: 15.75, tournesol: 14.2 });
  eq(C.share(27.9, 92.15), 30.3);
  eq(C.share(1, 0), null);
});

test("interventions : quantité totale et alerte de surface", () => {
  eq(C.totalQuantity(180, 18.5), 3330);     // 180 kg/ha × 18,5 ha
  eq(C.totalQuantity(2.5, 9.4), 23.5);
  eq(C.totalQuantity(null, 9.4), null);
  eq(C.surfaceExceeds(19, 18.5), true);
  eq(C.surfaceExceeds(18.5, 18.5), false);
});

test("heures nettes, y compris après minuit", () => {
  eq(C.netHours("7:30", "14:00", 30), 6);
  eq(C.netHours("8:00", "12:15", 0), 4.25);
  eq(C.netHours("7:00", "16:30", 60), 8.5);
  eq(C.netHours("22:30", "0:30", 0), 2);
  eq(C.netHours("7:45", "15:15", 30), 7);
  eq(C.netHours("7h30", "9h00", 0), 1.5);
  eq(C.netHours("25:00", "9:00", 0), null);
  eq(C.netHours("8:00", "8:30", 45), null); // pause plus longue que la période
});

test("coût du travail du blé tendre de l'exemple = 578,63 €", () => {
  const lines = [[6, 25], [4.25, 18.5], [8.75, 25], [5.25, 25]];
  const costs = lines.map(([h, t]) => C.laborCost(h, t));
  assert.deepEqual(costs, [150, 78.63, 218.75, 131.25]);
  eq(roundHalfUp(costs.reduce((a, b) => a + b), 2), 578.63);
});

test("TVA et TTC ligne par ligne (factures de l'exemple)", () => {
  eq(C.vat(412.8, 0.2), 82.56); eq(C.ttc(412.8, 0.2), 495.36);
  eq(C.vat(1980, 0.1), 198); eq(C.ttc(1980, 0.1), 2178);
  eq(C.vat(1845.5, 0.1), 184.55); eq(C.ttc(1845.5, 0.1), 2030.05);
  eq(C.vat(2412.36, 0.2), 482.47); eq(C.ttc(2412.36, 0.2), 2894.83);
  assert.deepEqual(C.expenseTotals([{ ht: 412.8, vatRate: 0.2 }, { ht: 2412.36, vatRate: 0.2 }, { ht: 1980, vatRate: 0.1 }]),
    { ht: 4805.16, vat: 763.03, ttc: 5568.19 });
});

test("coûts par hectare et répartition des charges communes", () => {
  eq(C.perHa(7095.25, 27.9), 254.31);
  eq(C.perHa(100, 0), null);
  const surf = { ble: 27.9, orge: 12.3, colza: 22, mais: 15.75, tournesol: 14.2 };
  const a = C.allocateBySurface(11596.89, surf);
  eq(roundHalfUp(Object.values(a).reduce((x, y) => x + y), 2), 11596.89, "la répartition retombe exactement sur le total");
  eq(a.orge, 1547.93);
  // par ha, chaque culture supporte la même charge commune (à l'arrondi près)
  for (const k of Object.keys(surf)) assert.ok(Math.abs(a[k] / surf[k] - 11596.89 / 92.15) < 0.01);
});

test("bilan par culture identique au classeur d'exemple", () => {
  const cases = [
    // surface, rdt estimé t/ha, prix €/t, charges, heures, travail valorisé → attendus du classeur
    ["Blé tendre", 27.9, 7.5, 200, 7095.25, 24.25, 578.63, { production: 209.25, revenue: 41850, margin: 34754.75, marginPerHa: 1245.69, hoursPerHa: 0.87, marginAfterLabor: 34176.12, costPerT: 36.67 }],
    ["Orge d'hiver", 12.3, 6.8, 180, 1845.5, 7, 129.5, { production: 83.64, revenue: 15055.2, margin: 13209.7, marginPerHa: 1073.96, hoursPerHa: 0.57, marginAfterLabor: 13080.2, costPerT: 23.61 }],
    ["Colza", 22, 3.4, 430, 3898.8, 15.5, 368, { production: 74.8, revenue: 32164, margin: 28265.2, marginPerHa: 1284.78, hoursPerHa: 0.7, marginAfterLabor: 27897.2, costPerT: 57.04 }],
    ["Maïs grain", 15.75, 9.5, 190, 540, 6.75, 124.88, { production: 149.63, revenue: 28429.7, margin: 27889.7, marginPerHa: 1770.77, hoursPerHa: 0.43, marginAfterLabor: 27764.82, costPerT: 4.44 }],
    ["Tournesol", 14.2, 2.6, 400, 640, 4.5, 83.25, { production: 36.92, revenue: 14768, margin: 14128, marginPerHa: 994.93, hoursPerHa: 0.32, marginAfterLabor: 14044.75, costPerT: 19.59 }],
  ];
  let rev = 0, ch = 0;
  for (const [name, surface, est, price, charges, hours, labor, want] of cases) {
    const b = C.cropBalance({ surface, estYieldTHa: est, pricePerT: price, charges, hours, laborValue: labor });
    for (const [k, v] of Object.entries(want)) eq(b[k], v, `${name} · ${k}`);
    rev += b.revenue; ch += b.charges;
  }
  eq(roundHalfUp(rev, 2), 132266.9, "produit total de l'exploitation");
  eq(roundHalfUp(ch, 2), 14019.55, "charges affectées");
  eq(roundHalfUp(rev - ch - 11596.89, 2), 106650.46, "résultat indicatif = produit − dépenses HT");
});

test("rendement réellement récolté prioritaire sur l'estimation", () => {
  const b = C.cropBalance({ surface: 27.9, harvestedT: 215.4, estYieldTHa: 7.5, pricePerT: 200 });
  eq(b.production, 215.4); eq(b.yieldQHa, 77.2); eq(b.revenue, 43080);
});

test("exemples réalistes : betteraves et sorgho (chiffres fictifs)", () => {
  // Betteraves : 10,5 ha, 892,5 t récoltées, prix 40 €/t, charges 18 400 €
  const bet = C.cropBalance({ surface: 10.5, harvestedT: 892.5, pricePerT: 40, charges: 18400, laborValue: 1200 });
  eq(bet.yieldTHa, 85); eq(bet.yieldQHa, 850); eq(bet.revenue, 35700); eq(bet.margin, 17300);
  eq(bet.marginPerHa, 1647.62); eq(bet.costPerT, 21.96); eq(bet.costPerQ, 2.2);
  // Sorgho : 6 ha, rendement estimé 7 t/ha, prix 190 €/t, charges 2 700 €
  const sor = C.cropBalance({ surface: 6, estYieldTHa: 7, pricePerT: 190, charges: 2700 });
  eq(sor.production, 42); eq(sor.yieldQHa, 70); eq(sor.revenue, 7980); eq(sor.margin, 5280);
  eq(sor.chargesPerHa, 450); eq(sor.costPerQ, 6.43);
});

test("cas limites du bilan : surface nulle, pas de prix, autres produits seuls", () => {
  const b = C.cropBalance({ surface: 0, estYieldTHa: 7, pricePerT: 200 });
  eq(b.yieldTHa, null); eq(b.marginPerHa, null);
  const c = C.cropBalance({ surface: 5, estYieldTHa: 7 });
  eq(c.revenue, null); eq(c.margin, null);
  const d = C.cropBalance({ surface: 5, otherRevenue: 1200, charges: 200 });
  eq(d.revenue, 1200); eq(d.margin, 1000);
  eq(C.costPerT(100, 0, 0), null);
});

test("statut d'entretien selon les seuils saisis", () => {
  eq(C.maintenanceStatus({ counter: 1300, nextAt: 1500 }), "OK");
  eq(C.maintenanceStatus({ counter: 1450, nextAt: 1500 }), "Bientôt");
  eq(C.maintenanceStatus({ counter: 1500, nextAt: 1500 }), "À FAIRE");
  eq(C.maintenanceStatus({ today: "2026-11-25", nextDate: "2026-12-05" }), "Bientôt");
  eq(C.maintenanceStatus({ today: "2026-11-25", nextDate: "2027-03-01" }), "OK");
  eq(C.maintenanceStatus({ counter: 1300, nextAt: 1500, today: "2026-11-25", nextDate: "2026-11-20" }), "À FAIRE");
  eq(C.maintenanceStatus({}), null);
});

test("semaines ISO et campagne par défaut", () => {
  eq(C.isoWeek("2026-11-25"), 48);
  eq(C.mondayOf("2026-11-25"), "2026-11-23");
  eq(C.mondayOf("2026-11-23"), "2026-11-23");
  eq(C.isoWeek("2027-01-01"), 53);
  eq(C.isoWeek("2021-01-03"), 53);
  eq(C.isoWeek("2026-12-31"), 53);
  eq(C.defaultCampaignYear("2026-11-28"), 2027);
  eq(C.defaultCampaignYear("2027-08-31"), 2027);
  eq(C.defaultCampaignYear("2027-09-01"), 2028);
});
