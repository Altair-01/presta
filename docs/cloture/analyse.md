# Clôture d'une réservation — analyse avant développement

> **État au 6 octobre 2026 : lot A réalisé** (voir `CLAUDE.md`, « Clôture d'une
> réservation »), avec les recommandations appliquées faute de réponse contraire :
> D4 (72 h, réglable dans l'admin, rappel à 24 h, acceptation tacite), D5 (avis à la
> confirmation), D6 (litige existant), D10 (une clôture par date). **D7** : la confirmation
> exige une étape explicite (récapitulatif et engagement) et consigne la session
> authentifiée (identifiant de session, adresse IP, navigateur) ; pas de nouveau code par
> e-mail : Supabase ne vérifie un tel code que pour un changement de mot de passe, et
> l'acceptation tacite, qui n'en demande aucun, en aurait réduit la portée. **D8** : textes
> mis à jour, à valider par l'avocat. Lots B et C : en attente de D1, D2 et D3.

> Réponse au cahier des charges « Implémentation du système complet de clôture d'une
> commande client ↔ prestataire » (06/10/2026), section 31 : présenter l'existant, les
> écarts et le modèle cible **avant** de coder. Rien n'est implémenté à ce stade. Les
> décisions de la section 4 conditionnent la suite.

## 0. En bref

- **La clôture existe, mais elle est unilatérale.** Une réservation confirmée passe en
  `terminee` quand le prestataire le déclare (dès le jour de la prestation) ou, à défaut,
  par la tâche horaire `cloturer-prestations`, **trois jours après la fin du créneau**. Le
  client n'a rien à valider : il est invité à laisser un avis. (`CLAUDE.md` dit « une fois
  le créneau écoulé » : le délai réel de trois jours y est à corriger.)
- **Il n'existe aucun paiement.** Ni table de transactions, ni webhook Wave / Orange Money,
  ni Edge Function de paiement (seules `admin-actions` et `supprimer-compte` existent). La
  colonne `reservations.acompte_statut` (`non_paye` / `paye`, réservée au serveur) attend
  le futur webhook. La politique de confidentialité le dit : « aucun paiement ne transite
  par les Services ».
- **Les briques de preuve existent en partie.** Les messages ne se modifient pas (garde
  `messages_guard_update`), le journal de l'équipe est inaltérable (`journal_admin`,
  déclencheurs sans mise à jour, suppression ni vidage) et les litiges ont leur fil. Il
  manque le chaînage cryptographique, les empreintes de fichiers, le dossier de clôture
  et l'historique des actions des parties.
- **Le cahier des charges dépasse le périmètre de fin octobre.** `CLAUDE.md` exclut le
  règlement du solde en ligne : seul l'acompte passe par la plateforme. La rétention des
  fonds (« fonds détenus », « libération ») suppose que la plateforme encaisse pour le
  compte du prestataire, ce qui relève de la réglementation des services de paiement de
  l'UEMOA. La note au client renvoie déjà ce point à l'avocat et à Wave / Orange Money.

**Proposition** : livrer d'abord, sans paiement, la clôture bilatérale prouvable (lot A,
section 9). Le registre financier (lot B) viendra avec l'ouverture du paiement de
l'acompte, et la rétention des fonds (lot C) seulement après l'avis juridique.

## 1. Architecture actuelle (ce qui touche la clôture)

| Couche | Élément | Rôle aujourd'hui |
|---|---|---|
| Base (Supabase) | `reservations` | Demande, créneau, prix convenu, statut unique, `acompte_statut` |
| | `propositions` | Devis : lignes, total, validité ; `acceptee` fixe `prix_convenu_fcfa` |
| | `conversations`, `messages` | Un fil par réservation ; contenu non modifiable ; lecture seule une fois la réservation refusée, annulée ou terminée |
| | Stockage `messages`, `litiges` | Pièces jointes privées, chemin = autorisation, URL signées d'une heure |
| | `litiges`, `litige_messages` | Motifs (dont `paiement`), statuts, décision, `remboursement_propose_fcfa` **consigné, pas payé** |
| | `avis` | Un par réservation, par le client, **seulement si `statut = 'terminee'`** (politique d'insertion) |
| | `notifications` (+ push, e-mails) | Écrites par déclencheurs ; types inconnus tolérés par les applis |
| | `journal_admin` | Journal de l'équipe, inaltérable ; toute action d'admin passe par `admin_*` + `journaliser()` |
| | Tâches `pg_cron` | `cloturer-prestations` (horaire), `rappels-veille`, `signaler-demandes-sans-reponse` |
| Edge Functions | `admin-actions`, `supprimer-compte` | Aucune pour le paiement |
| Applis | Mobile (Expo), site (Next) | Réservations, fil (devis, demande), avis, litiges ; admin : réservations, litiges, journal |

Sécurité en place, à prolonger : RLS sur chaque table ; déclencheurs de garde (ce que le
serveur décide, le client ne l'envoie pas) ; bornes sur toute colonne texte ou JSON ;
droits explicites (`grant`) ; tests pgTAP (`supabase/tests/`) et e2e.

## 2. Tables existantes concernées

**`reservations`** — colonnes utiles : `statut` (`en_attente`, `confirmee`, `refusee`,
`annulee`, `terminee`), `acompte_statut` (`non_paye`, `paye` ; modifiable par le seul
`service_role`), `prix_convenu_fcfa`, `estimation_fcfa` / `estimation_max_fcfa`,
`terminee_le` (posé par le serveur), créneau (`date_evenement`, `type_creneau`,
`heure_debut`, `duree_heures`, `date_fin`), série (`serie_id`, `serie_rang`…),
`conversation_id`.

Transitions permises aujourd'hui (garde `reservations_guard_update`) :

| Acteur | Transition | Condition |
|---|---|---|
| Prestataire | `en_attente` → `confirmee` / `refusee` | Créneau revérifié à la confirmation |
| Prestataire | `confirmee` → `terminee` | Le jour de la prestation est arrivé (`pas_encore_commencee` sinon) |
| Client | `en_attente` → `annulee` | Une confirmée ne s'annule pas depuis les applis |
| Serveur (cron) | `confirmee` → `terminee` | 3 jours après `fin_creneau()` |
| Équipe | annulation, décision de litige | Fonctions `admin_annuler_reservation`, `admin_decider_litige` |

**`litiges`** — `motif` (`prestation_non_realisee`, `qualite`, `retard`, `annulation`,
`paiement`, `comportement`, `autre`), `statut` (`ouvert`, `en_examen`, `attente_infos`,
`resolu`, `rejete`, `clos`), `decision`, `remboursement_propose_fcfa`, `traite_par` /
`traite_le`. Les preuves vont dans le stockage `litiges`.

## 3. Écarts avec le cahier des charges

| Exigence | Existant | Écart |
|---|---|---|
| Trois dimensions séparées (prestation, paiement, clôture) | Un `statut`, plus un acompte binaire | À créer, sans casser `statut` (applis déjà distribuées) |
| Clôture bilatérale (prestataire déclare, client accepte ou conteste) | Prestataire seul, ou cron | Étape client et délai à créer |
| `canCloseBooking()` centralisé côté serveur | Aucun | Fonction SQL à créer |
| Registre financier (transactions, remboursements, reversements) | Aucun | Tout le lot B |
| Webhooks signés et idempotents | Aucun | Lot B, avec les contrats Wave / Orange Money |
| Fonds détenus puis libérés | Aucun | Lot C — question juridique d'abord (section 4, D2) |
| Événements chaînés (SHA-256) et vérification | Journal d'équipe inaltérable, non chaîné | `evenements_reservation` à créer ; le journal d'équipe peut être chaîné aussi |
| Signature des actions critiques | Aucune | Réauthentification à définir (D7) |
| Dossier de clôture et son empreinte | Aucun | À créer |
| Messages non modifiables après clôture | Déjà non modifiables (contenu) ; fil en lecture seule après `terminee` | Rien à faire, sinon l'empreinte des pièces jointes |
| Pièces jointes avec SHA-256 et versions | Chemin, type, taille côté stockage ; pas d'empreinte | Empreinte calculée par le serveur (D9) |
| Reçu / facture, avoir | Aucun | Lot B |
| Vue d'administration complète | Réservation, litige et journal existent | Onglets Paiements, Événements, Empreintes à ajouter |

## 4. Décisions métier et juridiques nécessaires

Chaque point est une **décision**, pas un choix technique. Ma recommandation suit.

| # | Question | Recommandation |
|---|---|---|
| D1 | Quels paiements passent par la plateforme ? Le cahier des charges couvre acompte, solde, compléments, remboursements et reversements ; `CLAUDE.md` limite fin octobre à l'acompte. | Modèle complet en base dès le lot B, mais **seul l'acompte s'ouvre**. Le solde se déclare (`PAYMENT_DECLARED`) sans transiter par la plateforme. |
| D2 | Qui encaisse ? La plateforme pour le compte du prestataire (mandat, rétention possible), ou le prestataire directement (compte Wave / OM marchand) ? | **Avis de l'avocat obligatoire** (réglementation UEMOA des services de paiement). Sans agrément ni partenaire agréé : encaissement direct par le prestataire, donc **pas de rétention ni de libération de fonds**. |
| D3 | Taux d'acompte : 30, 40 ou 50 % ? | À arrêter avec Khady Drame (non arrêté). |
| D4 | Le client ne valide pas : que se passe-t-il ? Sans règle, une réservation ne se clôture jamais. | Délai de **72 h** après la déclaration du prestataire (paramètre `delai_validation_client_heures`), rappel à 24 h, puis **acceptation tacite** consignée comme telle (`CLIENT_ACCEPTED`, méthode `tacite`). La contestation reste possible pendant le délai. |
| D5 | Quand l'avis s'ouvre-t-il ? Aujourd'hui, à `terminee`. | À l'acceptation du client (explicite ou tacite), et à la clôture ; pas pendant une contestation. |
| D6 | « Signaler un problème » : nouveau circuit, ou litige existant ? | **Le litige existant** (`litiges`), ouvert depuis l'écran de clôture ; un litige actif bloque la clôture. |
| D7 | Quelle « signature » pour les actions critiques ? | Une session récente (moins de 15 min) ou un code reçu par e-mail (`reauthenticate()` de Supabase, déjà utilisé pour le mot de passe). Consigné avec la méthode. Pas de signature dessinée. |
| D8 | Valeur probante, conditions d'utilisation, données personnelles | **Avocat** : acceptation électronique (loi n° 2008-08 sur les transactions électroniques, à vérifier) ; CGU à compléter (déclaration, validation, acceptation tacite, contestation) ; politique de confidentialité et dossier CDP (adresse IP, agent, appareil consignés à chaque action : nouveau traitement, durée de conservation). |
| D9 | Empreinte des pièces jointes : calculée par l'appareil (rapide, non fiable) ou par le serveur (sûre) ? | Par le serveur : une Edge Function relit le fichier déposé et inscrit son SHA-256. L'empreinte de l'appareil ne sert que de contrôle. |
| D10 | Séries (réservation répétée) | Une clôture par date ; la série n'est close qu'avec sa dernière date. |

## 5. Modèle proposé (sous réserve de la section 4)

**Principe** : on n'enlève rien. `reservations.statut` reste le cycle de la *demande*
(en attente, confirmée, refusée, annulée) pour les builds déjà distribuées ; `terminee` y
reste écrit à la clôture de la prestation. Les trois dimensions du cahier des charges
s'ajoutent, **posées par le serveur seul**.

### 5.1 Colonnes ajoutées à `reservations` (serveur seulement)

| Colonne | Valeurs |
|---|---|
| `etat_prestation` | `a_venir`, `en_cours`, `declaree_terminee`, `validee`, `contestee`, `annulee` |
| `etat_paiement` | `non_paye`, `partiel`, `paye`, `declare`, `en_attente`, `echec`, `remboursement_en_cours`, `rembourse_partiel`, `rembourse` (+ `fonds_detenus`, `fonds_liberes` si D2 le permet) |
| `etat_cloture` | `ouverte`, `cloture_en_attente`, `paiement_requis`, `contestee`, `cloturee`, `cloturee_avec_litige`, `cloturee_par_equipe`, `annulee` |
| `declaree_terminee_le`, `validee_le`, `validation_echeance` | Horodatages serveur |

Reprise de l'existant, sans perte : `confirmee` → `a_venir` / `ouverte` ;
`terminee` → `validee` / `cloturee` (méthode `reprise`, consignée) ; `annulee` /
`refusee` → `annulee`. `acompte_statut` est conservé et dérivé du registre.

### 5.2 Nouvelles tables

| Table | Contenu | Règles |
|---|---|---|
| `evenements_reservation` | `id`, `reservation_id`, `acteur_id`, `acteur_role`, `type`, `horodatage` (serveur), `ip`, `agent`, `methode_auth`, `donnees` (JSON borné), `hash_precedent`, `hash` | Insertion par une seule fonction `consigner_evenement()` ; SHA-256 (pgcrypto) de l'événement + `hash_precedent` ; ni mise à jour, ni suppression, ni vidage ; `verifier_chaine(reservation)` |
| `paiements` (lot B) | `type` (`acompte`, `solde`, `complement`, `remboursement`, `remboursement_partiel`, `frais_plateforme`, `reversement`, `ajustement`), `montant_fcfa`, `moyen` (`wave`, `orange_money`, `especes`, `virement`, `externe`), `reference_externe`, `statut`, `cle_idempotence` (unique), `verification` (`declare`, `verifie`) | Écrit par le webhook (clé de service) ou par une déclaration ; jamais modifié ni supprimé : un remboursement est une **nouvelle** ligne |
| `clotures` | `reservation_id` (unique), `identifiant`, `cloture_le`, `montant_final_fcfa`, `paquet` (JSON) ou son chemin privé, `hash_paquet`, `hash_evenement` | Écrite une fois, par `cloturer_reservation()` |
| `recus` (lot B) | Numéro séquentiel, contenu figé, avoirs | Jamais modifiés |
| Empreintes de fichiers | `sha256`, `taille`, `type_mime`, `version` sur les pièces jointes (messages, litiges) | Remplacer = nouvelle version (D9) |

Les actions de l'équipe restent dans `journal_admin` (pas de table `ADMIN_ACTION` en
double) ; on y ajoute le même chaînage, et chaque action d'admin sur une réservation
écrit aussi un événement `ADMIN_*` dans sa chaîne.

### 5.3 Fonctions serveur (le « ClosureService »)

| Fonction | Rôle |
|---|---|
| `peut_cloturer(reservation)` | Renvoie `{peut_cloturer, raisons[]}` : `VALIDATION_CLIENT_REQUISE`, `PAIEMENT_SOLDE_REQUIS`, `LITIGE_ACTIF`, `REMBOURSEMENT_EN_COURS`, `PAIEMENT_EN_ATTENTE`, `PRESTATION_NON_DECLAREE`… |
| `declarer_terminee(reservation, cle)` | Prestataire ; idempotente |
| `valider_prestation(reservation, cle)` / `contester_prestation(...)` | Client ; idempotentes ; réauthentification selon D7 ; la contestation ouvre le litige |
| `cloturer_reservation(reservation)` | Appelée après chaque événement et par la tâche des acceptations tacites ; écrit le dossier, son empreinte et `BOOKING_CLOSED` |
| `verifier_chaine(reservation)`, `verifier_cloture(reservation)` | Contrôle d'intégrité ; exposé à l'équipe |
| Edge Function `paiement-webhook` (lot B) | Signature vérifiée, idempotence, montant recalculé, rattachement à la réservation |

Idempotence : chaque appel critique porte une `cle_idempotence` (unique par acteur et
action) ; un second clic renvoie le résultat du premier.

## 6. Statuts et transitions (cible)

```
Prestation : a_venir ──(prestataire)──▶ declaree_terminee ──(client : accepter / délai)──▶ validee
                                              └──(client : contester)──▶ contestee ──(équipe)──▶ validee | annulee
Paiement   : non_paye ▶ en_attente ▶ partiel ▶ paye        (déclaré ▶ vérifié si hors plateforme)
                     ▶ echec            remboursement_en_cours ▶ rembourse_partiel | rembourse
Clôture    : ouverte ▶ cloture_en_attente ▶ (paiement_requis) ▶ cloturee
                                       ▶ contestee ▶ cloturee_avec_litige | cloturee_par_equipe
```

Le paiement ne fait jamais passer la prestation à `validee`, et une prestation validée
ne clôture pas un paiement incomplet (scénarios B et C du cahier des charges).

## 7. Règles métier, existantes et nouvelles

- **Restent** : délai de réponse de 48 h ; créneaux vérifiés par le serveur ; annulation
  client des seules demandes en attente ; fil en lecture seule après la fin ; blocages ;
  avis unique, public sous prénom et initiales.
- **Changent** (si D4 et D5 sont validées) : la tâche `cloturer-prestations` ne termine plus
  seule. Elle relance le prestataire qui n'a rien déclaré, puis applique l'acceptation
  tacite du client à l'échéance. L'invitation à l'avis part à la validation.
- **Nouvelles** : déclaration du prestataire, validation ou contestation du client ;
  conditions de clôture centralisées ; un litige actif bloque la clôture ; rien de
  financier ne se décide côté client.

## 8. Risques de sécurité et parades

| Risque | Parade |
|---|---|
| Le client se déclare « payé » ou « clôturé » | Colonnes posées par déclencheur ; garde de mise à jour étendue ; tests pgTAP d'attaque |
| Double clic, rejeu, double webhook | `cle_idempotence` unique ; référence externe unique par fournisseur ; fonctions qui renvoient l'état existant |
| Webhook falsifié | Signature HMAC du fournisseur, horodatage borné, secret dans Supabase seulement |
| Montant manipulé | Recalculé côté serveur depuis `prix_convenu_fcfa` et le taux (D3) |
| Réécriture de l'historique | Tables en insertion seule (déclencheurs), chaîne SHA-256 vérifiable. Limite : un super-administrateur de la base pourrait réécrire toute la chaîne ; l'**ancrage** d'une empreinte quotidienne hors de la base (e-mail à l'entreprise, par exemple) la rendrait détectable |
| Données personnelles dans les événements (IP, agent) | Minimales, durée de conservation définie (D8), lecture par l'équipe habilitée seulement |
| Accès aux preuves d'une autre réservation | Chemin = autorisation (déjà en place) ; tests e2e d'accès croisé |
| Anciennes builds | `statut` inchangé ; nouveaux types de notification déjà tolérés (couleur de repli) |

## 9. Impacts et plan proposé

| Lot | Contenu | Prérequis | Charge estimée |
|---|---|---|---|
| **A — clôture bilatérale prouvable** (sans argent) | États prestation / clôture ; `evenements_reservation` chaînés ; déclaration, validation (tacite comprise), contestation via litige ; dossier de clôture et empreinte ; écrans client et prestataire (appli et site) ; vue Événements et Empreintes dans l'admin ; notifications ; tests pgTAP et e2e | D4, D5, D6, D7, D10 ; D8 pour la mise en ligne | 6 à 8 jours |
| **B — paiement de l'acompte** | Registre `paiements`, webhooks Wave / Orange Money, idempotence, reçus, état de paiement, déclaration du solde | D1, D2, D3 ; comptes marchands et documentation des API | 6 à 10 jours, selon les API |
| **C — fonds détenus, libération, remboursements en ligne, solde en ligne** | Opérations de rétention et de reversement | Avis juridique favorable (D2), partenaire agréé | Hors fin octobre |

**Front** : appli et site reçoivent les mêmes écrans (règle du projet). Côté client : le
récapitulatif de clôture (prestation, paiement, preuves, puis « Confirmer la prestation »
et « Signaler un problème », avec le texte d'engagement du cahier des charges). Côté
prestataire : « Déclarer la prestation terminée ». Pour les deux : l'état final (date et
identifiant de clôture, montant, empreinte). L'admin reçoit les onglets Paiements,
Événements et Empreintes. Nouvelles notifications : `prestation_declaree` (au client),
`validation_rappel`, `reservation_cloturee`.

**Ce qu'il faut pour démarrer le lot A** : réponses à D4, D5, D6, D7 et D10. D8 peut
courir en parallèle, mais doit être tranché avant la mise en ligne.
