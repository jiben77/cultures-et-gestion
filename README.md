# CULTURES & GESTION

*La gestion agricole, simplement.*

Logiciel de gestion pour les exploitations de grandes cultures : parcelles, cultures, campagnes,
et bientôt planning, interventions, heures, matériel, dépenses, coûts par hectare et bilan de campagne.

Application web installable (PWA) : fonctionne sur iPhone, Android et ordinateur, y compris sans réseau.

## État : étape 1 (socle) — version 1.0.0-etape1

- Exploitation, campagnes (2026, 2027, 2028…, anciennes campagnes consultables, clôture)
- Cultures (blé, orge, colza, tournesol, maïs, betteraves, sorgho ; ajout, renommage, masquage)
- Parcelles et assolement par campagne (surface, culture, variété, précédent, historique)
- Sauvegarde complète JSON avec empreinte de contrôle, restauration (remplacer ou fusionner)
- Copies de sécurité internes (quotidienne et avant chaque restauration), rappel de sauvegarde
- Bibliothèque de calculs agricoles testée (bilan, rendements q/ha, coûts/ha, TVA, heures…)

## Publication sur GitHub Pages

1. Déposer tout le contenu de ce dossier à la racine du dépôt.
2. Réglages du dépôt › Pages › Source : « Deploy from a branch », branche `main`, dossier `/ (root)`.
3. L'application est servie à l'adresse `https://<compte>.github.io/<depot>/`.

À chaque nouvelle version : modifier `VERSION` dans `sw.js` (et `APP_VERSION` dans `js/backup.js`).
À la prochaine ouverture, l'application installée affiche « Nouvelle version disponible › Mettre à jour ».

## Installation sur iPhone (PWA)

- Ouvrir l'adresse dans Safari › Partager › **Sur l'écran d'accueil** › Ajouter.
- L'application s'ouvre ensuite en plein écran, avec son écran de démarrage, et fonctionne sans réseau.
- Sur iPhone, l'application installée a son **propre stockage**, distinct de Safari : pour reprendre des données
  saisies dans Safari, faire une sauvegarde puis la restaurer dans l'application installée.
- Écrans de démarrage : `sh tools/splash.sh` (macOS) régénère `icons/splash/` et affiche les balises de `index.html`
  (à relancer si l'icône change ou pour un nouveau format d'iPhone).

## Tests

```
node --test                      # calculs, sauvegarde, règles métier
python3 -m http.server 8765 &    # puis :
node tests/e2e.cjs               # parcours complet dans un iPhone simulé (Playwright)
```

## Avertissement

Les résultats sont des indicateurs de gestion calculés à partir des saisies de l'utilisateur.
Ils ne remplacent ni la comptabilité ni l'avis d'un conseiller, et l'application ne constitue pas
un registre réglementaire.

© CULTURES & GESTION. Tous droits réservés.
