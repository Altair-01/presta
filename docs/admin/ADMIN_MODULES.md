# Modules

| Module | Adresse | Permission | Données (fonction) |
|---|---|---|---|
| Tableau de bord | `/admin` | `dashboard.read` | `admin_tableau_de_bord(du, au)`, `admin_actions_requises()` |
| Réservations | `/admin/reservations`, `/[id]` | `bookings.read` (annuler : `bookings.manage`) | `admin_reservations(…)`, `admin_reservation(id)`, `admin_annuler_reservation(id, raison)` |
| Paiements | `/admin/paiements` | `payments.read` | `admin_reservations(acompte…)` — **déclaratif** |
| Clients / utilisateurs | `/admin/utilisateurs`, `/[id]` | `users.read` (sanctions : `users.write`) | `admin_utilisateurs(…)`, `admin_utilisateur(id)`, `admin_contact(id)`, `admin_changer_statut_compte(…)` |
| Prestataires | `/admin/prestataires`, `/[id]` | `providers.read` (valider : `providers.validate`, sanctions : `providers.suspend`) | `admin_prestataires(…)`, `admin_prestataire(id)`, `admin_clients_du_prestataire(…)`, `examiner_verification(…)`, `admin_consulter_piece(id)` |
| Administrateurs | `/admin/equipe` | `admins.manage` | `admin_equipe()`, `admin_roles_permissions()`, `admin_ajouter_membre`, `admin_changer_role`, `admin_retirer_membre` |
| Journal d'audit | `/admin/journal` | `audit.read` | `admin_journal(…)` |
| Recherche globale | barre du haut | selon permissions | `admin_recherche(q)` (chaque section filtrée par permission) |

## Choix fonctionnels

- **Statuts de compte** : `actif`, `suspendu` (fiche retirée de la recherche et des lectures
  publiques, plus de nouvelle demande ni conversation ; connexion possible), `bloque` (connexion
  refusée en plus). Pas de nouveaux statuts de vérification : `brouillon / soumise / validee / refusee`
  existants ; « demander une correction » = refus motivé (le prestataire corrige et renvoie).
- **Paiements** : aucun prestataire de paiement intégré (Wave / Orange Money prévus, SCRUM-11). La page
  montre l'acompte déclaré et le dit ; commissions, remboursements et webhooks affichent
  « Pas encore disponible ».
- **Montants** : `montant_reservation()` = prix convenu, sinon estimation ; toujours marqués déclaratifs.
- **Conversations** : l'équipe n'en voit que l'existence et le nombre de messages, jamais le contenu.
- **Téléphone** : non inclus dans la fiche ; affiché à la demande, consultation journalisée.
- **Pièces d'identité** : ouvertes à la demande (URL signée d'une minute), consultation journalisée.
- **Pagination serveur** partout (25 par défaut, 100 au plus) ; filtres gardés dans l'adresse.
- **États** : squelette, vide, erreur + réessayer, accès refusé, introuvable, hors ligne, données
  partielles (mise à jour échouée : les données précédentes restent, avec un bandeau).

## Lot 2

| Module | Adresse | Permission | Données (fonction) |
|---|---|---|---|
| Modération | `/admin/moderation`, `/[id]` | `moderation.read` (traiter : `moderation.manage`) | `admin_signalements(…)`, `admin_signalement(id)` (consultation journalisée), `admin_traiter_signalement(…)` |
| Avis | `/admin/avis` | `reviews.read` (masquer / restaurer : `reviews.manage`) | `admin_avis(…)`, `admin_moderer_avis(id, masquer, motif)` |
| Catalogue | `/admin/catalogue` (familles et métiers ; prestations) | `catalog.read` (écrire : `catalog.write`) | `admin_catalogue()`, `admin_enregistrer_categorie(…)`, `admin_activer_categorie(…)`, `admin_prestations(…)`, `admin_activer_prestation(…)` |
| Zones | `/admin/zones` | `catalog.read` ou `zones.write` (activer : `zones.write`) | `admin_zones()`, `admin_activer_region(…)` |
| Notifications | `/admin/notifications` (dans l'application ; envois push) | `notifications.read` | `admin_notifications(…)`, `admin_envois_push(…)` |

Côté utilisateurs : `signaler(cible_type, cible_id, motif, details)` — bouton « Signaler » sur une fiche,
un avis, un message reçu (web ; mobile : fiche, avis, appui long sur un message). 20 par jour,
idempotent tant qu'ouvert, impossible sur soi-même, et un message ne se signale que dans ses propres
conversations.

### Choix du lot 2

- **Messages** : un signalement fige le seul message signalé (`extrait`). La modération le lit, jamais
  le reste de la conversation ; chaque ouverture d'un signalement est journalisée.
- **Gravité** (faible, moyenne, haute, critique) : sert à trier la file ; arnaque et harcèlement
  arrivent en « haute ». Jamais visible des utilisateurs.
- **Avis** : jamais modifiés par l'équipe. Masqués (motif obligatoire, auteur prévenu) : absents de la
  fiche, illisibles pour les autres, hors de la note ; restaurables.
- **Catalogue** : deux niveaux existants (famille → métier) ; les « types de service », tags et prix au
  niveau du catalogue n'existent pas dans le modèle et ne sont pas créés. Désactiver un métier ou une
  région passe par les règles d'accès : les versions installées des apps suivent sans mise à jour, et
  la recherche exclut les fiches concernées. Le libellé sert de clé de traduction (catalogue-en.ts).
- **Zones** : Sénégal → 14 régions (table existante) ; villes, quartiers et zones d'intervention tels
  que déclarés par les fiches. Départements et communes : non gérés (non utilisés).
- **Notifications push** : chaque envoi vers Expo est noté (`envois_push`), sans contenu de message ;
  la tâche `suivre-envois-push` (toutes les 5 min) relève la réponse. E-mails d'authentification :
  envoyés par Supabase, non suivis.

## Hors lots 1 et 2 (non affiché plutôt que simulé)

Litiges, RGPD, sécurité et sessions, statistiques détaillées, paramètres, exports : lot 3.
