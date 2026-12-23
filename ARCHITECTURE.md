# Architecture technique

## Principes
- **Local d'abord** : toutes les données sont dans le navigateur (IndexedDB). Aucun serveur en version 1.
- **Sans dépendance** : HTML, CSS et JavaScript standard (modules ES). Rien à compiler ni à installer.
- **Calculs séparés et testés** : `js/calc.js` ne contient que des fonctions pures, vérifiées par `tests/calc.test.mjs`
  avec les valeurs du classeur « Pack Saison 2027 » (recalculé et vérifié indépendamment).

## Couches
| Fichier | Rôle |
|---|---|
| `js/util.js` | nombres à la française, arrondi type Excel, dates, identifiants |
| `js/calc.js` | calculs agricoles (fonctions pures) |
| `js/db.js` | stockage IndexedDB (+ repli mémoire) : `records`, `meta`, `outbox`, `snapshots` |
| `js/store.js` | dépôt de données : seule porte d'accès aux fiches, enveloppe de synchronisation, journal |
| `js/backup.js` | sauvegarde JSON, empreinte SHA-256, validation, restauration, rappel |
| `js/model.js` | règles métier : exploitation, campagnes, cultures, parcelles, assolement |
| `js/ui.js`, `js/views.js`, `js/app.js` | interface, écrans, navigation |
| `sw.js`, `manifest.webmanifest` | installation et fonctionnement hors réseau |
| `icons/splash/`, `tools/splash.sh` | écrans de démarrage de l'application installée sur iPhone |

## Modèle de données
Chaque fiche porte une enveloppe commune :
`id` (UUID), `type`, `farmId`, `createdAt`, `updatedAt`, `deletedAt` (suppression logique), `rev`, `deviceId`.

Types de l'étape 1 : `farm`, `campaign`, `crop`, `parcel`, `plot` (assolement : parcelle × campagne × culture).
Les étapes suivantes ajouteront `task`, `intervention`, `timeEntry`, `person`, `equipment`, `maintenance`,
`expense`, `price`… sans changer l'enveloppe.

## Préparé pour les comptes, abonnements et la synchronisation
- **Multi-exploitation / multi-utilisateur** : `farmId` sur chaque fiche = identifiant de « locataire » côté serveur.
- **Synchronisation** : chaque écriture est inscrite dans `outbox` (opération, id, rev, date). Un futur module
  `sync.js` enverra ce journal à une API et appliquera les changements reçus avec la règle déjà testée dans
  `Store.merge()` : la version la plus récente (`updatedAt`, puis `rev`) l'emporte ; les suppressions sont
  transmises grâce à `deletedAt`.
- **Identifiants UUID** générés sur l'appareil : aucune collision entre téléphones, création possible hors ligne.
- **Comptes** : l'authentification (par exemple par lien e-mail) s'ajoutera devant la synchronisation ;
  sans compte, l'application continue de fonctionner en local.
- **Abonnements** : un service de paiement et un champ « offre » côté serveur conditionneront l'accès à la
  synchronisation et aux fonctions avancées, l'usage local pouvant rester gratuit ou limité.
- **Évolutions du schéma** : `schemaVersion` dans les sauvegardes et `DB_VERSION` dans IndexedDB permettent des migrations.

## Protection contre la perte de données
1. Enregistrement immédiat et transactionnel de chaque saisie.
2. Demande de stockage durable (`navigator.storage.persist`) ; incitation à installer l'application sur l'écran d'accueil.
3. Copies internes automatiques (quotidienne, avant restauration, avant effacement), 8 au maximum.
4. Sauvegarde JSON complète avec empreinte SHA-256 ; restauration « remplacer » ou « fusionner ».
5. Rappel de sauvegarde (tous les 7 jours par défaut, ou après 100 modifications).
6. Suppression toujours confirmée, avec « Annuler » pendant quelques secondes.

## Application installée (PWA) et mises à jour
- `sw.js` met en cache tous les fichiers à l'installation (en contournant le cache HTTP) et sert toujours
  `index.html` depuis le cache à l'ouverture : l'application démarre sans réseau.
- Une nouvelle `VERSION` s'installe en arrière-plan puis **attend** : l'application propose « Mettre à jour »
  (message `skipWaiting`, puis rechargement). Sur iPhone, la vérification est relancée à chaque retour au premier plan.
- iOS ne lit pas l'écran de démarrage du manifeste : les images `apple-touch-startup-image` sont déclarées
  dans `index.html`, une par taille d'écran d'iPhone (portrait).
