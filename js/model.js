// Règles métier : exploitation, campagnes, cultures, parcelles et assolement.
// Types de fiches :
//  farm     { name, town }
//  campaign { year, label, start, end, closed }            — campagne désignée par l'année de récolte
//  crop     { name, color, order, hidden }                  — liste commune à toutes les campagnes
//  parcel   { name, code, surface, ref, notes, archived }   — la parcelle physique, durable
//  plot     { campaignId, parcelId, cropId, surface, variety } — l'assolement : quelle culture, quelle campagne

import { uuid, sortBy, todayISO } from "./util.js";
import { sumSurfaces, defaultCampaignYear } from "./calc.js";

export const DEFAULT_CROPS = [
  ["Blé", "#C9A227"], ["Orge", "#9DB35A"], ["Colza", "#E3CF3A"], ["Tournesol", "#E8962E"],
  ["Maïs", "#D9B44A"], ["Betteraves", "#A8466B"], ["Sorgho", "#9C5B3A"],
];
export const CROP_COLORS = ["#C9A227", "#9DB35A", "#E3CF3A", "#E8962E", "#D9B44A", "#A8466B", "#9C5B3A", "#3F7D5C", "#5B7FA6", "#7A6BA8", "#8C8C8C"];

export function campaignDefaults(year) {
  return { year, label: `Campagne ${year}`, start: `${year - 1}-09-01`, end: `${year}-08-31`, closed: false };
}

export class Farm {
  constructor(store) { this.s = store; }

  get farm() { return this.s.list("farm")[0] || null; }
  get campaigns() { return this.s.list("campaign").sort((a, b) => b.year - a.year); }
  get campaign() { return this.s.get(this.s.meta.activeCampaignId) || this.campaigns[0] || null; }
  get crops() { return this.s.list("crop").sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name, "fr")); }
  visibleCrops() { return this.crops.filter(c => !c.hidden); }
  crop(id) { return this.s.get(id); }
  get parcels() { return sortBy(this.s.list("parcel", p => !p.archived), p => p.code || p.name); }

  plots(campaignId = this.campaign?.id) { return this.s.list("plot", p => p.campaignId === campaignId && this.s.get(p.parcelId)); }
  plotOf(parcelId, campaignId = this.campaign?.id) { return this.plots(campaignId).find(p => p.parcelId === parcelId) || null; }
  /** Surface cultivée retenue pour la campagne : celle de l'assolement, sinon celle de la parcelle. */
  plotSurface(plot) { return plot.surface ?? this.s.get(plot.parcelId)?.surface ?? null; }

  /** Historique des cultures d'une parcelle, de la campagne la plus récente à la plus ancienne. */
  history(parcelId) {
    return this.campaigns.map(c => ({ campaign: c, plot: this.plotOf(parcelId, c.id) }))
      .filter(x => x.plot).map(x => ({ ...x, crop: this.crop(x.plot.cropId) }));
  }
  previousCrop(parcelId, campaign = this.campaign) {
    const prev = this.campaigns.filter(c => c.year < campaign.year).sort((a, b) => b.year - a.year);
    for (const c of prev) { const p = this.plotOf(parcelId, c.id); if (p?.cropId) return this.crop(p.cropId); }
    return null;
  }

  /** Synthèse de la campagne : surfaces, cultures, parcelles sans culture. */
  summary(campaign = this.campaign) {
    const parcels = this.parcels;
    const plots = campaign ? this.plots(campaign.id) : [];
    const byCrop = new Map();
    for (const pl of plots) {
      if (!pl.cropId || !this.crop(pl.cropId)) continue;
      const e = byCrop.get(pl.cropId) || { crop: this.crop(pl.cropId), surfaces: [], parcels: 0 };
      e.surfaces.push(this.plotSurface(pl)); e.parcels++; byCrop.set(pl.cropId, e);
    }
    const crops = [...byCrop.values()].map(e => ({ crop: e.crop, parcels: e.parcels, surface: sumSurfaces(e.surfaces) }))
      .sort((a, b) => b.surface - a.surface);
    const withCrop = new Set(plots.filter(p => p.cropId).map(p => p.parcelId));
    return {
      parcelCount: parcels.length,
      totalSurface: sumSurfaces(parcels.map(p => p.surface)),
      croppedSurface: sumSurfaces(crops.map(c => c.surface)),
      crops, withoutCrop: parcels.filter(p => !withCrop.has(p.id)),
    };
  }

  // ---------- Écritures ----------
  async setup({ farmName, town = "", year }) {
    const farmId = uuid();
    await this.s.setMeta("farmId", farmId);
    const items = [{ type: "farm", name: farmName.trim(), town }, { type: "campaign", ...campaignDefaults(year) }];
    DEFAULT_CROPS.forEach(([name, color], i) => items.push({ type: "crop", name, color, order: i, hidden: false }));
    const recs = await this.s.saveMany(items);
    await this.s.setMeta("activeCampaignId", recs[1].id);
    return recs;
  }

  async setActiveCampaign(id) { await this.s.setMeta("activeCampaignId", id); this.s.emit({ kind: "campaign" }); }

  async createCampaign(year, { copyFrom = null } = {}) {
    if (this.campaigns.some(c => c.year === year)) throw new Error(`La campagne ${year} existe déjà.`);
    const c = await this.s.save("campaign", campaignDefaults(year));
    if (copyFrom) {
      // On reprend les parcelles et leurs surfaces ; la culture est à choisir (rotation).
      const items = this.plots(copyFrom).map(p => ({ type: "plot", campaignId: c.id, parcelId: p.parcelId, cropId: null, surface: p.surface ?? null, variety: "" }));
      if (items.length) await this.s.saveMany(items);
    }
    return c;
  }

  async saveParcel(fields, { cropId, variety, plotSurface } = {}) {
    const p = await this.s.save("parcel", fields);
    const c = this.campaign;
    if (c) {
      const plot = this.plotOf(p.id, c.id);
      await this.s.save("plot", { ...(plot ? { id: plot.id } : {}), campaignId: c.id, parcelId: p.id, cropId: cropId || null, variety: variety ?? plot?.variety ?? "", surface: plotSurface ?? null });
    }
    return p;
  }

  /** Supprime une parcelle et son assolement (toutes campagnes). Renvoie les ids pour l'annulation. */
  async removeParcel(id) {
    const ids = [id, ...this.s.list("plot", p => p.parcelId === id).map(p => p.id)];
    return this.s.remove(ids);
  }
  cropUsage(cropId) { return this.s.list("plot", p => p.cropId === cropId).length; }
  campaignUsage(cid) { return this.s.list("plot", p => p.campaignId === cid && p.cropId).length; }

  /** Exploitation d'exemple fictive (reprise du Pack Saison 2027) pour découvrir l'application. */
  async loadDemo() {
    const year = defaultCampaignYear(todayISO());
    await this.setup({ farmName: "EARL du Val Fictif (exemple)", town: "Commune fictive", year });
    await this.s.setMeta("demo", true);
    const prev = await this.s.save("campaign", campaignDefaults(year - 1));
    const crop = n => this.crops.find(c => c.name === n)?.id;
    const P = [["P01", "Les Grands Champs", 18.5, "Blé", "Colza"], ["P02", "La Butte", 12.3, "Orge", "Blé"], ["P03", "Le Moulin", 22, "Colza", "Orge"],
               ["P04", "Les Noues", 15.75, "Maïs", "Blé"], ["P05", "Le Bois Joli", 9.4, "Blé", "Tournesol"], ["P06", "La Croix", 14.2, "Tournesol", "Blé"]];
    const items = [];
    const cur = this.campaign.id;
    for (const [code, name, surface, now, before] of P) {
      const id = uuid();
      items.push({ type: "parcel", id, code, name, surface, ref: "", notes: "Parcelle fictive" });
      items.push({ type: "plot", campaignId: cur, parcelId: id, cropId: crop(now), surface: null, variety: "" });
      items.push({ type: "plot", campaignId: prev.id, parcelId: id, cropId: crop(before), surface: null, variety: "" });
    }
    await this.s.saveMany(items);
  }
}
