// Écrans de l'application (étape 1 : socle).
// Chaque écran renvoie { title, sub, back, html, bind(root), fab }.
import { esc, fmt, fmtHa, fmtDate, fmtDateTime, todayISO } from "./util.js";
import { share as pct, defaultCampaignYear } from "./calc.js";
import { CROP_COLORS } from "./model.js";
import { ICONS, sheet, confirmBox, toast, field, readForm, swatches, bindSwatches } from "./ui.js";
import { buildBackup, backupFileName, validateBackup, restoreBackup, backupReminder, APP_VERSION } from "./backup.js";

export const SOON = [
  ["cal", "Planning des travaux", 2], ["journal", "Journal des interventions", 2], ["wheat", "Récoltes et rendements", 2],
  ["clock", "Heures de travail", 3], ["gear", "Matériel et entretien", 3],
  ["eur", "Dépenses", 4], ["ha", "Coûts par hectare", 4], ["chart", "Bilan de campagne", 5],
];

const cropDot = c => `<span class="dot" style="background:${esc(c?.color || "#ccc")}"></span>`;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const lockedBanner = c => c?.closed ? `<div class="banner info"><div class="t"><b>${esc(c.label)} est clôturée</b>L'assolement de cette campagne est en consultation seule. Pour le modifier, rouvrez-la depuis Plus › Campagnes.</div></div>` : "";

// =====================================================================
// Tableau de bord
// =====================================================================
export function dashboard(app) {
  const { farm: F, store: S } = app;
  const c = F.campaign, sum = F.summary();
  const banners = [];
  if (S.db.kind === "memory") banners.push(`<div class="banner danger"><div class="t"><b>Stockage indisponible</b>Ce navigateur refuse l'enregistrement local : vos saisies seront perdues à la fermeture. Ouvrez l'application dans Safari (hors navigation privée).</div></div>`);
  const rem = backupReminder(S.meta, S.countActive());
  if (rem) banners.push(`<div class="banner warn"><div class="t"><b>Pensez à sauvegarder</b>${esc(rem)} Une sauvegarde protège vos données si le téléphone est perdu ou remplacé.<br><button class="btn small" data-go="#/sauvegarde">Sauvegarder maintenant</button></div></div>`);
  if (isIOS() && !isStandalone() && !app.preview) banners.push(`<div class="banner info"><div class="t"><b>Installez l'application</b>Sur l'écran d'accueil, elle s'ouvre en plein écran, fonctionne hors réseau et protège mieux vos données. Faites d'abord une sauvegarde : l'application installée ne voit pas les données saisies dans Safari.<br><button class="btn small ghost" data-go="#/aide">Voir comment faire</button></div></div>`);
  if (S.meta.demo) banners.push(`<div class="banner info"><div class="t"><b>Exploitation d'exemple (fictive)</b>Explorez librement. Pour démarrer avec vos vraies données : Plus › Sauvegarde › Effacer toutes les données.</div></div>`);

  const total = sum.croppedSurface;
  const bars = sum.crops.map(x => `<i style="width:${(x.surface / (total || 1)) * 100}%;background:${esc(x.crop.color)}"></i>`).join("");
  const legend = sum.crops.map(x => `<div>${cropDot(x.crop)}<span>${esc(x.crop.name)} <span class="muted small">· ${x.parcels} parc.</span></span><b>${fmtHa(x.surface)}</b><span class="muted small" style="width:48px;text-align:right">${fmt(pct(x.surface, total), 1)} %</span></div>`).join("");

  return {
    title: F.farm?.name || "CULTURES & GESTION", sub: "Tableau de bord",
    html: `${banners.join("")}
    <div class="grid2">
      <div class="kpi"><div class="v">${fmt(sum.totalSurface)}</div><div class="l">ha · surface totale</div></div>
      <div class="kpi"><div class="v">${sum.parcelCount}</div><div class="l">parcelle${sum.parcelCount > 1 ? "s" : ""}</div></div>
      <div class="kpi"><div class="v">${fmt(sum.croppedSurface)}</div><div class="l">ha assolés en ${c?.year ?? "–"}</div></div>
      <div class="kpi"><div class="v">${sum.crops.length}</div><div class="l">culture${sum.crops.length > 1 ? "s" : ""} en place</div></div>
    </div>
    <div class="section-t">Assolement · ${esc(c?.label || "")}</div>
    <div class="card">${sum.crops.length ? `<div class="bars">${bars}</div><div class="legend">${legend}</div>` :
      `<div class="empty"><b>Aucune culture affectée</b>Ajoutez vos parcelles et choisissez la culture de la campagne.<div class="btns"><button class="btn" data-go="#/parcelles">Voir les parcelles</button></div></div>`}</div>
    ${sum.withoutCrop.length && sum.parcelCount ? `<div class="section-t">À compléter</div><div class="list">${sum.withoutCrop.map(p => `<a class="row" href="#/parcelle/${p.id}" style="text-decoration:none;color:inherit"><div class="main"><b>${esc(p.name)}</b><span>Pas de culture pour ${esc(c?.label || "")}</span></div><span class="tag or">${fmtHa(p.surface)}</span><span class="chev">›</span></a>`).join("")}</div>` : ""}
    <div class="section-t">Prochaines étapes du logiciel</div>
    <div class="list">${SOON.map(([i, t, n]) => `<div class="row" style="cursor:default"><div class="ico off">${ICONS[i]}</div><div class="main"><b>${t}</b><span>Arrive à l'étape ${n}</span></div></div>`).join("")}</div>`,
    bind: root => root.addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (b) location.hash = b.dataset.go; }),
  };
}

// =====================================================================
// Parcelles
// =====================================================================
export function parcels(app) {
  const { farm: F } = app;
  const c = F.campaign, list = F.parcels, sum = F.summary();
  const row = p => {
    const pl = F.plotOf(p.id), cr = pl?.cropId ? F.crop(pl.cropId) : null;
    return `<a class="row" href="#/parcelle/${p.id}" style="text-decoration:none;color:inherit" data-q="${esc((p.code + " " + p.name + " " + (cr?.name || "")).toLowerCase())}">
      ${cropDot(cr)}<div class="main"><b>${p.code ? esc(p.code) + " · " : ""}${esc(p.name)}</b><span>${cr ? esc(cr.name) + (pl.variety ? " · " + esc(pl.variety) : "") : "Culture à choisir"}</span></div>
      <div class="end">${fmtHa(p.surface)}${pl?.surface != null && pl.surface !== p.surface ? `<small>${fmtHa(pl.surface)} cultivés</small>` : ""}</div><span class="chev">›</span></a>`;
  };
  return {
    title: "Parcelles", sub: `${sum.parcelCount} parcelle${sum.parcelCount > 1 ? "s" : ""} · ${fmtHa(sum.totalSurface)}`,
    html: list.length ? `${list.length > 6 ? `<div class="search">${ICONS.search}<input type="search" placeholder="Rechercher une parcelle ou une culture" data-search></div>` : ""}
      <div class="list" data-list>${list.map(row).join("")}</div>
      <p class="small muted" style="margin:10px 4px">Culture affichée : ${esc(c?.label || "")}. Touchez une parcelle pour la modifier.</p>`
      : `<div class="card empty"><b>Aucune parcelle</b>Ajoutez votre première parcelle avec le bouton +.<div class="btns"><button class="btn" data-add>Ajouter une parcelle</button></div></div>`,
    fab: () => parcelForm(app),
    bind: root => {
      root.querySelector("[data-add]")?.addEventListener("click", () => parcelForm(app));
      root.querySelector("[data-search]")?.addEventListener("input", e => {
        const q = e.target.value.trim().toLowerCase();
        root.querySelectorAll("[data-list] .row").forEach(r => { r.style.display = !q || r.dataset.q.includes(q) ? "" : "none"; });
      });
    },
  };
}

export function parcelDetail(app, id) {
  const { farm: F } = app;
  const p = app.store.get(id);
  if (!p) return { title: "Parcelle", back: "#/parcelles", html: `<div class="card empty"><b>Parcelle introuvable</b>Elle a peut-être été supprimée.</div>` };
  const c = F.campaign, pl = F.plotOf(id), cr = pl?.cropId ? F.crop(pl.cropId) : null, prev = c ? F.previousCrop(id) : null;
  const hist = F.history(id);
  return {
    title: p.name, sub: p.code ? `Code ${p.code}` : "Parcelle", back: "#/parcelles",
    html: `${lockedBanner(c)}<div class="grid2">
      <div class="kpi"><div class="v">${fmt(p.surface)}</div><div class="l">ha · surface de la parcelle</div></div>
      <div class="kpi"><div class="v">${fmt(pl ? F.plotSurface(pl) : null)}</div><div class="l">ha cultivés en ${c?.year ?? "–"}</div></div></div>
    <div class="section-t">${esc(c?.label || "Campagne")}</div>
    <div class="list">
      <div class="row" style="cursor:default">${cropDot(cr)}<div class="main"><b>${cr ? esc(cr.name) : "Culture à choisir"}</b><span>${pl?.variety ? "Variété : " + esc(pl.variety) : "Variété non renseignée"}</span></div></div>
      <div class="row" style="cursor:default"><div class="main"><b>Précédent cultural</b><span>${prev ? esc(prev.name) : "Non renseigné (campagnes précédentes)"}</span></div></div>
    </div>
    <div class="section-t">Historique des cultures</div>
    <div class="list">${hist.length ? hist.map(h => `<div class="row" style="cursor:default">${cropDot(h.crop)}<div class="main"><b>${esc(h.campaign.label)}</b><span>${h.crop ? esc(h.crop.name) : "Culture non choisie"}${h.plot.variety ? " · " + esc(h.plot.variety) : ""}</span></div><div class="end">${fmtHa(F.plotSurface(h.plot))}</div></div>`).join("") : `<div class="empty small">Pas encore d'historique.</div>`}</div>
    ${p.ref || p.notes ? `<div class="section-t">Informations</div><div class="card">${p.ref ? `<p style="margin:0 0 6px"><b>Référence :</b> ${esc(p.ref)}</p>` : ""}${p.notes ? `<p style="margin:0;white-space:pre-wrap">${esc(p.notes)}</p>` : ""}</div>` : ""}
    <div class="btns"><button class="btn" data-edit>Modifier</button><button class="btn danger" data-del>Supprimer la parcelle</button></div>
    <p class="small muted" style="margin:14px 4px">Les interventions, heures et dépenses de cette parcelle apparaîtront ici aux prochaines étapes.</p>`,
    bind: root => {
      root.querySelector("[data-edit]").onclick = () => parcelForm(app, p);
      root.querySelector("[data-del]").onclick = async () => {
        if (!(await confirmBox("Supprimer la parcelle ?", `« ${esc(p.name)} » et son assolement de toutes les campagnes seront supprimés.`, { ok: "Supprimer", danger: true }))) return;
        const ids = await F.removeParcel(p.id);
        location.hash = "#/parcelles";
        toast("Parcelle supprimée", { action: async () => { await app.store.undoRemove(ids); toast("Parcelle restaurée"); } });
      };
    },
  };
}

export function parcelForm(app, p = null) {
  const { farm: F } = app;
  const c = F.campaign, pl = p ? F.plotOf(p.id) : null, locked = !!c?.closed;
  const crops = F.visibleCrops();
  if (pl?.cropId && !crops.some(x => x.id === pl.cropId) && F.crop(pl.cropId)) crops.push(F.crop(pl.cropId));
  const body = `<form onsubmit="return false">
    ${field({ name: "name", label: "Nom de la parcelle", value: p?.name, required: true, placeholder: "Ex. : Les Grands Champs", attrs: 'autocomplete="off" maxlength="60"' })}
    ${field({ name: "code", label: "Code (facultatif)", value: p?.code, placeholder: "Ex. : P01", attrs: 'maxlength="12" autocomplete="off"' })}
    ${field({ name: "surface", label: "Surface de la parcelle", value: p?.surface, type: "decimal", suffix: "ha", required: true, placeholder: "0,00" })}
    <div class="section-t" style="margin-top:4px">${esc(c?.label || "Campagne")}</div>
    ${locked ? `<p class="small muted">Campagne clôturée : culture et variété non modifiables.</p>` : ""}
    ${field({ name: "cropId", label: "Culture", value: pl?.cropId || "", options: [{ value: "", label: "Pas encore choisie" }, ...crops.map(x => ({ value: x.id, label: x.name }))], attrs: locked ? "disabled" : "" })}
    ${field({ name: "variety", label: "Variété (facultatif)", value: pl?.variety, attrs: (locked ? "disabled " : "") + 'maxlength="40" autocomplete="off"' })}
    ${field({ name: "plotSurface", label: "Surface cultivée (facultatif)", value: pl?.surface, type: "decimal", suffix: "ha", help: "À remplir seulement si elle diffère de la surface de la parcelle.", attrs: locked ? "disabled" : "" })}
    <div class="section-t" style="margin-top:4px">Informations</div>
    ${field({ name: "ref", label: "Référence (facultatif)", value: p?.ref, help: "Par exemple votre numéro d'îlot ou une référence cadastrale, tel que vous le notez.", attrs: 'maxlength="60" autocomplete="off"' })}
    ${field({ name: "notes", label: "Notes (facultatif)", value: p?.notes, type: "textarea" })}
  </form>`;
  sheet({
    title: p ? "Modifier la parcelle" : "Nouvelle parcelle", body,
    actions: [{
      label: "Enregistrer", run: async ov => {
        const { values: v, ok } = readForm(ov, {
          name: { required: true },
          surface: { required: true, decimal: true, min: 0.01, max: 10000 },
          plotSurface: { decimal: true, min: 0.01, check: (x, all) => (x !== null && typeof all.surface === "number" && x > all.surface + 0.005 ? "La surface cultivée dépasse la surface de la parcelle." : null) },
        });
        if (!ok) return false;
        const dup = F.parcels.find(x => x.id !== p?.id && x.name.toLowerCase() === v.name.toLowerCase());
        if (dup && !(await confirmBox("Nom déjà utilisé", `Une parcelle s'appelle déjà « ${esc(v.name)} ». Enregistrer quand même ?`))) return false;
        const fields = { ...(p ? { id: p.id } : {}), name: v.name, code: v.code, surface: v.surface, ref: v.ref, notes: v.notes, archived: false };
        const saved = locked ? await app.store.save("parcel", fields)
          : await F.saveParcel(fields, { cropId: v.cropId, variety: v.variety, plotSurface: v.plotSurface });
        toast(p ? "Parcelle enregistrée" : "Parcelle ajoutée");
        if (!p) location.hash = "#/parcelle/" + saved.id;
      },
    }],
  });
}

// =====================================================================
// Cultures
// =====================================================================
export function crops(app) {
  const { farm: F } = app;
  const sum = Object.fromEntries(F.summary().crops.map(x => [x.crop.id, x.surface]));
  return {
    title: "Cultures", sub: "Liste commune à toutes les campagnes", back: "#/plus",
    html: `<div class="list">${F.crops.map(c => `<button class="row" data-id="${c.id}">${cropDot(c)}<div class="main"><b>${esc(c.name)}</b><span>${c.hidden ? "Masquée dans les listes" : sum[c.id] ? fmtHa(sum[c.id]) + " en " + (F.campaign?.year ?? "") : "Pas de surface cette campagne"}</span></div>${c.hidden ? '<span class="tag">masquée</span>' : ""}<span class="chev">›</span></button>`).join("")}</div>
    <div class="btns"><button class="btn ghost" data-add>Ajouter une culture</button></div>
    <p class="small muted" style="margin:12px 4px">Vous pouvez renommer une culture (par exemple « Blé » en « Blé tendre »), en ajouter (blé dur, pois…) ou masquer celles que vous ne cultivez pas.</p>`,
    fab: () => cropForm(app),
    bind: root => {
      root.querySelector("[data-add]").onclick = () => cropForm(app);
      root.querySelectorAll("[data-id]").forEach(b => (b.onclick = () => cropForm(app, F.crop(b.dataset.id))));
    },
  };
}
export function cropForm(app, c = null) {
  const { farm: F, store: S } = app;
  const used = c ? F.cropUsage(c.id) : 0;
  const color = c?.color || CROP_COLORS[F.crops.length % CROP_COLORS.length];
  const actions = [{
    label: "Enregistrer", run: async ov => {
      const { values: v, ok } = readForm(ov, { name: { required: true, check: x => (F.crops.some(o => o.id !== c?.id && o.name.toLowerCase() === x.toLowerCase()) ? "Cette culture existe déjà." : null) } });
      if (!ok) return false;
      await S.save("crop", { ...(c ? { id: c.id } : { order: F.crops.length }), name: v.name, color: v.color, hidden: v.hidden });
      toast(c ? "Culture enregistrée" : "Culture ajoutée");
    },
  }];
  if (c) actions.push({
    label: "Supprimer", cls: "danger", run: async () => {
      if (used) { await confirmBox("Culture utilisée", `« ${esc(c.name)} » est affectée à ${used} parcelle(s) sur l'ensemble des campagnes. Pour la retirer des listes sans perdre l'historique, cochez plutôt « Masquer ».`, { ok: "Compris" }); return false; }
      const ids = await S.remove(c.id);
      toast("Culture supprimée", { action: () => S.undoRemove(ids) });
    },
  });
  const ov = sheet({
    title: c ? "Modifier la culture" : "Nouvelle culture",
    body: `<form onsubmit="return false">${field({ name: "name", label: "Nom", value: c?.name, required: true, attrs: 'maxlength="40" autocomplete="off"' })}
      ${swatches("color", CROP_COLORS, color)}
      <label class="check"><input type="checkbox" name="hidden" ${c?.hidden ? "checked" : ""}> Masquer dans les listes de choix</label></form>`,
    actions,
  });
  bindSwatches(ov.el);
}

// =====================================================================
// Campagnes
// =====================================================================
export function campaigns(app) {
  const { farm: F } = app;
  const active = F.campaign;
  return {
    title: "Campagnes", sub: "Désignées par l'année de récolte", back: "#/plus",
    html: `<div class="list">${F.campaigns.map(c => {
      const s = F.summary(c);
      return `<button class="row" data-id="${c.id}"><div class="ico ${c.id === active?.id ? "" : "soft"}">${ICONS.flag}</div><div class="main"><b>${esc(c.label)}</b><span>${fmtDate(c.start)} → ${fmtDate(c.end)} · ${fmtHa(s.croppedSurface)} assolés</span></div>${c.id === active?.id ? '<span class="tag ok">en cours</span>' : ""}${c.closed ? '<span class="tag">clôturée</span>' : ""}<span class="chev">›</span></button>`;
    }).join("")}</div>
    <div class="btns"><button class="btn ghost" data-add>Nouvelle campagne</button></div>
    <p class="small muted" style="margin:12px 4px">Les dates proposées (1<sup>er</sup> septembre → 31 août) sont une convention modifiable. Les anciennes campagnes restent consultables : choisissez-en une pour l'afficher partout dans l'application.</p>`,
    fab: () => campaignNew(app),
    bind: root => {
      root.querySelector("[data-add]").onclick = () => campaignNew(app);
      root.querySelectorAll("[data-id]").forEach(b => (b.onclick = () => campaignSheet(app, app.store.get(b.dataset.id))));
    },
  };
}
export function campaignNew(app) {
  const { farm: F } = app;
  const years = F.campaigns.map(c => c.year);
  const next = years.length ? Math.max(...years) + 1 : defaultCampaignYear(todayISO());
  const src = F.campaign;
  sheet({
    title: "Nouvelle campagne",
    body: `<form onsubmit="return false">${field({ name: "year", label: "Année de récolte", value: next, type: "int", required: true, help: "Exemple : 2028 pour les cultures récoltées en 2028." })}
      ${src && F.plots(src.id).length ? `<label class="check"><input type="checkbox" name="copy" checked> Reprendre les parcelles de ${esc(src.label)} (cultures à choisir)</label>` : ""}</form>`,
    actions: [{
      label: "Créer la campagne", run: async ov => {
        const { values: v, ok } = readForm(ov, { year: { required: true, int: true, min: 2000, max: 2100, check: y => (years.includes(y) ? "Cette campagne existe déjà." : null) } });
        if (!ok) return false;
        const c = await F.createCampaign(v.year, { copyFrom: v.copy ? src.id : null });
        if (await confirmBox("Campagne créée", `Afficher maintenant ${esc(c.label)} dans toute l'application ?`, { ok: "Oui, l'afficher" })) await F.setActiveCampaign(c.id);
        toast(`${c.label} créée`);
      },
    }],
  });
}
export function campaignSheet(app, c) {
  const { farm: F, store: S } = app;
  const isActive = F.campaign?.id === c.id;
  const actions = [];
  if (!isActive) actions.push({ label: "Afficher cette campagne", run: async () => { await F.setActiveCampaign(c.id); toast(`${c.label} affichée`); } });
  actions.push({ label: "Enregistrer les dates", cls: "ghost", run: async ov => {
    const { values: v, ok } = readForm(ov, { label: { required: true }, start: { required: true }, end: { required: true, check: (e, a) => (e <= a.start ? "La fin doit être après le début." : null) } });
    if (!ok) return false;
    await S.save("campaign", { id: c.id, label: v.label, start: v.start, end: v.end }); toast("Campagne enregistrée");
  } });
  actions.push({ label: c.closed ? "Rouvrir la campagne" : "Clôturer la campagne", cls: "ghost", run: async () => {
    await S.save("campaign", { id: c.id, closed: !c.closed }); toast(c.closed ? "Campagne rouverte" : "Campagne clôturée");
  } });
  if (F.campaigns.length > 1) actions.push({ label: "Supprimer la campagne", cls: "danger", run: async () => {
    const n = F.campaignUsage(c.id);
    if (!(await confirmBox("Supprimer la campagne ?", `${esc(c.label)} et son assolement${n ? ` (${n} parcelle(s) avec une culture)` : ""} seront supprimés. Les parcelles elles-mêmes sont conservées.`, { ok: "Supprimer", danger: true }))) return false;
    const ids = await S.remove([c.id, ...S.list("plot", p => p.campaignId === c.id).map(p => p.id)]);
    if (isActive) await F.setActiveCampaign(F.campaigns[0]?.id);
    toast("Campagne supprimée", { action: () => S.undoRemove(ids) });
  } });
  sheet({
    title: c.label,
    body: `<form onsubmit="return false">${field({ name: "label", label: "Nom affiché", value: c.label, required: true, attrs: 'maxlength="40"' })}
      <div class="grid2">${field({ name: "start", label: "Début", value: c.start, type: "date", required: true })}${field({ name: "end", label: "Fin", value: c.end, type: "date", required: true })}</div>
      ${c.closed ? `<p class="small muted">Campagne clôturée : son assolement est en consultation seule.</p>` : ""}</form>`,
    actions,
  });
}

// =====================================================================
// Mon exploitation et préférences
// =====================================================================
export function farmView(app) {
  const { farm: F, store: S } = app;
  const f = F.farm || {};
  return {
    title: "Mon exploitation", back: "#/plus",
    html: `<div class="card"><form onsubmit="return false" data-form>
      ${field({ name: "name", label: "Nom de l'exploitation", value: f.name, required: true, attrs: 'maxlength="80"' })}
      ${field({ name: "town", label: "Commune (facultatif)", value: f.town, attrs: 'maxlength="60"' })}
      <button class="btn block" data-save>Enregistrer</button></form></div>
    <div class="section-t">Préférences de cet appareil</div>
    <div class="card"><form onsubmit="return false">
      ${field({ name: "theme", label: "Apparence", value: S.meta.theme || "auto", options: [{ value: "auto", label: "Automatique (comme l'iPhone)" }, { value: "light", label: "Claire" }, { value: "dark", label: "Sombre" }] })}
      ${field({ name: "every", label: "Rappel de sauvegarde", value: S.meta.backupEveryDays || 7, options: [3, 7, 14, 30].map(n => ({ value: n, label: `Tous les ${n} jours` })) })}
    </form></div>`,
    bind: root => {
      root.querySelector("[data-save]").onclick = async () => {
        const { values: v, ok } = readForm(root.querySelector("[data-form]"), { name: { required: true } });
        if (!ok) return;
        await S.save("farm", { ...(f.id ? { id: f.id } : {}), name: v.name, town: v.town }); toast("Exploitation enregistrée");
      };
      root.querySelector('[name="theme"]').onchange = async e => { await S.setMeta("theme", e.target.value); app.applyTheme(); };
      root.querySelector('[name="every"]').onchange = async e => { await S.setMeta("backupEveryDays", +e.target.value); toast("Rappel enregistré"); };
    },
  };
}

// =====================================================================
// Sauvegarde, restauration et protection des données
// =====================================================================
export async function shareOrDownload(blob, name) {
  const file = new File([blob], name, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return "shared"; }
    catch (e) { if (e.name === "AbortError") return "cancelled"; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  return "downloaded";
}

export async function doBackup(app) {
  const data = await buildBackup(app.store);
  if (app.preview) {
    // L'aperçu de test est affiché dans un cadre qui bloque les téléchargements : on propose de copier le contenu.
    const text = JSON.stringify(data);
    const s = sheet({
      title: "Sauvegarde (version de test)",
      body: `<p class="small" style="margin-top:0">Dans la version de test, le téléchargement de fichiers est bloqué. Il fonctionnera normalement dans la version publiée. En attendant, vous pouvez copier la sauvegarde puis la coller dans une note.</p>
        <textarea readonly id="bk_text" style="min-height:140px;font-size:12px">${esc(text)}</textarea>`,
      actions: [{ label: "Copier la sauvegarde", run: async () => {
        try { await navigator.clipboard.writeText(text); toast("Sauvegarde copiée"); }
        catch { const t = s.el.querySelector("#bk_text"); t.focus(); t.select(); toast("Sélectionnez le texte puis Copier"); return false; }
        await app.store.setMeta("lastBackupAt", data.exportedAt); await app.store.setMeta("changesSinceBackup", 0);
      } }],
    });
    return true;
  }
  const res = await shareOrDownload(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }), backupFileName());
  if (res === "cancelled") { toast("Sauvegarde annulée : aucun fichier enregistré."); return false; }
  await app.store.setMeta("lastBackupAt", data.exportedAt);
  await app.store.setMeta("changesSinceBackup", 0);
  toast(res === "shared" ? "Sauvegarde créée. Choisissez « Enregistrer dans Fichiers » si ce n'est pas fait." : "Sauvegarde téléchargée");
  app.render();
  return true;
}

export function pickBackupFile(app) {
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = ".json,application/json";
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    let data;
    try { data = JSON.parse(await f.text()); } catch { return confirmBox("Fichier illisible", "Ce fichier n'est pas une sauvegarde valide (format JSON attendu).", { ok: "Compris" }); }
    const v = await validateBackup(data);
    if (!v.ok) return confirmBox("Restauration impossible", v.errors.map(esc).join("<br>"), { ok: "Compris" });
    const labels = { parcel: "parcelles", crop: "cultures", campaign: "campagnes", plot: "affectations de culture", farm: "exploitation" };
    const counts = Object.entries(v.summary.counts).map(([k, n]) => `${n} ${labels[k] || k}`).join(", ");
    const hasData = app.store.countActive() > 0;
    sheet({
      title: "Restaurer cette sauvegarde ?",
      body: `<div class="card"><p style="margin:0 0 6px"><b>${esc(v.summary.farmName || "Exploitation")}</b></p>
        <p class="small muted" style="margin:0">Sauvegarde du ${fmtDateTime(v.summary.exportedAt)}<br>${esc(counts)}</p></div>
        ${v.warnings.length ? `<p class="small muted">${v.warnings.map(esc).join("<br>")}</p>` : ""}
        <p class="small" style="margin-top:14px"><b>Remplacer</b> : les données de ce téléphone sont remplacées par celles du fichier.<br><b>Fusionner</b> : pour chaque fiche, la version la plus récente est gardée (utile pour réunir deux appareils).</p>
        <p class="small muted">Une copie de sécurité de l'état actuel est faite automatiquement avant : vous pourrez revenir en arrière.</p>`,
      actions: [
        { label: "Remplacer par la sauvegarde", run: async () => {
          if (hasData && !(await confirmBox("Remplacer les données ?", "Toutes les données actuelles de ce téléphone seront remplacées.", { ok: "Remplacer", danger: true }))) return false;
          const n = await restoreBackup(app.store, data, "replace"); toast(`Sauvegarde restaurée (${n} fiches)`); location.hash = "#/accueil"; app.render();
        } },
        ...(hasData ? [{ label: "Fusionner avec mes données", cls: "ghost", run: async () => {
          const n = await restoreBackup(app.store, data, "merge"); toast(n ? `${n} fiche(s) mises à jour` : "Rien de plus récent dans ce fichier"); app.render();
        } }] : []),
      ],
    });
  };
  inp.click();
}

export function backupView(app) {
  const { store: S } = app;
  const rem = backupReminder(S.meta, S.countActive());
  return {
    title: "Sauvegarde et données", back: "#/plus",
    html: `${rem ? `<div class="banner warn"><div class="t"><b>Sauvegarde conseillée</b>${esc(rem)}</div></div>` : ""}
    <div class="card"><div class="row" style="padding:0 0 12px;cursor:default;border-bottom:1px solid var(--line)"><div class="ico">${ICONS.save}</div><div class="main"><b>Dernière sauvegarde</b><span>${fmtDateTime(S.meta.lastBackupAt)}</span></div></div>
      <p class="small muted">${S.meta.changesSinceBackup || 0} modification(s) depuis · ${S.countActive()} fiche(s) au total</p>
      <div class="btns"><button class="btn gold" data-backup>Créer une sauvegarde</button><button class="btn ghost" data-restore>Restaurer une sauvegarde</button></div></div>
    <div class="section-t">Comment bien sauvegarder sur iPhone</div>
    <div class="card"><ol class="steps"><li>Touchez <b>Créer une sauvegarde</b>.</li><li>Dans le menu de partage, choisissez <b>Enregistrer dans Fichiers</b>, puis un dossier <b>iCloud Drive</b> (par exemple « CULTURES & GESTION »).</li><li>Pour restaurer, sur ce téléphone ou un nouveau : <b>Restaurer une sauvegarde</b>, puis choisissez le fichier.</li></ol>
      <p class="small muted" style="margin:0">Le fichier contient toutes vos données et une empreinte de contrôle : un fichier abîmé ou modifié est refusé.</p></div>
    <div class="section-t">Protection sur cet appareil</div>
    <div class="list" data-status><div class="row" style="cursor:default"><div class="main"><b>Vérification…</b></div></div></div>
    <div class="section-t">Copies de sécurité internes</div>
    <div class="list" data-snaps><div class="row" style="cursor:default"><div class="main"><span>Chargement…</span></div></div></div>
    <p class="small muted" style="margin:8px 4px">L'application garde jusqu'à 8 copies sur ce téléphone (une par jour et avant chaque restauration). Elles ne remplacent pas une sauvegarde dans Fichiers : si le téléphone est perdu, elles le sont aussi.</p>
    <div class="section-t">Zone sensible</div>
    <div class="card"><p class="small" style="margin-top:0">Efface toutes les fiches de ce téléphone (une copie interne est faite avant).</p><button class="btn danger block" data-wipe>Effacer toutes les données</button></div>`,
    bind: async root => {
      root.querySelector("[data-backup]").onclick = () => doBackup(app);
      root.querySelector("[data-restore]").onclick = () => pickBackupFile(app);
      root.querySelector("[data-wipe]").onclick = async () => {
        if (!(await confirmBox("Effacer toutes les données ?", "Toutes les parcelles, cultures et campagnes de ce téléphone seront effacées. Faites une sauvegarde avant si vous voulez pouvoir les retrouver.", { ok: "Tout effacer", danger: true }))) return;
        if (!(await confirmBox("Dernière confirmation", "Cette action efface vraiment tout. Continuer ?", { ok: "Oui, tout effacer", danger: true }))) return;
        await S.wipe(); toast("Données effacées"); location.hash = "#/accueil"; app.render();
      };
      // État de la protection
      let persisted = null, est = null;
      try { persisted = await navigator.storage?.persisted?.(); est = await navigator.storage?.estimate?.(); } catch {}
      const ok = (b, t, d, cls) => `<div class="row" style="cursor:default"><div class="main"><b>${t}</b><span>${d}</span></div><span class="tag ${cls}">${b}</span></div>`;
      root.querySelector("[data-status]").innerHTML =
        ok(S.db.kind === "indexeddb" ? "OK" : "Non", "Enregistrement local", S.db.kind === "indexeddb" ? "Chaque saisie est enregistrée immédiatement" : "Indisponible : données perdues à la fermeture", S.db.kind === "indexeddb" ? "ok" : "red") +
        ok(isStandalone() ? "Oui" : "Non", "Installée sur l'écran d'accueil", isStandalone() ? "Protection renforcée des données" : `Recommandé : <button class="link" data-go="#/aide">voir comment</button>`, isStandalone() ? "ok" : "or") +
        ok(persisted ? "Oui" : persisted === false ? "Non" : "?", "Stockage durable demandé", persisted ? "Le navigateur s'engage à conserver les données" : "Le navigateur peut décider seul ; la sauvegarde reste indispensable", persisted ? "ok" : "or") +
        (est?.usage ? ok(fmt(est.usage / 1048576, 1) + " Mo", "Espace utilisé", "Sur ce téléphone", "ok") : "");
      root.querySelector("[data-go]")?.addEventListener("click", () => (location.hash = "#/aide"));
      const snaps = await S.listSnapshots();
      const box = root.querySelector("[data-snaps]");
      box.innerHTML = snaps.length ? snaps.map(s => `<button class="row" data-snap="${s.id}"><div class="main"><b>${fmtDateTime(s.at)}</b><span>${esc(s.reason)} · ${s.count} fiche(s)</span></div><span class="chev">›</span></button>`).join("") : `<div class="empty small">Aucune copie pour l'instant.</div>`;
      box.querySelectorAll("[data-snap]").forEach(b => (b.onclick = async () => {
        if (!(await confirmBox("Revenir à cette copie ?", "Les données actuelles seront remplacées par celles de cette copie (l'état actuel est lui-même copié avant).", { ok: "Revenir à cette copie", danger: true }))) return;
        await S.restoreSnapshot(b.dataset.snap); toast("Copie restaurée"); app.render();
      }));
    },
  };
}

// =====================================================================
// Menu « Plus », saisie rapide, planning (à venir), aide
// =====================================================================
export function more(app) {
  const rem = backupReminder(app.store.meta, app.store.countActive());
  const item = (href, icon, t, d, extra = "") => `<a class="row" href="${href}" style="text-decoration:none;color:inherit"><div class="ico">${ICONS[icon]}</div><div class="main"><b>${t}</b><span>${d}</span></div>${extra}<span class="chev">›</span></a>`;
  return {
    title: "Plus", sub: "Réglages et données",
    html: `<div class="section-t">Exploitation</div><div class="list">
      ${item("#/cultures", "wheat", "Cultures", "Blé, orge, colza, tournesol, maïs, betteraves, sorgho…")}
      ${item("#/campagnes", "flag", "Campagnes", "2026, 2027, 2028… et anciennes campagnes")}
      ${item("#/exploitation", "farm", "Mon exploitation", "Nom, commune, apparence, rappel")}</div>
    <div class="section-t">Données</div><div class="list">
      ${item("#/sauvegarde", "save", "Sauvegarde et restauration", "Fichier JSON, copies internes", rem ? '<span class="tag or">à faire</span>' : "")}</div>
    <div class="section-t">Aide</div><div class="list">
      ${item("#/aide", "info", "Installer sur l'iPhone et aide", "Écran d'accueil, hors réseau, à propos")}</div>
    <div class="section-t">Bientôt</div><div class="list">${SOON.map(([i, t, n]) => `<div class="row" style="cursor:default"><div class="ico off">${ICONS[i]}</div><div class="main"><b>${t}</b><span>Étape ${n}</span></div></div>`).join("")}</div>
    <p class="ver">CULTURES &amp; GESTION · version ${APP_VERSION}</p>`,
  };
}

export function quickAdd(app) {
  const opt = (k, icon, t, d, on = true) => `<button class="row" ${on ? `data-q="${k}"` : 'disabled style="cursor:default"'}><div class="ico ${on ? "" : "off"}">${ICONS[icon]}</div><div class="main"><b>${t}</b><span>${d}</span></div>${on ? '<span class="chev">›</span>' : ""}</button>`;
  const s = sheet({
    title: "Saisir",
    body: `<div class="list">${opt("parcel", "parc", "Une parcelle", "Nom, surface, culture de la campagne")}${opt("crop", "wheat", "Une culture", "Ajouter à la liste")}${opt("campaign", "flag", "Une campagne", "Préparer la campagne suivante")}</div>
      <div class="section-t">Bientôt</div><div class="list">${opt("", "cal", "Une tâche au planning", "Étape 2", false)}${opt("", "journal", "Une intervention", "Étape 2", false)}${opt("", "clock", "Des heures", "Étape 3", false)}${opt("", "eur", "Une dépense", "Étape 4", false)}</div>`,
  });
  s.el.addEventListener("click", e => {
    const b = e.target.closest("[data-q]"); if (!b) return;
    s.close();
    ({ parcel: () => parcelForm(app), crop: () => cropForm(app), campaign: () => campaignNew(app) })[b.dataset.q]();
  });
}

export function planning() {
  return {
    title: "Planning", sub: "Arrive à l'étape 2",
    html: `<div class="card empty"><div class="ico" style="margin:0 auto 12px">${ICONS.cal}</div><b>Le planning des travaux arrive à l'étape 2</b>
      Vue par semaine, tâches par parcelle, intervenant, matériel et statut, puis journal des interventions et récoltes.</div>`,
  };
}

export function help(app) {
  return {
    title: "Installer et aide", back: "#/plus",
    html: `<div class="section-t">Installer sur l'écran d'accueil de l'iPhone</div>
    <div class="card"><ol class="steps"><li>Ouvrez l'adresse de l'application dans <b>Safari</b>.</li><li>Touchez le bouton <b>Partager</b> ${ICONS.share.replace("<svg", '<svg style="width:18px;height:18px;vertical-align:-3px"')} en bas de l'écran.</li><li>Faites défiler (ou touchez <b>Plus</b>) et choisissez <b>Sur l'écran d'accueil</b>.</li><li>Vérifiez que <b>Ouvrir comme app web</b> est activé, puis touchez <b>Ajouter</b>.</li><li>Ouvrez désormais l'application avec l'icône <b>C&amp;G</b>.</li></ol>
    <p class="small muted" style="margin:0">${isStandalone() ? "✓ L'application est déjà installée sur cet appareil." : "Installée, elle s'ouvre en plein écran, fonctionne sans réseau et ses données sont mieux protégées."}</p></div>
    ${!isStandalone() && !app.preview && app.store.countActive() ? `<div class="banner warn" style="margin-top:12px"><div class="t"><b>Vous avez déjà des données dans Safari</b>Sur iPhone, l'application installée a son propre espace : elle ne voit pas ce que vous avez saisi dans Safari. Avant d'installer, faites une <b>sauvegarde</b>, puis restaurez-la dans l'application installée.<br><button class="btn small" data-go="#/sauvegarde">Sauvegarder maintenant</button></div></div>` : ""}
    ${app.preview ? `<div class="banner warn" style="margin-top:12px"><div class="t"><b>Version de test</b>Vous utilisez l'aperçu de test. L'installation sur l'écran d'accueil et l'usage hors réseau fonctionneront avec la version publiée sur GitHub Pages. Les données saisies ici ne seront pas transférées automatiquement : utilisez une sauvegarde.</div></div>` : ""}
    <div class="section-t">Vos données</div>
    <div class="card small"><p style="margin-top:0">Vos données restent <b>sur votre téléphone</b> : pas de compte, pas de serveur, rien n'est envoyé sur Internet. C'est aussi pourquoi la <b>sauvegarde régulière</b> dans Fichiers ou iCloud Drive est importante.</p>
    <p style="margin-bottom:0">Les calculs sont des indicateurs de gestion établis à partir de vos saisies. Ils ne remplacent ni votre comptabilité, ni l'avis de votre conseiller, et l'application ne constitue pas un registre réglementaire.</p></div>
    <p class="ver">CULTURES &amp; GESTION · La gestion agricole, simplement. · version ${APP_VERSION}</p>`,
    bind: root => root.querySelector("[data-go]")?.addEventListener("click", e => (location.hash = e.currentTarget.dataset.go)),
  };
}
