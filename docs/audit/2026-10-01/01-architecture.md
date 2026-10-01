# Phase 1 — Architecture (audit du 1er octobre 2026)

Inventaire établi en lisant le code et en interrogeant la base **locale** (même
schéma que la production : 65 migrations appliquées des deux côtés). Rien n'a été
modifié pendant cette phase.

## Vue d'ensemble

| Couche | Technologie | Où |
|---|---|---|
| Site web | Next.js 16.3 (App Router), React 19.2, proxy `proxy.ts` | `apps/web`, hébergé sur Vercel (Francfort) |
| Application mobile | Expo SDK 57, React Native 0.86, React Navigation 7 | `apps/mobile`, iOS (TestFlight, build 12) et Android (APK) |
| Données et API | Supabase : PostgreSQL 17 + PostgREST + GoTrue + Storage + Realtime | projet `presta` (Francfort) ; local par Docker |
| Logique serveur | Fonctions SQL (110 appelables par l'API), déclencheurs, 5 tâches `pg_cron`, 2 Edge Functions (Deno) | `supabase/migrations`, `supabase/functions` |
| Envois | Push : Expo → APNs / FCM, appelé par `pg_net` ; e-mails : Resend (clé dans Vault) | déclencheurs SQL |
| Partagé | types générés, schémas Zod, traductions (1 670 textes), jetons de design | `packages/*` |

Il n'y a pas de serveur applicatif propre : le site et l'application parlent
directement à Supabase avec la **clé anonyme publique**, et toute la sécurité repose
sur la base (RLS, droits sur les fonctions, déclencheurs). Le site ajoute une couche
de session (cookies HttpOnly) et une politique de sécurité de contenu.

## Points d'entrée (surface d'attaque)

| Type | Inventaire |
|---|---|
| Pages web | 53 pages, dont 22 sous `/admin` |
| Routes Next | `GET /api/session` (jeton d'accès d'une heure, même origine seulement), `POST /api/activite` (signal d'activité), `GET /auth/callback` (échange PKCE), `GET /en` (langue) |
| Actions serveur Next | `ouvrirSession`, `fermerSession`, `demanderReinitialisation`, `envoyerCodeMotDePasse`, `changerMotDePasse`, `supprimerMonCompte` |
| PostgREST — tables | 35 tables `public`, **toutes avec RLS**. 13 sans aucune politique (inaccessibles par l'API : tables d'équipe, journaux, litiges, signalements, paramètres) |
| PostgREST — fonctions | 110 appelables : 33 par un visiteur, 77 par un compte connecté, dont 52 `admin_*` (contrôle de permission interne) |
| Edge Functions | `supprimer-compte` (POST, jeton de session), `admin-actions` (POST, bloquer/débloquer une connexion) |
| Storage | `fiches` (public, images ≤ 5 Mo), `messages` (privé, ≤ 25 Mo, images/vidéos/PDF), `verifications` (privé, ≤ 10 Mo), `litiges` (privé, ≤ 10 Mo) |
| GoTrue | inscription, connexion, réinitialisation PKCE, réauthentification, sessions |
| Realtime | abonnements aux messages et notifications (soumis à la RLS) |
| Mobile | schéma `presta://` (et `sn.presta.app://` ajouté par Expo sur iOS) ; un seul traitement : le code d'un lien de réinitialisation |
| Tâches planifiées | `cloturer-prestations` (h+5), `purger-appareils-invalides` (h+20), `rappels-veille` (8 h–20 h), `signaler-demandes-sans-reponse` (/15 min), `suivre-envois-push` (/5 min) |

## Authentification et session

- **Web** : connexion par e-mail et mot de passe dans le navigateur, puis l'action
  serveur `ouvrirSession` range la session dans des cookies **HttpOnly, SameSite=Lax,
  Secure** (en production). Le navigateur n'obtient qu'un jeton d'accès d'une heure
  via `/api/session` ; le jeton de rafraîchissement ne quitte jamais les cookies.
  Le proxy renouvelle la session à chaque page et ferme la session au-delà des
  limites réglées par l'équipe (inactivité, 30 min pour `/admin`, durée maximale).
- **Mobile** : session dans le trousseau / Keystore (`expo-secure-store`), flux PKCE,
  rafraîchissement automatique au premier plan seulement.
- Réinitialisation du mot de passe en PKCE (le lien seul n'ouvre pas de session) ;
  changement de mot de passe avec code de réauthentification au-delà de 24 h de
  session ; déconnexion des autres appareils après changement.
- **Pas de MFA**, pas de captcha (SCRUM-89), pas de protection contre les mots de
  passe compromis (offre Pro, SCRUM-90).

## Autorisation

- Rôle de profil : `client`, `prestataire`, `admin` ; statut de compte : `actif`,
  `suspendu`, `bloque`. Compte supprimé : effacé, ou anonymisé et banni quand un
  historique de réservations existe.
- Équipe : 6 rôles (Super Admin, Admin, Modération, Support, Finance, Opérations),
  30 permissions, refus par défaut ; `a_la_permission()` dans chaque fonction
  `admin_*` et dans les politiques de stockage.
- Toutes les fonctions `SECURITY DEFINER` fixent leur `search_path`.

## En-têtes et navigateur

CSP à nonce et `strict-dynamic` posée par le proxy à chaque requête,
`frame-ancestors 'none'`, `X-Frame-Options: DENY`, HSTS 2 ans `includeSubDomains`,
`nosniff`, `Referrer-Policy`, `Permissions-Policy`, `poweredByHeader` désactivé.
Pages privées en `Cache-Control: private, no-store`.

## Données sensibles

Pièces d'identité et justificatifs (bucket `verifications`, consultation tracée),
messages et pièces jointes (privés, liens signés d'une heure), lieu des prestations,
litiges et preuves, jetons de notification des appareils. Aucune donnée bancaire :
**aucun paiement n'est intégré** (statut d'acompte déclaratif seulement).

## Configuration et livraison

- Variables du site : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  (publiques). Aucun secret serveur côté site. Mobile : `SUPABASE_URL`,
  `SUPABASE_ANON_KEY` dans `.env` (non versionné).
- Secrets hors dépôt : `~/Developer/presta-cles` (clé Android, clé APNs, accès Apple,
  jeton Vercel), `~/.appstoreconnect`, Vault Supabase (clé Resend).
- **Pas d'intégration continue** : aucun workflow GitHub. Déploiement du site depuis
  le poste (`scripts/deployer-site.sh`, build Vercel local), migrations poussées à la
  main (`supabase db push`), builds iOS et Android locales.
- Pas d'environnement de préproduction : local et production seulement.
- Pas de linter (ESLint absent) ; contrôle de types TypeScript strict ; tests :
  95 pgTAP (8 fichiers), 30 Playwright (15 fichiers).

## Ce que l'interface affiche sans l'avoir

- **Paiement de l'acompte** : la page admin Paiements ne montre que l'indicateur
  déclaratif `acompte_statut` ; aucune transaction, aucun webhook. Phase 7 de Jira.
- **SMS** : aucun envoi de SMS dans le projet.
