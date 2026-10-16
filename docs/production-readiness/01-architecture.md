# 01 — Cartographie technique

Audit de préproduction du 16/10/2026, sur le dépôt à l'état `a8d5186` (branche `main`, à jour avec
GitHub) plus les corrections de cet audit. Chaque ligne ci-dessous a été vérifiée dans le code ou
en lecture sur les services ; rien n'est présumé.

## 1. Vue d'ensemble

```
Téléphones (iOS, Android) ── Expo / React Native ──┐
Navigateurs ── prestakonnect.com (Next.js, Vercel fra1) ──┤── Supabase (eu-central-1, Francfort)
                                                     │     Postgres 17 + RLS, Auth, Storage,
                                                     │     Edge Functions, pg_cron, pg_net, Vault
                                                     └── Services : Expo Push (APNs, FCM), Resend
                                                         (e-mails), Cloudflare Turnstile (CAPTCHA),
                                                         Twilio (SMS, non actif)
```

Monorepo pnpm 10 + Turborepo, Node 24, TypeScript 7.

| Élément | Où | Technologie (vérifiée) |
|---|---|---|
| Application web | `apps/web` | Next.js 16.3.8 (App Router, Turbopack), React 19.2.3, Tailwind 4 sans preflight, 68 pages |
| Application iOS / Android | `apps/mobile` | Expo SDK 57, React Native 0.86.3, React Navigation, 39 écrans, 3 modules natifs locaux (`coin-fenetre`, `mot-de-passe`, `sans-cache-http`) |
| Paquets partagés | `packages/` | `schemas` (Zod 4, jitless), `i18n` (fr / en), `design-tokens`, `types` (générés depuis la base), `api-client` |
| Backend / API | Supabase | API REST PostgREST + 260 fonctions SQL ; pas de serveur applicatif propre |
| Base de données | `supabase/migrations` | Postgres 17.6, 89 migrations, 44 tables (toutes en RLS), tests pgTAP (`supabase/tests`, 26 fichiers, 312 tests) |
| Fonctions serveur | `supabase/functions` | 2 Edge Functions : `admin-actions`, `supprimer-compte` (jeton exigé) |
| Tâches planifiées | pg_cron | 7 tâches actives en production (clôture, rappels, demandes sans réponse, purge des appareils, suivi des push, supervision, expiration des pièces d'identité) |

## 2. Authentification et autorisations

- **Supabase Auth** : e-mail + mot de passe (8 caractères, minuscule, majuscule et chiffre),
  confirmation d'adresse obligatoire, CAPTCHA Turnstile actif en production (inscription,
  connexion, réinitialisation), rotation des jetons de renouvellement, jeton d'accès d'une heure.
- **Site** : session en cookies HttpOnly ; aucun jeton accessible au JavaScript de la page
  (`/api/session` ne délivre qu'un jeton d'accès d'une heure) ; inactivité 60 min (30 min en admin),
  durée max 30 jours, appliquées par le proxy et dans la page.
- **Application** : session dans le trousseau iOS (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), flux PKCE.
- **Autorisations** : RLS sur chaque table ; rôles `client`, `prestataire` ; équipe dans
  `admin_membres` avec RBAC en base (refus par défaut), fonctions `admin_*` gardées par `exiger()`,
  **second facteur TOTP obligatoire** pour l'équipe (aal2), journal d'administration inaltérable.
- **Téléphone** : changement par code SMS via Supabase Auth — code prêt, **masqué** (paramètre
  `compte.sms_actif = 0`) faute de fournisseur SMS actif.

## 3. Fonctionnalités

| Fonction | État |
|---|---|
| Inscription, connexion, mot de passe oublié, changement d'adresse, appareils connectés, suppression de compte | Implémentées (site + appli) |
| Catalogue (8 familles, métiers en base), recherche, filtres, 14 régions | Implémentés |
| Fiche prestataire, photos, vignettes, prochaines dates, avis | Implémentés |
| Disponibilités (planning hebdomadaire + exceptions) | Implémentées |
| Demande de réservation, réservation directe, devis, annulation par le client | Implémentées |
| Messagerie (un fil par réservation), pièces jointes privées, masquage des coordonnées, blocage, signalement | Implémentés |
| Clôture (déclaration, confirmation, tacite, litige, historique chaîné, dossier figé) | Implémentée |
| Notifications : écran, push (Expo), e-mails (Resend), rappels la veille, préférences | Implémentées ; push réel vérifié seulement sur build |
| Vérification des prestataires (pièces, selfie, NINEA / RCCM réservés à l'équipe, effacement) | Implémentée |
| Profil (identité, photo et bannière recadrées, mes données) | Implémenté, en ligne depuis le 15/10 (site) ; appli : build 24 |
| Espace administrateur (tableau de bord, utilisateurs, prestataires, réservations, litiges, modération, journal, paramètres, supervision) | Implémenté (site), dossiers à examiner dans l'appli |
| **Paiement de l'acompte (Wave / Orange Money)** | **Absent — écarté du lancement** (décision du 16/10/2026). Le statut d'acompte est déclaratif et non modifiable par l'API ; la page Paiements de l'admin et la FAQ le disent. |
| **Vérification du téléphone par SMS** | Code prêt, **inactif** (pas de fournisseur SMS en production) |
| Statistiques prestataire, abonnement, solde en ligne | Hors périmètre (CLAUDE.md) |

Recherche de restes : **aucun** `TODO`, `FIXME`, `HACK` ni donnée fictive dans le code applicatif.
Seul le **contenu juridique publié** contient des champs à compléter (`[ADRESSE COMPLÈTE]`,
`[NUMÉRO]` pour NINEA, RCCM, téléphone ; durées entre crochets), affichés sous un bandeau « projet ».

## 4. Stockage des fichiers

| Compartiment | Accès | Contenu | Règle |
|---|---|---|---|
| `fiches` | public | photos des fiches + vignettes 640 px | dossier = propriétaire ; URL contrôlée en base |
| `profils` | public | photo de profil, bannière | dossier = propriétaire ; nom aléatoire imposé |
| `messages` | privé | pièces jointes des conversations | participants seuls ; URL signée d'une heure |
| `verifications` | privé | pièces d'identité, selfie, NINEA / RCCM | prestataire + équipe (consultation journalisée) ; effacées à la validation ou après 30 jours |
| `litiges` | privé | pièces des litiges | parties + équipe |

## 5. Services externes et points de défaillance

| Service | Rôle | Compte | Point de défaillance |
|---|---|---|---|
| Supabase | base, auth, fichiers, fonctions | **offre gratuite**, organisation « Altair-01's Org » (développeur) | **unique pour tout** ; sans sauvegarde automatique ; mise en veille possible |
| Vercel | site, fonctions serveur (fra1) | offre **Hobby** | site indisponible ; usage commercial non couvert par l'offre |
| IONOS | domaine, DNS, messagerie contact@ | entreprise | DNS |
| Resend | e-mails d'authentification et de la base | entreprise (contact@) | e-mails non remis |
| Expo Push → APNs / FCM | notifications | organisation `presta-konnect` | push non remis (les notifications restent dans l'écran) |
| Cloudflare Turnstile | CAPTCHA | — | inscription et connexion bloquées si Cloudflare tombe |
| Twilio | SMS | essai, compte du développeur | **non actif** |
| Apple App Store Connect / TestFlight | distribution iOS | Individuel (Khady Drame) | — |
| Google Search Console | référencement | compte du développeur (provisoire) | — |
| Wave / Orange Money | paiement | **aucun** | fonction absente |

Pas de cartographie ni de géolocalisation (régions et quartiers saisis), pas d'analytics actif
(mesure Vercel prête, désactivée).

## 6. Hébergement, environnements et secrets

- **Domaine** `prestakonnect.com` (IONOS) → Vercel ; HTTPS Let's Encrypt (jusqu'au 27/12/2026),
  TLS 1.2 et 1.3 seulement, `http` et `www` redirigés (308), HSTS deux ans.
- **Environnements** : développement (base Supabase locale Docker, site 3100) ; test (base locale,
  site de production compilé sur le port 3400 pour la campagne d'audit) ; **production**. Il n'y a
  **pas de préproduction distante** : la production est le seul environnement en ligne.
- **Secrets** : `apps/mobile/.env` et `apps/web/.env*` non versionnés ; clés de signature et API
  dans `~/Developer/presta-cles/` ; clé Resend dans Vault ; variables Vercel limitées à l'adresse
  et la clé anon. Aucun secret trouvé dans le dépôt (contrôle de l'audit du 01/10, relu ici).
- **Déploiement** : manuel par `scripts/deployer-site.sh` (contrôles automatiques avant
  compilation) ; un push sur `main` ne déploie pas ; migrations par `scripts/pousser-migrations.sh`
  (sauvegarde préalable). Pas de CI GitHub (`.github/workflows` absent ; proposition au 10).

## 7. Supervision

Erreurs du site, du serveur et de l'appli remontées en base (`signaler_erreur`, données masquées),
alertes par e-mail aux Super Admins (tâche `supervision`), sonde `/api/sante`. **Aucun service
externe** n'appelle encore la sonde.
