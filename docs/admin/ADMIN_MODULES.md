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

## Lot 3

| Module | Adresse | Permission | Données (fonction) |
|---|---|---|---|
| Litiges | `/admin/litiges`, `/[id]` | `disputes.read` (écrire, décider : `disputes.manage`) | `admin_litiges(…)`, `admin_litige(id)`, `admin_ecrire_litige(id, contenu, interne)`, `admin_decider_litige(id, statut, décision, remboursement_propose)` |
| Données personnelles | `/admin/donnees` | `privacy.read` (consigner, traiter, exporter : `privacy.manage`) | `admin_demandes_donnees(…)`, `admin_creer_demande_donnees(email, type, précisions)`, `admin_traiter_demande_donnees(id, statut, réponse)`, `admin_exporter_donnees(id)` |
| Sécurité | `/admin/securite` | `security.read` | `admin_securite(du, au)` |
| Sessions (fiche utilisateur) | `/admin/utilisateurs/[id]` | `security.read` (révoquer : `sessions.revoke`) | `admin_sessions(id)`, `admin_revoquer_sessions(id, session, raison)` |
| Statistiques | `/admin/statistiques` | `analytics.read` | `admin_statistiques(du, au)` |
| Paramètres | `/admin/parametres` | `settings.read` (modifier : `settings.write`, Super Admin seul) | `admin_parametres()`, `admin_modifier_parametre(clé, valeur, raison)` |
| Exports CSV | listes utilisateurs, prestataires, réservations, journal | `exports.run` **et** la lecture du type (`users.read`, `providers.read`, `bookings.read` ou `payments.read`, `audit.read`) | `admin_exporter(type, du, au)` |

Côté utilisateurs : `ouvrir_litige(réservation, motif, description)`, `mes_litiges()`,
`mon_litige(id)`, `repondre_litige(id, contenu, pièce)` — web (`/litiges`) et mobile (« Mes litiges »).

### Choix du lot 3

- **Litiges** : ouverts par le client ou le prestataire d'une réservation confirmée, terminée ou
  annulée, dans le délai paramétré après la prestation (30 jours par défaut) ; un seul litige ouvert
  par réservation ; l'autre partie est notifiée. Motifs : prestation non réalisée, qualité, retard,
  annulation abusive, paiement, comportement, autre. Statuts : ouvert → en examen → informations
  demandées (une réponse d'une partie le remet en examen) → résolu, rejeté ou clos.
- **Fil propre au litige** : parties et équipe y écrivent ; la conversation privée des parties n'y
  figure pas et l'équipe ne la lit pas. Les notes internes de l'équipe ne sont jamais montrées aux
  parties. Pièces jointes (images, PDF, 10 Mo) dans le stockage privé `litiges`, lisibles par les
  deux parties et par `disputes.read` ; dépôt sur le web.
- **Décision** : texte obligatoire (sauf « en examen »), envoyé aux deux parties et journalisé. Le
  « remboursement proposé » est un montant **consigné** : aucun paiement ne transite par la
  plateforme (SCRUM-11), rien n'est versé.
- **Données personnelles** : pas de formulaire côté utilisateurs (décision du 26/09/2026). L'équipe
  consigne les demandes reçues (accès, portabilité, rectification, suppression, opposition, autre) ;
  chacune reçoit une échéance interne paramétrable (30 jours par défaut). Les suppressions faites par
  les utilisateurs eux-mêmes sont consignées automatiquement, sans donnée identifiante. L'export
  (JSON) n'est possible que pour une demande d'accès ou de portabilité **en cours**, liée à un compte ;
  la personne le reçoit par un canal choisi par l'équipe. La page aide à tenir les demandes ; elle ne
  garantit pas à elle seule la conformité juridique.
- **Cookies et consentement** : deux cookies seulement (session HttpOnly, langue) ; aucun traceur,
  donc aucun consentement à recueillir ni registre à superviser (voir `docs/securite/COOKIE_AUDIT.md`).
- **Sécurité** : événements du journal de Supabase Auth sur la période (connexions, déconnexions,
  inscriptions, réinitialisations, changements de mot de passe, suppressions, jetons révoqués),
  alertes sur 24 h (5 réinitialisations ou plus pour une adresse, 5 comptes ou plus depuis une même
  IP), comptes sanctionnés, changements sensibles et actions refusées ou en échec du journal
  d'audit, sessions ouvertes. Les tentatives de connexion échouées ne sont pas journalisées par
  Supabase Auth : elles ne sont pas affichées.
- **Sessions** : appareil (déduit du navigateur), adresse IP, dates ; jamais de jeton. Révoquer
  supprime la session : le jeton de rafraîchissement ne sert plus, le jeton d'accès déjà délivré
  expire au plus tard une heure après. Raison obligatoire ; impossible sur soi-même ; un compte de
  l'équipe ne se révoque qu'avec `admins.manage`.
- **Statistiques** : chaque indicateur est calculé sur des données réelles de la période
  (inscriptions, conversion conversation → demande et demande → confirmation, clients récurrents,
  demandes par statut, famille et région, volume déclaré, prestataires les plus actifs, note
  moyenne des avis visibles). Montants déclaratifs.
- **Paramètres** : seulement les règles que la base applique réellement, chacune bornée (délai de
  réponse d'un prestataire 12–168 h, demandes en attente par client et prestataire 1–10,
  signalements par jour 1–100, délai d'ouverture d'un litige 1–365 jours, échéance d'une demande
  sur les données 1–90 jours). Modification confirmée, motivée, journalisée, immédiate.
- **Exports** : CSV (séparateur `;`, BOM pour Excel), 10 000 lignes au plus (l'interface le signale
  quand la limite est atteinte), filtrés par la période choisie. Une cellule qui commence par `=`,
  `+`, `-` ou `@` est neutralisée (pas de formule exécutée dans un tableur). Chaque export est
  journalisé avec son nombre de lignes.

## Non disponible (non affiché plutôt que simulé)

- Paiements, commissions, remboursements effectifs, webhooks : aucun prestataire de paiement
  intégré (SCRUM-11).
- Conversion recherche → demande : les recherches ne sont pas enregistrées.
- Délai de réponse des prestataires : l'heure de la réponse n'est pas enregistrée.
- Rétention par cohortes : trop peu d'historique pour être significative.
- Tentatives de connexion échouées : non journalisées par Supabase Auth.
- Formulaire « mes données » côté utilisateurs : écarté pour l'instant (la suppression de compte
  existe déjà).
- Départements et communes : non utilisés par les fiches.
