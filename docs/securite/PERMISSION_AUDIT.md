# Permissions — Presta Konnect

Deux volets : les autorisations applicatives (qui peut faire quoi sur les données) et les permissions de l'appareil (caméra, photos, notifications).

## 1. Autorisations applicatives

La RLS est active sur les 19 tables du schéma `public`. Les fonctions sensibles sont `SECURITY DEFINER`, avec `search_path` fixé et contrôle du rôle par `auth.role()` / `auth.uid()`.

| Action | Anonyme | Client | Prestataire | Équipe | Test |
|---|---|---|---|---|---|
| Lire catégories, régions, fiches publiées, prestations, avis | oui | oui | oui | oui | PASS |
| Lire les coordonnées privées d'un profil (`profils_contact`) | non | soi seulement | soi seulement | oui | PASS |
| Lire / écrire les messages d'une conversation | non | participant | participant | non | PASS (tiers refusé) |
| Lire les réservations | non | les siennes | les siennes | — | PASS |
| Lire les notifications, favoris, appareils | non | les siens | les siens | — | PASS |
| Créer une fiche ou une prestation | non | **non** | sa fiche | — | PASS |
| Modifier la fiche d'un autre | non | non | non | — | PASS |
| Se marquer « vérifié » | non | non | **non** | — | PASS |
| Examiner une vérification (`examiner_verification`) | non | non | non | oui | PASS |
| Changer son propre rôle | non | non | non | — | PASS |
| Lire les pièces de vérification (bucket privé) | non | non | les siennes | oui | PASS |

59 contrôles au total dans `scripts/audit-securite.py`, 0 échec.

## 2. Permissions de l'appareil (mobile)

| Permission | Quand elle est demandée | Si refusée | Déclarée |
|---|---|---|---|
| Notifications | après connexion, une fois | l'app fonctionne ; pas de push | oui |
| Photos | au moment de joindre une photo | message + bouton « Ouvrir les réglages » (ajouté) | oui, texte d'usage FR |
| Caméra | au moment de photographier (vérification, pièce jointe) | message + « Ouvrir les réglages » (ajouté) | oui |
| Localisation, micro, contacts | jamais demandées | — | non utilisées |

Aucune permission demandée au démarrage ; chacune est demandée au moment où l'utilisateur fait l'action qui en a besoin.

## 3. Permissions du navigateur (web)

En-tête `Permissions-Policy: geolocation=(), microphone=(), camera=(self), payment=()`. Aucune demande de notification web ni de géolocalisation.

## Statut : PASS
