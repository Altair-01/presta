# Propositions P1 et mise en œuvre des décisions D1 à D5

27/10/2026, après la PR [#1](https://github.com/Altair-01/presta/pull/1). Rien de ce qui suit n'est
développé : chaque lot attend un accord, et part sur sa propre branche.

## 0. Contrainte transversale : les builds distribuées

Vérifié au simulateur et dans le code, le 27/10 :

- **Colonne ajoutée à une fonction** : sans risque. Les builds ignorent les champs qu'elles ne lisent
  pas ; la build 28 face à un serveur sans la colonne (production actuelle) retombe sur l'ancien
  affichage, sans erreur (vu au simulateur).
- **Nouveau type de notification** : sans risque depuis la build 11 (couleur de repli).
- **Nouveau statut de réservation** : **dangereux** jusqu'à la build 27 comprise. `FiletStatut`
  lisait `c.statuts[statut].bordure` : un statut inconnu fait planter l'écran Réservations, et sans
  `FiletErreur` (build 28) l'appli se ferme. Le repli est ajouté sur la branche (commit 8579c74) :
  **tout lot qui ajoute un statut (D2) attend que la build 28 soit installée par les testeurs.**
- « Libre » sur les builds ≤ 27 : elles garderont « Libre » pour un prestataire sans horaires tant
  qu'elles ne sont pas remplacées. Le tri de la recherche (serveur) vaut pour toutes dès la migration.
  Pas de parade côté serveur sans casser leur affichage : la parade est la build 28.

## 1. Lots P1, dans l'ordre proposé

### P1-1 Historique certifié visible des deux parties

- **Existant** : `historique_reservation(reservation)` (migration `20261009100000`), exécutable par
  `authenticated`, contrôle `voit_la_reservation` ; rend rang, type, date, rôle, méthode, empreinte —
  ni IP ni navigateur. Aucun écran ne l'appelle.
- **SQL** : aucun changement. Éventuellement `verifier_chaine_reservation` ouverte aux parties (elle
  est réservée au serveur) : à décider, l'équipe la voit déjà.
- **Écrans** : une section repliable « Historique » sous la carte de réservation du fil (site
  `messages/[id]`, appli `FilScreen`), libellés des événements dans `@presta/schemas` (partagés),
  date en heure de Dakar, empreinte abrégée.
- **Tests** : pgTAP (une partie lit, un tiers non : `P0002`), E2E (la section liste les étapes d'une
  clôture).
- **Builds** : aucune incidence (lecture seule, nouvelle build seulement).
- **Risque** : faible. Le libellé ne doit pas laisser croire à une valeur juridique non établie.

### P1-2 Tableau de bord prestataire

- **SQL** : `mon_activite()` (security definer, `auth.uid()` ; refus si pas de fiche) rendant en un
  appel, en base : prestations du jour, 7 prochains jours, demandes à répondre (hors date passée),
  devis envoyés en attente, déclarations à confirmer par le client, litiges ouverts — 5 éléments par
  bloc au plus, compteurs à part. Index existants (`reservations` par prestataire et date).
- **Écrans** : site `/espace` (aujourd'hui une redirection vers la fiche), appli : premier écran de
  l'onglet Réservations pour un prestataire, ou section en tête du Profil (à trancher, voir D6).
  Deux colonnes à partir de 900 points (iPad, ordinateur) ; une seule action principale par bloc.
- **Tests** : pgTAP (chaque bloc, un autre prestataire ne voit rien), Vitest (mise en forme), E2E.
- **Builds** : nouvelle fonction, rien ne change pour les builds ≤ 27.
- **Risque** : moyen (performance : mesurer avec `scripts/perf-admin.sql` sur volume réaliste).

### P1-3 Report bilatéral (D5)

Voir §2-D5. Lot le plus lourd ; après P1-1 et P1-2.

### P1-4 Réserver à nouveau

- **SQL** : aucun ; la demande passe par le parcours normal (créneau, prix et prestation relus).
- **Écrans** : « Réserver à nouveau » sur une réservation terminée (liste et fil) → formulaire de
  demande prérempli (prestation, options, réponses), **sans date** ; si la prestation n'est plus
  active, le dire et ouvrir la fiche.
- **Tests** : E2E (prérempli, date vide, prix actuel affiché) ; prestation désactivée.
- **Risque** : faible.

### P1-5 Statistiques prestataire

- **SQL** : `mes_statistiques(depuis, jusqua)` agrégée en base : demandes reçues, confirmées, refusées,
  taux d'acceptation, délai médian de réponse (horodatages d'`evenements_reservation`), prestations
  terminées, clients revenus, note moyenne, **montants convenus** (devis acceptés, prix convenu) —
  jamais « encaissés » tant qu'aucun paiement ne passe par la plateforme.
- **Écrans** : un onglet du tableau de bord, filtres 30 jours / 3 mois / 12 mois, états vides.
- **Risque** : moyen (définitions à arrêter : qu'est-ce qu'une « demande reçue » pour une série ?).

## 2. Décisions validées : comment les appliquer

### D1 — « Disponibles seulement » = disponibilité établie

- `rechercher_prestataires` : avec `dispo_seulement`, ne garder que `etat_jour = 'libre' and
  horaires_publies`. Petit lot, compatible (même signature).
- Écrans : si zéro résultat avec le filtre et des prestataires « à confirmer » existent, l'écran le dit
  et propose « Voir aussi les disponibilités à confirmer » (le filtre se retire). Il faut le nombre
  d'« à confirmer » : soit un second appel sans le filtre (simple), soit une colonne de comptage
  (plus propre, une fonction de plus). Recommandation : second appel, seulement quand le premier est
  vide.
- Builds ≤ 27 : leur filtre devient plus strict (moins de résultats), sans la proposition
  d'élargir. Acceptable.

### D2 — Expiration des demandes

Deux façons de faire, à choisir :

| | A. Nouveau statut `expiree` | B. `annulee` + motif `expiree` |
|---|---|---|
| Modèle | Statut distinct, conforme à la demande | Statut existant, motif distinct (`fin_motif`) |
| Builds ≤ 27 | **Plantage** de l'écran Réservations (voir §0) | Affichent « Annulée » : faux mais sans danger |
| Build 28+ | « Expirée » | « Expirée » (lit le motif) |
| Mise en ligne | Après adoption de la build 28 | Immédiate |

Recommandation : **A**, mise en ligne après la build 28 (la bêta est interne : on maîtrise qui a quelle
build). Règles proposées :

- expire une demande `en_attente` (première date d'une série) dont le créneau a commencé — même
  règle que `demandeDepassee` / `motif_creneau_refuse = 'date_passee'` ; hors calendrier : à la date de
  livraison dépassée ;
- **série** : seules les occurrences dont la date est passée expirent ; les suivantes restent en
  attente et la « première date » d'une série devient la plus proche à venir (la réponse porte sur
  elle). Aujourd'hui tout se décide sur le rang 1 : à adapter dans `reservations_propager_serie` ;
- historique : événement `expiree` dans `evenements_reservation` (chaîne d'empreintes) ;
- notification aux deux parties (type `reservation_annulee` ou nouveau type, connu depuis la 11) ;
- le fil passe en lecture seule comme pour un refus.

### D3 — Double rôle, compte unique (P2)

- Aujourd'hui `profils.role` (client | prestataire) est lu par des règles d'accès et des écrans.
- Proposition : le rôle devient une capacité dérivée — « prestataire » = possède une fiche
  `prestataires` (déjà vrai pour les règles qui joignent la fiche). `profils.role` garde son sens
  d'« espace par défaut » ; un client crée sa fiche depuis Profil (fonction `devenir_prestataire()`,
  qui crée la fiche en brouillon, non vérifiée : aucun droit nouveau tant que l'équipe ne l'a pas
  validée).
- Inventaire nécessaire avant tout : chaque `role = 'prestataire'` des migrations et des écrans
  (règles RLS, `handle_new_user`, gardes). Escalade à exclure : se donner un badge, voir des
  coordonnées, lire les demandes d'un autre ; tests pgTAP dédiés.
- Interface : sélecteur d'espace (Client / Prestataire) dans le Profil, mémorisé par appareil.

### D4 — Lieu précis après confirmation

Où l'adresse circule aujourd'hui (vérifié) :

- `reservations.lieu` (texte libre, 200) — lisible par le prestataire dès la demande ;
- la réponse « adresse / lieu » d'un gabarit de métier, dans `reservations.reponses` et
  `reponses_libellees` (le formulaire en tire `lieu`) ;
- le premier message du fil (type `demande`, écrit par `notifier_reservation`) ;
- la notification et l'e-mail de nouvelle demande (`details_reservation`) ;
- le dossier de clôture (`cloturer`) et l'administration (`admin_reservations`).

Proposition :

- table `reservations_adresses (reservation_id, adresse_precise, partage_anticipe)` avec RLS : le client
  toujours ; le prestataire seulement si la réservation est confirmée ou si le client a coché le
  partage anticipé (métiers où l'adresse décide de la faisabilité : dépannage, déménagement…) ;
- `reservations.lieu` ne garde que la zone (quartier, commune) ; un déclencheur déplace l'adresse
  écrite par une build ≤ 27 dans la nouvelle table (la build continue de fonctionner) ;
- gabarits : la question « adresse » est marquée `privee` ; sa réponse va dans la table, pas dans
  `reponses` ;
- message `demande`, notification, e-mail : la zone seulement ; à la confirmation, un message du
  serveur donne l'adresse dans le fil ;
- existant : les demandes **non confirmées** sont migrées (adresse déplacée, zone conservée si elle
  se déduit, sinon « Adresse communiquée à la confirmation ») ; les messages `demande` déjà écrits
  contiennent l'adresse : les réécrire pour les demandes non confirmées (le texte vient du serveur,
  pas d'une personne) ; notifications et e-mails déjà envoyés : hors de portée (purge à 12 mois) ;
- builds prestataire ≤ 27 : elles liront la zone à la place de l'adresse, ce qui est le but.

### D5 — Report bilatéral : règle proposée et compromis

Mécanique (validée) : une proposition active à la fois, acceptation par l'autre partie, créneau
revérifié sous le verrou existant à l'acceptation, ancien créneau gardé jusque-là, événements
chaînés, notifications, refus en cas de litige ou d'état incompatible, expiration des propositions,
séries (une date ou les suivantes).

Paramètres à arrêter, réglables par métier (`categories.gabarit`) avec un défaut global (`parametres`) :

| Paramètre | Proposition | Compromis |
|---|---|---|
| Préavis minimal | 24 h avant le début (défaut) ; 72 h pour l'événementiel et le traiteur ; 2 h pour le dépannage | Court : souple pour le client, coûteux pour le prestataire qui a bloqué la date ; long : protège le prestataire mais pousse à l'annulation hors plateforme |
| Nombre de reports | 2 par réservation (défaut), 1 pour l'événementiel | Illimité : abus (bloquer des dates sans s'engager) ; 0 : rigidité, les parties s'arrangent dans le fil sans trace |
| Validité d'une proposition | 48 h, et jamais au-delà du début du créneau d'origine | Plus long : la date d'origine reste bloquée dans l'incertitude |
| Après le préavis | Le report reste possible si l'autre partie l'accepte explicitement, signalé « tardif » | L'interdire pousserait au litige pour un simple accord |

Le lot ne touche ni au paiement (inexistant) ni aux règles d'annulation d'une réservation confirmée.

## 3. Décision complémentaire à prendre

- **D6** : où placer le tableau de bord dans l'appli (onglet Réservations pour un prestataire, ou en
  tête du Profil).
- **D2** : option A ou B ci-dessus.
