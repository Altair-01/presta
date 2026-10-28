# Hotfix — revue externe du 28/10/2026 (PK-10 à PK-16)

Branche `hotfix/revue-2026-10-28`, partie de `p1/report` (PR #1 à #4). Rien n'est poussé en production.

## État réel au moment du hotfix (vérifié le 28/10/2026, lecture seule)

| Point | Constat |
|---|---|
| `main` | contient la PR #1 seulement (`e92e410`). Les PR #2, #3, #4 ont été fusionnées dans leur branche empilée (`audit/…`, `p1/historique-activite`, `d4/adresse-privee`), pas dans `main`. |
| Migrations en production | dernière appliquée : `20261027100000_revue_externe`. **Aucune** migration de l'audit (`20261027120000` et suivantes) n'est appliquée. |
| `20261028140000_adresse_privee_reprise` | non exécutée. |
| Site en production | dernier déploiement le 27/10 vers 16 h (avant l'audit). |
| `reservation.expiration_active` | n'existe pas en production (migration D2 non appliquée) : l'expiration ne peut pas tourner. |

Conséquence : aucune donnée de production n'est concernée par PK-10 à PK-16. Le hotfix corrige le code
avant sa première mise en ligne, par des migrations nouvelles (aucune migration existante modifiée).

## Constats

| | Constat | Reproduit | Statut |
|---|---|---|---|
| PK-11 | Report d'une série : faux conflit avec les anciennes dates de la série | oui (série confirmée, +7 j → refus « pris ») | corrigé et testé |
| PK-12 | L'acceptation ne refaisait pas tous les contrôles | oui (acceptation après blocage) | corrigé et testé |
| PK-13 | Interblocage confirmation de série / acceptation de report | **non reproduit** (15 tirages, ancienne et nouvelle version) ; ordre des verrous incohérent dans le code | corrigé (ordre unique), testé par accès concurrents |
| PK-14 | Ligne d'adresse « zone » pour chaque date suivante d'une série | oui (« Mermoz » rangé comme adresse) | corrigé et testé ; script de réparation séparé |
| PK-10 | Adresse d'une date confirmée illisible si la 1re date ne l'est plus | oui en logique (droit jugé sur la 1re date) | corrigé et testé (1re date annulée ; expirée quand D2 sera actif) |
| PK-15 | Livraison / urgence passée encore confirmable | oui (livraison à J-2 confirmée) | corrigé et testé |
| PK-16 | Historique sans borne ni pagination | risque réel (propositions/retraits et devis sans limite) | corrigé et testé |
| Fuseau | `current_date` suivait la session | oui (session à UTC+14) | corrigé et testé |

## Corrections

- `20261028150500_reports_series_globales.sql` — `repondre_report` : toutes les dates déplacées d'un
  seul `update`, puis chaque nouveau créneau vérifié (anciennes places libérées, réservations
  extérieures et autres dates de la série comptées) ; tout ou rien. Tous les contrôles de la
  proposition refaits sur l'état relu sous verrou (blocage, litige, statut, fin déclarée, urgence,
  livraison, créneau commencé, date d'origine), pour chaque date. Ordre des verrous : proposition →
  lignes de la série par rang → verrou du prestataire (celui de la confirmation). Interblocage
  résiduel : hint `reessayer`, rien d'écrit. Événement `report_accepte` sur chaque date déplacée.
- `20261028150600_adresses_series.sql` — une date suivante n'écrit plus d'adresse ;
  `adresse_reservation` juge la date consultée (confirmée/terminée, ou partage anticipé) ; la règle
  d'accès de la table admet le prestataire dès qu'une date de la série est confirmée.
- `20261028150700_dates_passees_fuseau.sql` — confirmation refusée pour une demande hors calendrier
  dont le dernier jour est passé (le jour même reste confirmable) ; `timezone = 'Africa/Dakar'` posé
  sur les fonctions métier qui lisent `current_date`.
- `20261028150800_historique_pagine.sql` — `historique_reservation_page(reservation, apres, limite)`
  (ancienne fonction inchangée) ; `report.propositions_max` (10) par réservation.
- Écrans : historique paginé (« Afficher les étapes suivantes »), `demandeDepassee` aligné sur
  PK-15, message du hint `reessayer`, libellé du paramètre dans l'administration.
- `scripts/pk14-adresses-series.sql` — réparation des lignes déjà écrites (aperçu, sauvegarde,
  journal, contrôles, retour arrière). Rien à faire en production (table absente).

## Tests

- pgTAP `38_revue_hotfix` (52) et toutes les suites : 493/493.
- `node scripts/test-concurrence-reports.mjs` (connexions `psql` indépendantes, base locale) :
  confirmation de série × report, deux reports d'une série, « suivantes » × une date, confirmation ×
  report sur le même jour, annulation × report, expiration (D2) × report — aucun interblocage, aucune
  double réservation, aucune série à moitié déplacée.
- Vitest 51 (dont bornes minuit, 23 h 59, minute exacte, fuseau de l'appareil) ; E2E demandes,
  report, adresse, clôture.

## Compatibilité

Aucun statut, type de notification ou colonne nouveaux ; signatures inchangées ; un hint nouveau
(`reessayer`, message générique dans les écrans) et une fonction nouvelle. Les builds ≤ 27 n'ont pas
d'écran de report ni d'historique. `expiree` reste inactif.

## Mise en production (sur autorisation)

1. Fusionner la PR du hotfix dans `main` (elle apporte aussi #2 à #4).
2. Valider la reprise D4 (`20261028140000`), puis `./scripts/pousser-migrations.sh` : toutes les
   migrations jusqu'à `20261028150800`.
3. `./scripts/deployer-site.sh`.
4. `scripts/pk14-adresses-series.sql` : inutile (aucune ligne) ; à garder pour une base qui aurait
   reçu D4 sans le hotfix.

Retour arrière : `docs/exploitation/retour-arriere.md` (sauvegarde prise par `pousser-migrations.sh`).
Les quatre migrations du hotfix ne touchent aucune donnée ; les annuler revient à recharger les
définitions précédentes des fonctions (`20261028150000`, `20261028130000`, `20261027130000`,
`20261028110000`).

## Risques résiduels

- Interblocage : l'ordre est unique pour les chemins connus ; un chemin futur qui verrouillerait une
  date de série avant la première rendrait un `reessayer` (sans écriture), pas une incohérence.
- `timezone` au niveau des fonctions : un `create or replace` ultérieur sans `set timezone` le retire
  (le test 38 le signale).
- La confirmation d'une série ne vérifie toujours que la 1re date côté créneau (comportement antérieur,
  hors périmètre de la revue).
