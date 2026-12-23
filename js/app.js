// Démarrage de l'application : stockage, navigation, barre du haut, onglets, premier lancement.
import { openDB } from "./db.js";
import { Store } from "./store.js";
import { Farm } from "./model.js";
import { LOGO } from "./brand.js";
import { esc, todayISO } from "./util.js";
import { defaultCampaignYear } from "./calc.js";
import { ICONS, sheet, toast, field, readForm } from "./ui.js";
import { backupReminder } from "./backup.js";
import * as V from "./views.js";

const ROUTES = {
  accueil: V.dashboard, planning: V.planning, parcelles: V.parcels, parcelle: V.parcelDetail, plus: V.more,
  cultures: V.crops, campagnes: V.campaigns, exploitation: V.farmView, sauvegarde: V.backupView, aide: V.help,
};
const TAB_OF = { accueil: "accueil", planning: "planning", parcelles: "parcelles", parcelle: "parcelles" };

const app = {
  store: null, farm: null, preview: !!window.CG_PREVIEW,
  applyTheme() {
    const t = this.store?.meta.theme;
    if (t && t !== "auto") document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  },
  render() { render(); },
};
window.cgApp = app; // utile pour les tests automatiques

async function start() {
  const db = await openDB();
  app.store = await new Store(db).load();
  app.farm = new Farm(app.store);
  app.applyTheme();
  app.store.on(() => render());
  window.addEventListener("hashchange", () => { render(); scrollTo(0, 0); });
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch {}
  try { await app.store.dailySnapshot(); } catch (e) { console.warn(e); }
  if (!app.preview && "serviceWorker" in navigator && location.protocol !== "file:") registerSW();
  render();
}

// Hors ligne et mises à jour. Sur iPhone, l'application installée revient souvent de l'arrière-plan
// sans être rechargée : on vérifie donc les mises à jour à chaque retour au premier plan.
async function registerSW() {
  let reg;
  try { reg = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }); }
  catch (e) { return console.warn("Service worker :", e); }
  const offer = w => {
    if (!w || !navigator.serviceWorker.controller) return; // première installation : rien à proposer
    toast("Nouvelle version de l'application disponible.", {
      label: "Mettre à jour", ms: 120000,
      action: () => { reloading = true; w.postMessage("skipWaiting"); },
    });
  };
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (reloading) location.reload(); });
  if (reg.waiting) offer(reg.waiting);
  reg.addEventListener("updatefound", () => {
    const w = reg.installing;
    w?.addEventListener("statechange", () => { if (w.state === "installed") offer(w); });
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (reg.waiting) offer(reg.waiting); else reg.update().catch(() => {});
  });
}

function welcome(root) {
  const y = defaultCampaignYear(todayISO());
  root.innerHTML = `<div class="welcome">
    <div class="logo">${LOGO}</div>
    <h1>CULTURES <i>&amp;</i> GESTION</h1><div class="slogan">La gestion agricole, simplement.</div>
    <div class="card"><h2 class="serif" style="font-size:21px;margin-bottom:14px">Créer mon exploitation</h2>
      <form onsubmit="return false" data-form>
      ${field({ name: "farmName", label: "Nom de l'exploitation", required: true, placeholder: "Ex. : EARL des Trois Chênes", attrs: 'maxlength="80" autocomplete="organization"' })}
      ${field({ name: "town", label: "Commune (facultatif)", attrs: 'maxlength="60"' })}
      ${field({ name: "year", label: "Campagne en cours (année de récolte)", value: y, options: [y - 1, y, y + 1].map(v => ({ value: v, label: "Campagne " + v })) })}
      <button class="btn gold block" data-start>Commencer</button></form>
      <p class="small muted" style="margin:12px 0 0">Vos données restent sur ce téléphone. Aucun compte n'est nécessaire.</p></div>
    <div class="alt"><button data-demo>Découvrir avec une exploitation d'exemple</button></div>
    <div class="alt"><button data-restore>J'ai déjà une sauvegarde : la restaurer</button></div>
  </div>`;
  root.querySelector("[data-start]").onclick = async () => {
    const { values: v, ok } = readForm(root.querySelector("[data-form]"), { farmName: { required: true } });
    if (!ok) return;
    await app.farm.setup({ farmName: v.farmName, town: v.town, year: +v.year });
    location.hash = "#/parcelles"; render();
    toast("Exploitation créée. Ajoutez vos parcelles avec le bouton +.");
  };
  root.querySelector("[data-demo]").onclick = async () => { await app.farm.loadDemo(); location.hash = "#/accueil"; render(); };
  root.querySelector("[data-restore]").onclick = () => V.pickBackupFile(app);
}

let renderQueued = false;
function render() {
  if (renderQueued) return; renderQueued = true;
  queueMicrotask(async () => {
    renderQueued = false;
    const root = document.getElementById("app");
    if (!app.farm.farm) { document.body.classList.add("is-welcome"); return welcome(root); }
    document.body.classList.remove("is-welcome");
    const [name = "accueil", param] = location.hash.replace(/^#\/?/, "").split("/");
    const viewFn = ROUTES[name] || V.dashboard;
    const v = viewFn(app, param);
    const c = app.farm.campaign;
    const rem = backupReminder(app.store.meta, app.store.countActive());
    const tab = TAB_OF[name] || (name === "accueil" || !ROUTES[name] ? "accueil" : "plus");
    root.innerHTML = `
      <header class="top">
        ${v.back ? `<button class="back" data-back aria-label="Retour">‹</button>` : `<div class="logo">${LOGO}</div>`}
        <div class="title"><b>${esc(v.title)}</b>${v.sub ? `<small>${esc(v.sub)}</small>` : ""}</div>
        ${c ? `<button class="chip-camp" data-camp aria-label="Changer de campagne">${c.year}</button>` : ""}
      </header>
      <main id="view">${v.html}</main>
      ${v.fab ? `<button class="fab" data-fab aria-label="Ajouter">+</button>` : ""}
      <nav class="tabs" aria-label="Navigation principale">
        <a href="#/accueil" class="${tab === "accueil" ? "on" : ""}">${ICONS.home}Accueil</a>
        <a href="#/planning" class="${tab === "planning" ? "on" : ""}">${ICONS.cal}Planning</a>
        <a href="#/saisir" class="plus" data-quick><span class="round">${ICONS.plus}</span>Saisir</a>
        <a href="#/parcelles" class="${tab === "parcelles" ? "on" : ""}">${ICONS.parc}Parcelles</a>
        <a href="#/plus" class="${tab === "plus" ? "on" : ""}">${rem ? '<span class="badge"></span>' : ""}${ICONS.more}Plus</a>
      </nav>`;
    root.querySelector("[data-back]")?.addEventListener("click", () => (history.length > 1 ? history.back() : (location.hash = v.back)));
    root.querySelector("[data-fab]")?.addEventListener("click", v.fab);
    root.querySelector("[data-quick]").addEventListener("click", e => { e.preventDefault(); V.quickAdd(app); });
    root.querySelector("[data-camp]")?.addEventListener("click", campaignPicker);
    await v.bind?.(root.querySelector("#view"));
  });
}

function campaignPicker() {
  const F = app.farm, cur = F.campaign;
  const s = sheet({
    title: "Campagne affichée",
    body: `<div class="list">${F.campaigns.map(c => `<button class="row" data-id="${c.id}"><div class="ico ${c.id === cur.id ? "" : "soft"}">${ICONS.flag}</div><div class="main"><b>${esc(c.label)}</b><span>${c.closed ? "Clôturée · consultation" : "En cours"}</span></div>${c.id === cur.id ? '<span class="tag ok">affichée</span>' : ""}</button>`).join("")}</div>
      <div class="btns"><button class="btn ghost" data-manage>Gérer les campagnes</button></div>`,
  });
  s.el.addEventListener("click", async e => {
    const b = e.target.closest("[data-id]");
    if (b) { s.close(); await F.setActiveCampaign(b.dataset.id); toast(app.store.get(b.dataset.id).label + " affichée"); }
    if (e.target.closest("[data-manage]")) { s.close(); location.hash = "#/campagnes"; }
  });
}

start().catch(e => {
  console.error(e);
  document.getElementById("app").innerHTML = `<div style="padding:24px"><h2>Impossible de démarrer</h2><p>${esc(e.message)}</p></div>`;
});
