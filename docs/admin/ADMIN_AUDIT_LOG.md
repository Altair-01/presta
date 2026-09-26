# Journal d'audit

Table `journal_admin` : `id`, `created_at`, `acteur_id`, `acteur_role`, `action`, `ressource`,
`ressource_id`, `ip`, `agent`, `avant`, `apres`, `raison`, `resultat` (`succes`, `refus`, `echec`).

- **Inaltérable** : déclencheurs `BEFORE UPDATE OR DELETE` et `BEFORE TRUNCATE` qui refusent toute
  modification, pour tous les rôles, clé de service comprise. Aucune règle d'accès : lecture par
  `admin_journal()` (`audit.read`) seulement.
- **Écriture** : uniquement par `journaliser()` (non appelable par les utilisateurs), depuis les
  fonctions d'administration. IP (`cf-connecting-ip`, `x-real-ip`, `x-forwarded-for`) et navigateur
  (`user-agent`) lus dans les en-têtes de la requête ; une fonction serveur peut les transmettre.
- Suppression d'un compte auteur : possible, et l'entrée reste intacte — `acteur_id` n'a pas de clé étrangère (sinon la suppression devrait réécrire le journal, ce qu'il refuse). Le rôle de l'époque est conservé dans `acteur_role`.

## Actions journalisées (lot 1)

| Action | Ressource | Avant / après | Raison |
|---|---|---|---|
| `prestataire.valider` | prestataire | badge | — |
| `prestataire.demander_correction` | prestataire | statut du dossier | motif (obligatoire) |
| `compte.suspendre` / `compte.reactiver` | profil | statut | obligatoire pour suspendre |
| `compte.bloquer` / `compte.debloquer` | profil | statut | obligatoire pour bloquer ; refus journalisés |
| `contact.consulter` | profil | — | — |
| `document.consulter` | prestataire | type de pièce | — |
| `reservation.annuler` | réservation | statut | obligatoire |
| `equipe.ajouter` / `equipe.changer_role` / `equipe.retirer` | profil | rôle | — |

## Actions journalisées (lot 2)

| Action | Ressource | Raison |
|---|---|---|
| `signalement.consulter` | signalement | — (chaque ouverture) |
| `signalement.en_cours` / `.traite` / `.rejete` | signalement | décision obligatoire pour traiter ou rejeter |
| `avis.masquer` / `avis.restaurer` | avis | obligatoire |
| `catalogue.creer` / `.modifier` / `.activer` / `.desactiver` | catégorie | obligatoire pour désactiver |
| `prestation.activer` / `prestation.desactiver` | prestataire | obligatoire |
| `zone.activer` / `zone.desactiver` | région | obligatoire pour désactiver |

Vue : `/admin/journal` (filtres action, ressource, période, recherche), et l'historique
administratif de chaque fiche (utilisateur, prestataire, réservation).
