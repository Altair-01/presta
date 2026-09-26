# Modules — lot 1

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

## Hors lot 1 (non affiché plutôt que simulé)

Signalements, litiges, modération, avis (masquage), catalogue, zones, notifications, RGPD, sécurité et
sessions, statistiques détaillées, paramètres, exports : lots 2 et 3.
