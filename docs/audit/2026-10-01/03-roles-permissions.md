# Phase 2 — Rôles et permissions (audit du 1er octobre 2026)

Établi à partir des politiques RLS (61), des déclencheurs de garde et de la table
des rôles de l'équipe, lus dans la base locale. Ce document décrit l'accès
**attendu** ; la phase 6 le vérifie par des requêtes directes.

## Les rôles réellement présents

| Rôle | Comment on l'obtient | Ce qui le caractérise |
|---|---|---|
| **Visiteur** | sans session (clé anonyme) | catalogue, fiches vérifiées, avis, disponibilités, textes légaux |
| **Client** | inscription, `profils.role = client` | demandes, réservations, messagerie, avis, favoris, litiges |
| **Prestataire** | inscription, `profils.role = prestataire` | en plus : sa fiche, ses prestations, ses disponibilités, son dossier, les devis |
| ↳ fiche non vérifiée | fiche créée, dossier en brouillon, soumis ou refusé | invisible du public ; ne reçoit pas de demande |
| ↳ fiche vérifiée | validée par l'équipe (`providers.validate`) | visible et réservable si le compte est actif |
| **Équipe** | ligne dans `admin_membres` avec un rôle | 6 rôles, 30 permissions, refus par défaut (tableau ci-dessous) |
| ↳ Super Admin | `omzosonko@gmail.com`, promu par migration | seul à gérer l'équipe (`admins.manage`) |
| **Compte suspendu** | `admin_changer_statut_compte` (motif obligatoire) | `statut_compte = suspendu` ; la connexion reste possible |
| **Compte bloqué** | Edge `admin-actions` | `statut_compte = bloque` + bannissement GoTrue : plus de connexion ni de renouvellement de session |
| **Compte supprimé** | Edge `supprimer-compte` | effacé ; ou anonymisé (e-mail `supprime-…@supprime.invalid`, mot de passe aléatoire, banni) quand un historique existe |
| **Système** | tâches `pg_cron`, déclencheurs, Edge Functions (clé de service côté serveur) | clôtures, rappels, envois push et e-mail |

La valeur `profils.role = admin` existe dans la contrainte mais n'accorde rien : les
droits d'équipe viennent seulement de `admin_membres` (`is_admin()`,
`a_la_permission()`). Aucun profil ne porte cette valeur, et un compte ne peut ni
la prendre à l'inscription (`profils_insert_own`) ni se l'attribuer ensuite
(`profils_prevent_role_escalation`).

## Accès attendu aux données (utilisateurs)

| Ressource | Visiteur | Client | Prestataire | Suspendu | Remarques |
|---|---|---|---|---|---|
| Fiches (`prestataires`) | vérifiées et compte actif | idem + la sienne | idem + la sienne (écriture) | sa fiche disparaît du public | `verifie` non modifiable par le propriétaire (déclencheur) ; **suppression directe permise au propriétaire** — à tester |
| Prestations, options, disponibilités | lecture | lecture | écriture sur les siennes | — | limites par déclencheur |
| Profils | — | le sien + ses contreparties (nom) | idem | idem | rôle, statut, conditions fixés par le serveur |
| Coordonnées (`profils_contact`) | — | les siennes | les siennes | — | jamais celles des autres |
| Réservations | — | les siennes | celles de sa fiche | ne peut plus en créer | champs serveur verrouillés (statut, prix, acompte) |
| Conversations, messages | — | les siennes | les siennes | **peut encore écrire — à tester** | blocage par déclencheur ; contenu non modifiable |
| Pièces jointes (`messages`) | — | participants | participants | **à tester** | liens signés d'une heure |
| Devis (`propositions`) | — | participants | participants (création par fonction) | — | |
| Avis | lecture (non masqués) | écrire après une réservation terminée ; modifier le sien | — | **à tester** | masquage réservé à l'équipe (déclencheur) |
| Notifications, préférences, appareils | — | les siennes | les siennes | — | jeton d'appareil réattribué au dernier compte qui l'enregistre |
| Favoris, blocages | — | les siens | les siens | — | un blocage n'est visible que de son auteur |
| Dossier de vérification (pièces, `verifications`) | — | — | le sien | — | consultation par l'équipe tracée |
| Litiges, signalements | — | par fonctions, s'il est partie | idem | — | tables sans politique : accès par fonctions seulement |
| Journal, paramètres, équipe, envois | — | — | — | — | aucune politique : invisibles par l'API |

## Équipe : permissions par rôle

| Permission | Super Admin | Admin | Modération | Support | Finance | Opérations |
|---|---|---|---|---|---|---|
| `admins.manage` | ✓ | · | · | · | · | · |
| `analytics.read` | ✓ | ✓ | · | · | ✓ | ✓ |
| `audit.read` | ✓ | ✓ | · | · | · | · |
| `bookings.manage` | ✓ | ✓ | · | ✓ | · | · |
| `bookings.read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `catalog.read` | ✓ | ✓ | · | · | · | ✓ |
| `catalog.write` | ✓ | ✓ | · | · | · | ✓ |
| `dashboard.read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `disputes.manage` | ✓ | ✓ | · | ✓ | · | · |
| `disputes.read` | ✓ | ✓ | ✓ | ✓ | · | · |
| `exports.run` | ✓ | ✓ | · | · | ✓ | · |
| `moderation.manage` | ✓ | ✓ | ✓ | · | · | · |
| `moderation.read` | ✓ | ✓ | ✓ | · | · | · |
| `notifications.read` | ✓ | ✓ | · | ✓ | · | ✓ |
| `payments.read` | ✓ | ✓ | · | · | ✓ | · |
| `payments.refund` | ✓ | ✓ | · | · | ✓ | · |
| `privacy.manage` | ✓ | ✓ | · | ✓ | · | · |
| `privacy.read` | ✓ | ✓ | · | ✓ | · | · |
| `providers.read` | ✓ | ✓ | ✓ | ✓ | · | ✓ |
| `providers.suspend` | ✓ | ✓ | · | · | · | · |
| `providers.validate` | ✓ | ✓ | · | · | · | ✓ |
| `reviews.manage` | ✓ | ✓ | ✓ | · | · | · |
| `reviews.read` | ✓ | ✓ | ✓ | · | · | ✓ |
| `security.read` | ✓ | ✓ | · | ✓ | · | · |
| `sessions.revoke` | ✓ | ✓ | · | · | · | · |
| `settings.read` | ✓ | ✓ | · | · | · | · |
| `settings.write` | ✓ | ✓ | · | · | · | · |
| `users.read` | ✓ | ✓ | ✓ | ✓ | · | · |
| `users.write` | ✓ | ✓ | · | ✓ | · | · |
| `zones.write` | ✓ | ✓ | · | · | · | ✓ |


Chaque fonction `admin_*` appelle `exiger(permission)` ; les politiques de stockage
(`verifications`, `litiges`) et quelques politiques de table (catégories, avis)
utilisent `a_la_permission()`. Un membre ne peut pas agir sur son propre compte, et
seul `admins.manage` permet d'agir sur un membre de l'équipe.

## Points relevés pour la phase 6

1. **Compte suspendu** : seules la visibilité de la fiche, la création de
   réservations et l'ouverture de conversations vérifient le statut. Messages,
   pièces jointes, avis, devis et réponses semblent rester possibles.
2. **Suppression directe d'une fiche** par son propriétaire
   (`prestataires_delete_own`) : effet sur les réservations, conversations, avis et
   litiges liés.
3. **Avis modifiable par son auteur** (`avis_update_auteur`) : vérifier que la
   cible, la réservation et le masquage restent verrouillés.
4. Tous les champs « serveur » (rôle, statut, `verifie`, statut et prix d'une
   réservation, acompte) face à des requêtes directes.
5. Les 52 fonctions `admin_*` appelées par un client, un prestataire et chaque rôle
   d'équipe sans la permission requise.
