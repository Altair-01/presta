# 10 — Configuration de production et déploiement

## 1. Configuration (vérifiée sans révéler de valeur)

| Élément | Constat |
|---|---|
| Vercel — variables de production | 3 : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `INDEXATION` (ordinaire, lue à la compilation) ; aucune variable de prévisualisation |
| Vercel — région | `fra1` (fonctions à côté de la base, Francfort) |
| Vercel — offre | **Hobby** : réservée par ses conditions à un usage non commercial → passer en **Pro** avant l'ouverture publique (P2) |
| Vercel — déploiement Git | désactivé sur `main` (`vercel.json`) : rien ne part sans le script |
| Vercel — protection des déploiements | active sur les adresses de prévisualisation (« Vercel Authentication ») |
| Supabase — projet | `eu-central-1`, Postgres 17.6, sain ; **offre gratuite** (voir 08) |
| Supabase — Auth | confirmation d'adresse, CAPTCHA Turnstile, TOTP, rotation des jetons, SMTP Resend ; adresses de retour : `https://prestakonnect.com/**`, ancienne adresse Vercel, `presta://**` ; **« Secure password change » désactivé** (SEC-01) ; fournisseur SMS absent |
| Supabase — fonctions | `admin-actions` v3, `supprimer-compte` v2, jeton exigé |
| DNS / HTTPS | IONOS → Vercel ; certificat Let's Encrypt jusqu'au 27/12/2026 (renouvelé par Vercel) ; HSTS |
| CORS | API Supabase ouverte (normal : clé publique + RLS) ; le site n'expose aucune API tierce hors `/api/session`, `/api/activite` (même origine) et `/api/sante` |
| Appli | `.env` → adresse + clé anon, intégrées à la compilation ; `eas.json` (development / preview / production) ; build locale signée (`build-ios.sh`) |

## 2. Chaîne actuelle

```
code → commit (main) → push GitHub (ne déploie pas)
     → ./scripts/pousser-migrations.sh   (sauvegarde production, puis db push confirmé)
     → ./scripts/deployer-site.sh         (controles.sh : migrations en production, traductions,
                                            types, lint, tests unitaires, pgTAP → build → déploiement)
     → ./scripts/build-ios.sh / build-android.sh (mêmes contrôles) → TestFlight / APK
```

Points forts : contrôles bloquants avant chaque mise en production, sauvegarde avant chaque
migration, refus de compiler avec une variable sensible ou une archive React Native *debug*.
Manques : **pas d'intégration continue** (les contrôles ne tournent que sur la machine du
développeur), pas de préproduction en ligne, la suite E2E et la campagne d'audit ne font pas
partie des contrôles automatiques.

## 3. Pipeline proposée

Fichier prêt, non activé : [`ci-propose.yml`](ci-propose.yml) — installation reproductible,
traductions, types, lint, tests unitaires, audit des dépendances du site, base locale + pgTAP,
invariants de sécurité, E2E, campagne d'audit en mode production ; déploiement manuel après CI
verte ; contrôles après déploiement ; retour arrière documenté.

## 4. Après chaque déploiement (tests smoke)

1. `GET /api/sante` → 200, `base: ok`.
2. Accueil, `/recherche`, une fiche, `/services` → 200 ; console du navigateur sans erreur.
3. Connexion d'un compte de l'équipe (second facteur) → Administration → Supervision : pas de pic
   d'erreurs, clé Resend présente.
4. Nouvelles pages de la version (ex. `/compte/profil`) : redirection vers la connexion sans session.
5. Appli : ouvrir la dernière build TestFlight, se connecter, parcourir Accueil → fiche → messages.

## 5. Retour arrière et compatibilité

`docs/exploitation/retour-arriere.md` (site en une minute, base par migration corrective ou
sauvegarde, applis par build précédente). Les migrations sont additives : un site ou une build
plus ancienne continue de fonctionner. **Ordre imposé** : migration, puis site, puis build.

## 6. À faire pour ce lot

1. `./scripts/pousser-migrations.sh` → `20261016100000_identite_ecriture_conjointe.sql`.
2. `./scripts/deployer-site.sh` (le site ne change pas de comportement ; contrôles).
3. Build 24 iOS (+ APK Android).
