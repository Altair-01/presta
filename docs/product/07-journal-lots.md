# Journal des lots — suite de l'audit

Branche `p1/historique-activite` (partie de `audit/fonctionnel-2026-10-27`, PR #1). Rien n'est déployé.

## Finalisation de la PR #1 (27/10/2026)

- CI : un seul échec, le parcours d'accessibilité de toutes les pages (60 s dépassées en CI, le site de
  développement compile chaque page à la première visite ; 28 s en local) — délai porté à 3 min
  (`e2e/accessibilite.spec.ts`). Les 50 autres E2E, la base et les contrôles statiques passaient.
- Vercel : `git.deploymentEnabled = false` vérifié.
- « Passer » (introduction) : non reproduit — il fonctionne ; l'échec venait du bandeau de
  développement qui captait le premier toucher. Corrigé au passage : la marge du haut était comptée
  deux fois (`OnboardingScreen`), le bouton était descendu d'une hauteur de barre d'état.

## D1 — « Disponibles seulement » = disponibilité établie

- `20261028100000_dispo_etablie.sql` : même signature, filtre `etat_jour = 'libre' and horaires_publies`.
- Site : la recherche n'avait pas ce filtre (l'appli si) : case « Disponibles seulement (avec une date) ».
- Rien ne passe le filtre mais des prestataires sont « à confirmer » : « Aucune disponibilité confirmée
  ce jour-là », leur nombre, et « Voir aussi les dates à confirmer » (site et appli).
- Builds ≤ 27 : leur filtre devient plus strict, sans la proposition d'élargir.
- Vérifié : pgTAP (`30_audit_fonctionnel`, 19/19), site local, iPhone (simulateur).

## Lot P1-1 — Historique certifié visible des deux parties

- `20261028110000_historique_visible.sql` : devis envoyé et devis refusé consignés dans la chaîne
  (`propositions_historique_envoi`) ; `historique_reservation` rend `details` (montant, dates) sans
  donnée personnelle. Aucune table nouvelle.
- `@presta/schemas/historique.ts` : libellés partagés (type inconnu → « Étape enregistrée »), auteur par
  son rôle, confirmation tacite, empreinte abrégée. Le vérificateur de traductions lit désormais tout
  le paquet.
- Écrans : section repliable « Historique de la réservation » dans la carte de la demande du fil (site
  `components/Historique.tsx`, appli `components/Historique.tsx`), chargée à l'ouverture.
- Vérifié : pgTAP `32_historique` (8/8, chaîne intacte), E2E site, iPhone (simulateur). Défaut trouvé
  au simulateur et corrigé : ouvrir l'historique faisait sauter le fil en bas.
- Builds ≤ 27 : aucune incidence (la fonction n'est appelée que par les nouveaux écrans).

## Lot P1-2 — « Mon activité »

- `20261028120000_mon_activite.sql` : `mon_activite()` (security definer, `auth.uid()`, null pour un
  client), six blocs de 5 éléments au plus avec leur total : à répondre (hors demande chiffrée ou
  dépassée), aujourd'hui, 7 prochains jours, devis envoyés, clôtures (à déclarer, en attente du client),
  litiges ouverts. Ni contact ni adresse.
- Écrans : en tête de Réservations pour un prestataire, sélecteur « Mon activité / Réservations »
  (décision D6) ; action à gauche, agenda à droite dès la tablette ; raccourcis Mes disponibilités et
  Toutes mes réservations.
- Vérifié : pgTAP `33_mon_activite` (11/11), E2E site, iPhone et iPad 11" portrait (simulateurs,
  compte prestataire jetable local).
- Builds ≤ 27 : aucune incidence.

## D4 — Adresse du client (28/10/2026)

Voir `08-d4-adresse.md`. PR #3. Migration de reprise des données isolée, à valider à part.

## Lot P1-3 — Report bilatéral (28/10/2026)

- `20261028150000_reports.sql` : table `reports` (lecture par les parties et l'équipe, aucune écriture
  par l'API) ; `proposer_report`, `repondre_report`, `retirer_report` ; tâche `expirer-reports`
  (15 min). Paramètres réglables : `report.preavis_heures` (24, ou `report_preavis_heures` dans le
  modèle du métier), `report.max_par_reservation` (2), `report.validite_heures` (48).
- Règles : une proposition à la fois ; rien ne bouge sans l'autre partie ; créneau revérifié sous le
  verrou du prestataire à l'acceptation (motif `date_passee` / `ferme` / `pris`) ; refusé pendant un
  litige, après la déclaration de fin, sur une urgence ou une livraison, entre personnes bloquées ;
  proposition « tardive » sous le préavis (signalée, pas interdite) ; expiration au plus tard au début
  du créneau d'origine ; série : cette date, ou cette date et les suivantes (même décalage). Type de
  créneau et durée inchangés.
- Historique certifié : `report_propose`, `report_accepte`, `report_refuse`, `report_retire`,
  `report_expire`. Notification de type `report` (catégorie « Réservations »).
- Écrans : bloc « Proposer un autre créneau » / « Report proposé » dans la carte du fil (site
  `components/Report.tsx`, appli `components/Report.tsx`) ; règles partagées `@presta/schemas/reports.ts`.
- Vérifié : pgTAP `35_reports` (22/22) et toutes les suites ; Vitest 48/48 ; E2E site (proposé par
  le prestataire, accepté par le client) ; iPhone (simulateur) : formulaire, choix de la date, envoi,
  affichage de la proposition. L'acceptation dans l'appli n'a pas été jouée au simulateur (même code
  serveur que le site, testé en E2E).
- Builds ≤ 27 : elles voient la réservation à sa nouvelle date ; la notification `report` prend la
  couleur de repli ; elles ne peuvent ni proposer ni répondre (pas d'écran).

## Lot P1-4 — Réserver à nouveau (28/10/2026)

- Aucun changement SQL : la demande passe par le parcours normal (créneau et prix relus par le serveur).
- `@presta/schemas/reprise.ts` : ce qu'une réservation passée préremplit — réponses aux questions
  encore posées (jamais le lieu, D4), options encore actives (quantité ramenée au maximum actuel),
  quantité. Ni date ni prix.
- Site : lien « Réserver à nouveau » sur une réservation terminée (client) →
  `/prestataires/<id>/reserver?depuis=<réservation>` ; la page lit l'ancienne réservation sous les
  règles d'accès (le client seulement), annonce la reprise, ou dit que la prestation n'est plus
  proposée et fait choisir. Appli : même bouton, paramètre `depuis` de l'écran Demande.
- Corrigé au passage (lot 3) : libellés anglais des trois paramètres de report dans
  l'administration (le test E2E `anglais` le signalait).
- Vérifié : Vitest (reprise), E2E site (réponse reprise, mention, option désactivée absente), iPhone
  (simulateur) : bouton, formulaire prérempli, sans date, lieu redemandé.
- Corrigé le 28/10 : « Quartier ou commune » (D4) suit désormais la question « lieu », avant les
  options (site et appli).

## Lot P1-5 — Statistiques du prestataire (28/10/2026)

- `20261028160000_mes_statistiques.sql` : `mes_statistiques(depuis, jusqua)` (security definer,
  `auth.uid()`, null pour un client, période de deux ans au plus), calculée en base sur ses seules
  réservations. Définitions écrites dans la migration et à l'écran : taux d'acceptation = confirmées ÷
  (confirmées + refusées) ; délai de réponse = médiane, depuis l'historique certifié (réponses du
  prestataire, réservations directes exclues) ; clients récurrents = au moins deux prestations
  terminées ; montants **convenus** (prix acceptés), jamais présentés comme encaissés.
- Écrans : page secondaire « Mes statistiques », ouverte depuis « Mon activité » (site
  `/espace/statistiques`, appli `StatistiquesScreen`) ; périodes 30 jours / 3 mois / 12 mois
  (`bornesPeriode`, partagé) ; une valeur absente s'affiche « pas encore de donnée », discrètement.
- Vérifié : pgTAP `36_statistiques` (13/13), Vitest, E2E site, iPhone (simulateur) sur données réelles
  locales.
- Builds ≤ 27 : aucune incidence.

## D2 — Statut `expiree`, préparé et inactif (28/10/2026)

- `20261028170000_expiration_demandes.sql` : statut `expiree` ; tâche horaire `expirer-demandes`
  qui **ne fait rien tant que `reservation.expiration_active` vaut 0** (Paramètres → Réservations,
  Super Admin ; défaut 0). L'API ne peut pas écrire ce statut (garde inchangée).
- Règle : une demande en attente expire quand son créneau a commencé — horaire : heure de début
  passée ; journée, période, livraison, urgence : premier jour passé (même règle que le refus
  `date_passee`). Effets : prestation et clôture « annulées », fil en lecture seule, événement
  `expiree` dans l'historique certifié, notification `demande_expiree` aux deux parties.
- Série : seules les dates passées expirent ; la première date encore en attente devient la tête
  (`tete_de_serie()` en base, `teteDeSerie()` dans les écrans) : c'est à elle que le prestataire
  répond et que le client annule, et sa réponse vaut pour les suivantes. `mon_activite` et
  `relancer_prestataires` suivent la même règle.
- Écrans : statut « Expirée » (couleurs d'« annulée »), lignes d'état, notification ; le repli des
  statuts inconnus (build 28) reste en place.
- Vérifié : pgTAP `37_expiration` (15/15) et toutes les suites ; Vitest 52 ; E2E (12) ; iPhone
  (simulateur, expiration activée sur la base locale le temps de l'essai, remise à 0).
- **Activation** : seulement quand plus aucune build ≤ 27 n'est en usage (leur écran Réservations
  tomberait sur un statut inconnu), en passant le paramètre à 1. Aucun déploiement nécessaire.

## Revue GitHub des PR #5 à #7 (28/10/2026)

- PK-21 (#5) : la quantité générale n'est reprise que si la règle de prix actuelle la demande, dans
  les bornes du serveur.
- PK-18 (#7) : tête d'une série calculée par le serveur sur toute la série (colonne `tete_de_serie`
  lue par les écrans) ; confirmer ou refuser une autre date est refusé (`pas_tete_de_serie`).
- PK-19 (#7) : `demande_depassee(r)`, règle unique (confirmation PK-15, expiration, Mon activité,
  relances), `date_fin` comprise.
- PK-20 (#7) : l'échéance reste celle de la demande ; quand la tête expire et que la série continue,
  notification `nouvelle_demande` « La série continue ».
- CI : connexion des tests E2E attendue à l'hydratation (envoi natif avant hydratation sur le site de
  développement de la CI) ; WEB-011 tolère un retour interrompu par une redirection.
- PK-22 (#7, confirmé) : `tete_de_serie` était `security definer` ; une ligne fabriquée (série d'autrui)
  révélait une date en attente. Passée aux droits de l'appelant (`20261028170600`) ; les parties et les
  usages internes (fonctions privilégiées) voient toujours toute la série.
- PK-17 = PK-19 (`mon_activite` des PR #2 à #8) : corrigé par `20261028170500` ; livrer #7 dans la même
  mise en production, sinon reporter cette correction dans une migration séparée.
- PK-20 validé par la revue : notification formulée comme un rappel, délai inchangé.
- Migrations `20261028170500_series_tete_depassee.sql`, `20261028170600_tete_de_serie_invoker.sql` ;
  tests 37 (33), Vitest.

## Reste à faire, dans l'ordre

1. Décisions de mise en ligne (fusions, migrations, site, build 28), puis activation de D2.

## Retouches de l'appli (28/10/2026)

- `Screen` espace ses blocs de 16 pt (champ collé à son bouton dans « Signaler un problème » et une
  dizaine d'autres écrans) ; le Profil garde ses marges.
- « Réserver à nouveau » : plus de page « Votre demande » avant le formulaire (chargement différé).
- Un lien compact (`Button` discret) n'a plus de marge intérieure : il s'aligne sur le texte de sa carte.
