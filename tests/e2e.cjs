// Test de bout en bout dans un navigateur (iPhone simulé). Lancer : node tests/e2e.cjs (serveur sur :8765)
const { chromium, devices } = require("playwright");
const fs = require("fs");
const URL = process.env.CG_URL || "http://localhost:8765/";
const SHOTS = process.env.CG_SHOTS || "/tmp/cg/shots";
fs.mkdirSync(SHOTS, { recursive: true });
let n = 0, fails = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("ÉCHEC :", m); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices["iPhone 13"], acceptDownloads: true });
  const p = await ctx.newPage();
  const errors = []; p.on("pageerror", e => errors.push(e.message)); p.on("console", m => m.type() === "error" && errors.push(m.text()));
  const shot = async name => p.screenshot({ path: `${SHOTS}/${name}.png` });
  const wait = ms => p.waitForTimeout(ms);
  const tapText = async t => { await p.getByText(t, { exact: true }).first().click(); await wait(250); };

  await p.goto(URL); await wait(800);
  ok(await p.isVisible("text=Créer mon exploitation"), "écran de bienvenue");
  await shot("01-bienvenue");
  await tapText("Commencer");
  ok(await p.isVisible("text=Ce champ est obligatoire."), "nom obligatoire");
  await p.fill("#f_farmName", "EARL des Trois Chênes");
  await tapText("Commencer"); await wait(400);
  ok(await p.isVisible("text=Aucune parcelle"), "liste parcelles vide");

  // Ajout de parcelle avec erreurs de saisie
  await p.click("[data-fab]"); await wait(300);
  await p.fill("#f_name", "Les Grands Champs");
  await p.fill("#f_surface", "dix");
  await tapText("Enregistrer");
  ok(await p.isVisible("text=Entrez un nombre, par exemple 12,5."), "surface invalide refusée");
  await p.fill("#f_surface", "18,5");
  await p.selectOption("#f_cropId", { label: "Blé" });
  await p.fill("#f_variety", "Variété A");
  await p.fill("#f_plotSurface", "19");
  await tapText("Enregistrer");
  ok(await p.isVisible("text=La surface cultivée dépasse la surface de la parcelle."), "surface cultivée > parcelle refusée");
  await p.fill("#f_plotSurface", "");
  await shot("02-formulaire-parcelle");
  await tapText("Enregistrer"); await wait(500);
  ok(p.url().includes("#/parcelle/"), "fiche parcelle ouverte");
  ok(await p.isVisible("text=Variété : Variété A"), "variété enregistrée");

  // Deuxième parcelle via « Saisir »
  await p.click("[data-quick]"); await wait(300);
  await tapText("Une parcelle");
  await p.fill("#f_name", "La Butte"); await p.fill("#f_surface", "12.3");
  await p.selectOption("#f_cropId", { label: "Orge" });
  await tapText("Enregistrer"); await wait(400);

  // Rechargement : les données persistent
  await p.goto(URL + "#/accueil"); await wait(800);
  const kpi = await p.textContent(".kpi .v");
  ok(kpi.replace(/\s/g, "") === "30,80", "surface totale 30,80 ha après rechargement (lu : " + kpi + ")");
  ok(await p.isVisible("text=Pensez à sauvegarder"), "rappel de sauvegarde affiché");
  await shot("03-tableau-de-bord");

  // Sauvegarde (téléchargement)
  await p.goto(URL + "#/sauvegarde"); await wait(600);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("[data-backup]")]);
  const file = SHOTS + "/" + dl.suggestedFilename(); await dl.saveAs(file);
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  ok(data.format === "cultures-gestion-sauvegarde" && data.counts.parcel === 2, "fichier de sauvegarde complet");
  ok(/^CulturesGestion_sauvegarde_\d{4}-\d{2}-\d{2}_\d{2}h\d{2}\.json$/.test(dl.suggestedFilename()), "nom du fichier");
  await wait(400);
  await p.goto(URL + "#/accueil"); await wait(500);
  ok(!(await p.isVisible("text=Pensez à sauvegarder")), "rappel disparu après sauvegarde");

  // Suppression + annulation
  await p.goto(URL + "#/parcelles"); await wait(400);
  await p.getByText("La Butte").first().click(); await wait(400);
  await tapText("Supprimer la parcelle"); await tapText("Supprimer"); await wait(400);
  ok(await p.isVisible("text=Parcelle supprimée"), "suppression avec annulation proposée");
  await p.click(".toast button"); await wait(400);
  ok(await p.isVisible("text=La Butte"), "annulation : parcelle restaurée");

  // Nouvelle campagne + changement
  await p.goto(URL + "#/campagnes"); await wait(400);
  await tapText("Nouvelle campagne");
  const y = await p.inputValue("#f_year");
  await tapText("Créer la campagne"); await wait(300);
  await tapText("Oui, l'afficher"); await wait(500);
  ok((await p.textContent(".chip-camp")).trim() === y, "nouvelle campagne affichée");
  await p.goto(URL + "#/parcelles"); await wait(400);
  ok(await p.isVisible("text=Culture à choisir"), "cultures à choisir dans la nouvelle campagne");
  await p.getByText("Les Grands Champs").first().click(); await wait(400);
  ok(await p.isVisible("text=Blé"), "précédent cultural / historique affiche le blé");
  await shot("04-fiche-parcelle-nouvelle-campagne");
  // ancienne campagne accessible
  await p.click("[data-camp]"); await wait(300);
  await p.locator(".overlay").getByText("Campagne " + (Number(y) - 1)).first().click(); await wait(500);
  await p.goto(URL + "#/accueil"); await wait(400);
  ok((await p.textContent(".kpi:nth-child(3) .v")).replace(/\s/g, "") === "30,80", "ancienne campagne intacte");

  // Restauration du fichier : remplace (on modifie d'abord)
  await p.goto(URL + "#/parcelles"); await wait(300);
  await p.click("[data-fab]"); await wait(300);
  await p.fill("#f_name", "À effacer"); await p.fill("#f_surface", "1"); await tapText("Enregistrer"); await wait(400);
  await p.goto(URL + "#/sauvegarde"); await wait(500);
  const [chooser] = await Promise.all([p.waitForEvent("filechooser"), p.click("[data-restore]")]);
  await chooser.setFiles(file); await wait(500);
  ok(await p.isVisible("text=Restaurer cette sauvegarde ?"), "aperçu de la sauvegarde");
  await shot("05-restauration");
  await tapText("Remplacer par la sauvegarde"); await wait(300);
  await p.getByRole("button", { name: "Remplacer", exact: true }).click(); await wait(700);
  await p.goto(URL + "#/parcelles"); await wait(400);
  ok(!(await p.isVisible("text=À effacer")) && (await p.isVisible("text=La Butte")), "restauration : état de la sauvegarde");
  ok((await p.textContent(".chip-camp")).trim() === String(Number(y) - 1), "campagne active restaurée");

  // Fichier modifié refusé
  const bad = JSON.parse(fs.readFileSync(file, "utf8")); bad.records[0].name = "trafiqué";
  fs.writeFileSync(SHOTS + "/bad.json", JSON.stringify(bad));
  await p.goto(URL + "#/sauvegarde"); await wait(500);
  const [ch2] = await Promise.all([p.waitForEvent("filechooser"), p.click("[data-restore]")]);
  await ch2.setFiles(SHOTS + "/bad.json"); await wait(500);
  ok(await p.isVisible("text=Restauration impossible"), "fichier modifié refusé");
  await p.keyboard.press("Escape"); await wait(200);
  await p.evaluate(() => document.querySelectorAll(".overlay").forEach(o => o.remove()));
  ok((await p.$$("[data-snap]")).length >= 1, "copies internes listées");
  await shot("06-sauvegarde");

  // Exemple + écrans divers
  const p2 = await (await b.newContext({ ...devices["iPhone 13"] })).newPage();
  p2.on("pageerror", e => errors.push(e.message));
  await p2.goto(URL); await wait(600);
  await p2.getByText("Découvrir avec une exploitation d'exemple").click(); await p2.waitForTimeout(800);
  ok((await p2.textContent(".kpi .v")).replace(/\s/g, "") === "92,15", "exemple : 92,15 ha");
  await p2.screenshot({ path: SHOTS + "/07-exemple-accueil.png", fullPage: true });
  for (const r of ["parcelles", "cultures", "campagnes", "plus", "exploitation", "aide", "planning"]) {
    await p2.goto(URL + "#/" + r); await p2.waitForTimeout(400);
    await p2.screenshot({ path: `${SHOTS}/08-${r}.png` });
  }
  // mode sombre
  const p3 = await (await b.newContext({ ...devices["iPhone 13"], colorScheme: "dark" })).newPage();
  await p3.goto(URL); await p3.waitForTimeout(500);
  await p3.getByText("Découvrir avec une exploitation d'exemple").click(); await p3.waitForTimeout(700);
  await p3.screenshot({ path: SHOTS + "/09-sombre.png" });

  // Service worker enregistré (hors ligne)
  const sw = await p.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()));
  ok(sw, "service worker enregistré");
  ok(errors.length === 0, "aucune erreur JavaScript : " + errors.join(" | "));
  console.log(`${n - fails}/${n} vérifications réussies`);
  await b.close();
  process.exit(fails ? 1 : 0);
})();
