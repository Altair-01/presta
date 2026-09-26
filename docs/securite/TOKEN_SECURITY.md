# Jetons et clés — Presta Konnect

## Clés embarquées dans les clients

| Emplacement | Contenu | Statut |
|---|---|---|
| Bundle web (`.next/static`) | URL Supabase + clé **anon** (JWT `role: anon`) | PASS |
| Application iOS (ipa) | URL Supabase + clé **anon** | PASS |
| Occurrence « service_role » dans le bundle web | code de la bibliothèque qui vérifie le préfixe `sb_secret_`, pas une clé | faux positif |

Aucune clé `service_role`, aucun secret de signature, aucun jeton Expo/Apple/Google dans le dépôt. Les secrets (keystore Android, clé .p8, `apple.env`, `vercel.env`, comptes de démonstration) sont hors dépôt, dans `~/Developer/presta-cles` et `~/.appstoreconnect`.

## Validation des JWT par le serveur (tests locaux)

| Attaque | Résultat attendu | Résultat |
|---|---|---|
| Revendications modifiées (`sub`, `role: service_role`) sans resignature | 401 | PASS |
| `alg: none` | 401 | PASS |
| Signé avec un autre secret | 401 | PASS |
| Jeton expiré | 401 | PASS |
| Jeton malformé / vide | 401 | PASS |

## Jetons de rafraîchissement

| Contrôle | Résultat |
|---|---|
| Rotation à chaque rafraîchissement | PASS |
| Grand-parent réutilisé refusé | PASS |
| Parent direct toléré (intervalle de réutilisation 10 s) | NOTE — comportement GoTrue |
| Réutilisation détectée ne révoque pas la session active | NOTE — comportement GoTrue |
| Révoqué après déconnexion (locale / globale) | PASS |
| Révoqué sur les autres appareils après changement de mot de passe | PASS (ajouté) |

## Jetons de notification (Expo push)

Stockés dans `public.appareils`, lisibles uniquement par leur titulaire (RLS). Un jeton ré-enregistré par un autre compte est d'abord retiré à l'ancien titulaire (déclencheur `appareils_reattribution`). Supprimé à la déconnexion, avant la fermeture de session.

## URL signées (Storage)

Buckets `messages` et `verifications` privés ; accès par URL signée courte, générées seulement pour les participants (vérifié : un tiers obtient un refus). Bucket `fiches` public (photos de vitrine, par conception).

## Web : jetons hors de portée des scripts (seconde passe)

Le jeton de rafraîchissement reste dans un cookie HttpOnly ; la page ne reçoit qu'un jeton d'accès d'une
heure (`/api/session`, même origine, `no-store`). Voir COOKIE_AUDIT.md.

## Suppression de compte

La fonction `supprimer-compte` tient la clé de service côté serveur (variable d'environnement de Supabase,
jamais dans un client) et n'agit que sur le compte du jeton présenté.

## Statut : PASS avec 2 NOTE (limites GoTrue)
