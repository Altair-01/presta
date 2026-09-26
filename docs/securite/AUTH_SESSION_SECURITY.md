# Authentification et sessions — Presta Konnect

Audit du 26 septembre 2026. Périmètre : application mobile (Expo), plateforme web (Next.js 16), backend Supabase (GoTrue, PostgREST, Storage, Realtime).
Tests d'attaque exécutés uniquement sur la base locale (`scripts/audit-securite.py`, refuse toute API autre que 127.0.0.1).

## Architecture

| Élément | Mobile | Web |
|---|---|---|
| Fournisseur | Supabase Auth (GoTrue) | Supabase Auth (GoTrue) via `@supabase/ssr` |
| Méthode | e-mail + mot de passe | e-mail + mot de passe |
| Flux | mot de passe ; lien de récupération en **PKCE** | PKCE (`/auth/callback` échange le code côté serveur) |
| Stockage de session | SecureStore (Keychain / Keystore), `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, découpé en morceaux | cookies **HttpOnly** ; jeton d'accès d'une heure en mémoire, par `/api/session` |
| Rafraîchissement | `autoRefreshToken`, `detectSessionInUrl: false` | proxy Next (`src/proxy.ts`) rafraîchit à chaque requête |
| Vérification serveur | RLS PostgreSQL sur `auth.uid()` | idem + `getUser()` côté serveur (jamais `getSession()` pour décider) |

## Cycle de vie

| Étape | Comportement | Statut |
|---|---|---|
| Inscription | mot de passe ≥ 8 car., majuscule, minuscule, chiffre (schéma partagé `@presta/schemas`) | PASS (côté app) — la règle serveur est plus faible, voir recommandations |
| Connexion | message d'erreur générique, pas d'énumération de comptes | PASS |
| Jeton d'accès | JWT HS256, 1 h | PASS |
| Rafraîchissement | rotation à chaque usage ; un grand-parent réutilisé est refusé | PASS |
| Réutilisation d'un jeton de rafraîchissement | le parent direct reste toléré 10 s ; la réutilisation ne révoque pas la session active | NOTE (limite GoTrue, non configurable) |
| Déconnexion locale | session du navigateur/appareil révoquée côté serveur, cookie supprimé, « Retour » ne réaffiche pas le compte | PASS |
| Déconnexion de tous les appareils | nouveau bouton web et mobile (`scope: 'global'`), confirmation demandée | PASS (ajouté) |
| Changement de mot de passe | les autres sessions sont révoquées (`scope: 'others'`) | PASS (ajouté) |
| Lien de récupération | usage unique ; PKCE partout : le code ne s'échange qu'avec le vérificateur de l'appareil demandeur (testé : autre appareil refusé, rejeu refusé) | PASS |
| Redirection après connexion | `destinationSure()` : chemins internes uniquement (`//evil`, `/\evil`, `https://…` → `/recherche`) | PASS (corrigé) |
| Pages privées | redirection vers `/connexion`, `Cache-Control: private, no-store` | PASS (ajouté) |
| Suppression de compte | libre-service web et mobile ; complète, ou anonymisation si historique ; refus si réservation en cours ; connexion bloquée ensuite | PASS (ajouté) |

## Défauts corrigés pendant l'audit

1. **Redirection ouverte** — `/auth/callback?suite=` et le paramètre `retour` du formulaire acceptaient une URL externe. Corrigé par `apps/web/src/lib/destination.ts`.
2. **Notifications d'un autre compte après déconnexion** — la ligne `appareils` était supprimée après la fermeture de session, donc bloquée par la RLS ; le compte suivant sur le même téléphone recevait les notifications du précédent. Corrigé côté serveur (déclencheur `appareils_reattribution`, migration `20260927100000`, déjà en ligne) et côté app (`lib/deconnexion.ts` supprime avant `signOut`).
3. **Pas de révocation globale** — ajout de « Déconnecter tous les appareils » (web et mobile).
4. **Sessions conservées après changement de mot de passe** — `signOut({ scope: 'others' })` ajouté (web et mobile).
5. **Pages privées mises en cache** — en-tête `private, no-store` ajouté par le proxy.

## Risques résiduels

- Un jeton d'accès reste valide jusqu'à 1 h après la déconnexion (JWT sans état). Réduire la durée dans le tableau de bord si nécessaire.
- Pas de délai maximal de session ni d'expiration pour inactivité (option Supabase Pro).
