# Cookies — Presta Konnect

Inventaire relevé dans le navigateur (local et https://presta-konnect.vercel.app). L'application mobile n'utilise pas de cookies.

| Nom | Rôle | Catégorie | Durée | Path | SameSite | Secure | HttpOnly | Posé par |
|---|---|---|---|---|---|---|---|---|
| `sb-<ref>-auth-token` (+ `.0`, `.1` si découpé) | session Supabase | strictement nécessaire | 1 an (renouvelé ; la session réelle dépend du jeton) | `/` | Lax | oui en production | **non** | `@supabase/ssr` (`lib/supabase/cookies.ts`) |
| `sb-<ref>-auth-token-code-verifier` | vérificateur PKCE, le temps du retour e-mail | strictement nécessaire | session | `/` | Lax | oui en production | non | `@supabase/ssr` |
| `langue` | langue choisie (fr/en) | préférence fonctionnelle | 1 an | `/` | Lax | oui en https | non | `components/Langue.tsx`, `public/menu.js` |

Aucun cookie tiers, publicitaire ou de mesure d'audience. Aucun script tiers chargé.

## Pourquoi le cookie de session n'est pas HttpOnly

Le client Supabase du navigateur (Realtime des messages, envoi de pièces jointes, actions) lit la session. Le rendre HttpOnly imposerait de faire passer toutes ces opérations par le serveur. Le risque (vol par XSS) est atténué par :

- une CSP à nonce sur toutes les pages de l'application (`script-src 'self' 'nonce-…' 'strict-dynamic'`, pas de `unsafe-inline` pour les scripts) ;
- une CSP stricte `script-src 'self'` sur la vitrine ;
- l'absence de `dangerouslySetInnerHTML` sur du contenu utilisateur ;
- `connect-src` limité à l'origine Supabase (un script injecté ne peut pas exfiltrer vers un autre domaine par fetch).

## Corrections

- Options de cookie centralisées (`lib/supabase/cookies.ts`) : `SameSite=Lax`, `Secure` en production, `Path=/`, durée explicite — auparavant les valeurs par défaut de la bibliothèque (400 jours).
- Cookie `langue` : attribut `Secure` ajouté en https.

## Statut : PASS avec NOTE (cookie de session non HttpOnly, choix documenté)
