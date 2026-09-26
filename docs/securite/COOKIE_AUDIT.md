# Cookies — Presta Konnect

Inventaire relevé dans le navigateur (local et https://presta-konnect.vercel.app). L'application mobile n'utilise pas de cookies.

| Nom | Rôle | Catégorie | Durée | Path | SameSite | Secure | HttpOnly | Posé par |
|---|---|---|---|---|---|---|---|---|
| `sb-<ref>-auth-token` (+ `.0`, `.1` si découpé) | session Supabase | strictement nécessaire | 1 an (renouvelé ; la session réelle dépend du jeton) | `/` | Lax | oui en production | **oui** | serveur uniquement (`@supabase/ssr`, `lib/supabase/cookies.ts`) |
| `sb-<ref>-auth-token-code-verifier` | vérificateur PKCE, le temps du retour e-mail | strictement nécessaire | session | `/` | Lax | oui en production | **oui** | serveur (action « mot de passe oublié ») |
| `langue` | langue choisie (fr/en) | préférence fonctionnelle | 1 an | `/` | Lax | oui en https | non | `components/Langue.tsx`, `public/menu.js` |

Aucun cookie tiers, publicitaire ou de mesure d'audience. Aucun script tiers chargé.

## Cookie de session HttpOnly (seconde passe)

Aucun script de la page ne lit la session, pas même un script injecté. Le client Supabase du navigateur
(données, temps réel, dépôts de fichiers) reçoit un **jeton d'accès d'une heure** par `GET /api/session`
(même origine uniquement, `no-store`), gardé en mémoire ; le **jeton de rafraîchissement ne quitte jamais les
cookies**. Un XSS ne pourrait donc emporter qu'un jeton d'une heure, pas une session durable — et la CSP à
nonce l'empêche de s'exécuter.

- Connexion : appel à Supabase depuis le navigateur (les limites de débit restent par visiteur), puis la
  session est remise à une action serveur qui l'écrit en cookies HttpOnly ; le client de connexion ne
  conserve rien.
- Déconnexion (locale ou tous appareils), mot de passe oublié, nouveau mot de passe, suppression de compte :
  actions serveur (`app/actions/compte.ts`), protégées par la vérification d'origine de Next.
- Les onglets ouverts apprennent une connexion ou une déconnexion par `BroadcastChannel`.

Vérifié en local (développement et compilation de production) : `document.cookie` ne montre que `langue`.

## Corrections

- Options de cookie centralisées (`lib/supabase/cookies.ts`) : `SameSite=Lax`, `Secure` en production, `Path=/`, durée explicite — auparavant les valeurs par défaut de la bibliothèque (400 jours).
- Cookie `langue` : attribut `Secure` ajouté en https.

## Statut : PASS
