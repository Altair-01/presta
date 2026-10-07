# Rôles et permissions

## Modèle

- `admin_membres (profil_id, role_cle)` : appartenance à l'équipe, **source de vérité**.
  `profils.role` reste le rôle sur la place de marché (client, prestataire).
- `admin_roles`, `admin_permissions`, `admin_role_permissions` : rôles et permissions.
- Ces quatre tables ont la RLS activée **sans aucune règle** et aucun droit pour `anon` /
  `authenticated` : elles ne se lisent et ne s'écrivent que par des fonctions.
- `a_la_permission(p)` : la personne connectée a-t-elle `p` ? `exiger(p)` : sinon erreur 42501.
- `permission_de(personne, p)` : réservée à la clé de service (fonctions serveur).
- `is_admin()` = membre de l'équipe, quel que soit le rôle (écrans mobiles existants).

## Permissions

`dashboard.read`, `analytics.read`, `users.read`, `users.write`, `providers.read`,
`providers.validate`, `providers.suspend`, `bookings.read`, `bookings.manage`, `payments.read`,
`payments.refund`, `catalog.read`, `catalog.write`, `zones.write`, `reviews.read`,
`reviews.manage`, `moderation.read`, `moderation.manage`, `disputes.read`, `disputes.manage`,
`notifications.read`, `privacy.read`, `privacy.manage`, `security.read`, `sessions.revoke`,
`audit.read`, `exports.run`, `admins.manage`, `settings.read`, `settings.write`.

Toutes servent depuis le lot 3, sauf `payments.refund` : aucun paiement ne transite par la
plateforme, donc rien à rembourser ; la permission est réservée pour l'intégration des paiements
(SCRUM-11). Un « remboursement proposé » dans un litige relève de `disputes.manage` : c'est une
décision consignée, pas un paiement.

## Rôles

| Rôle | Permissions |
|---|---|
| Super Admin | toutes |
| Admin | toutes sauf `admins.manage` et `settings.write` (les paramètres se lisent, ne se modifient pas) |
| Modération | tableau de bord, lecture utilisateurs / prestataires / réservations, avis, signalements, lecture des litiges |
| Support | tableau de bord, utilisateurs (lecture, suspension), prestataires (lecture), réservations (lecture, annulation), litiges, notifications, données personnelles, sécurité (lecture) |
| Finance | tableau de bord, statistiques, réservations (lecture), paiements, exports |
| Opérations | tableau de bord, statistiques, prestataires (lecture, validation), catalogue, zones, réservations (lecture), avis (lecture), notifications |

## Règles existantes durcies

Les règles et fonctions qui s'appuyaient sur `is_admin()` vérifient désormais une permission :
catalogue (`catalog.write`), suppression d'avis (`reviews.manage`), dossiers et pièces de
vérification, y compris le stockage (`providers.read`), validation (`providers.validate`),
changement de rôle (`users.write`). Un membre « Finance » ne voit donc aucune pièce d'identité.

## Garde-fous

- Personne ne s'ajoute à l'équipe, ne change son rôle ni ne se retire lui-même.
- L'équipe garde toujours au moins un Super Admin.
- Les paramètres ne se modifient que par un Super Admin (07/10/2026) : `settings.write` n'appartient
  qu'à ce rôle, et une contrainte de `admin_role_permissions` (`parametres_super_admin_seul`) refuse
  de la donner à un autre.
- Un compte de l'équipe ne peut être sanctionné que par qui détient `admins.manage` ; de même pour
  la révocation de ses sessions.
- Personne ne révoque ses propres sessions depuis l'administration.
- Un export demande `exports.run` **et** la permission de lecture du type exporté : Finance exporte
  les réservations, pas les utilisateurs ; Modération n'exporte rien.
- L'export des données d'une personne (`privacy.manage`) n'est possible que dans le cadre d'une
  demande d'accès ou de portabilité en cours.

Super Admin initial : le compte de `omzosonko@gmail.com` (migration `20261001100000`).
