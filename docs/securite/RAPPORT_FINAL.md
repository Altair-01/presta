# Rapport final — cookies, permissions, jetons, sessions et stockage

Presta Konnect · 26 septembre 2026 · mobile (Expo SDK 57), web (Next.js 16), Supabase.

## Porte de sécurité

| Domaine | Statut | Détail |
|---|---|---|
| Authentification et sessions | PASS | AUTH_SESSION_SECURITY.md |
| Cookies | PASS · NOTE | COOKIE_AUDIT.md — session non HttpOnly (choix documenté, CSP à nonce) |
| Jetons et clés | PASS · NOTE | TOKEN_SECURITY.md — 2 limites GoTrue sur la réutilisation |
| Autorisations (RLS, rôles) | PASS | PERMISSION_AUDIT.md — 19/19 tables sous RLS |
| Permissions de l'appareil | PASS | PERMISSION_AUDIT.md |
| Stockage client | PASS · NOTE | CLIENT_STORAGE_AUDIT.md — miniature du sélecteur d'apps non masquée |
| Consentement | PASS | CONSENT_AUDIT.md — aucun traceur, pas de bannière requise |
| En-têtes HTTP (production) | PASS | CSP à nonce, HSTS 2 ans, nosniff, X-Frame-Options DENY, Permissions-Policy, HTTP→HTTPS 308 |

**Décision : la porte est franchie.** Aucun défaut bloquant ouvert. Les NOTE sont des limites connues, documentées, sans correctif côté code.

Tests automatisés (`python3 scripts/audit-securite.py`, base locale uniquement) : **59 PASS, 0 FAIL, 2 NOTE**.

## Défauts trouvés et corrigés

| # | Gravité | Défaut | Correctif | En ligne |
|---|---|---|---|---|
| 1 | Élevée | Un téléphone recevait les notifications (extraits de messages) du compte précédent après déconnexion | déclencheur `appareils_reattribution` + suppression avant `signOut` | serveur : oui · app : prochain build |
| 2 | Moyenne | Redirection ouverte après connexion (`suite`, `retour`) | `lib/destination.ts` | web : après ce déploiement |
| 3 | Moyenne | Changer de mot de passe laissait les autres sessions ouvertes | `signOut({ scope: 'others' })` | web · app : prochain build |
| 4 | Moyenne | Aucun moyen de déconnecter tous les appareils | bouton « Déconnecter tous les appareils » | web · app : prochain build |
| 5 | Moyenne | Pas de CSP sur les pages de l'application | CSP à nonce + `strict-dynamic` (`src/proxy.ts`) | oui |
| 6 | Faible | Pages privées pouvant être mises en cache | `Cache-Control: private, no-store` | oui |
| 7 | Faible | Options de cookie implicites (400 j), cookie `langue` sans Secure | options centralisées, Secure en https | oui |
| 8 | Faible | Permission photo/caméra refusée sans explication | message + « Ouvrir les réglages » | app : prochain build |

## À faire par le propriétaire (tableau de bord Supabase → Authentication)

Non modifié par l'audit (réglages distants) :

1. **Mot de passe** : longueur minimale 8 (actuellement 6) et exiger minuscules, majuscules, chiffres — aligne le serveur sur l'app.
2. **Site URL** : `https://presta-konnect.vercel.app` (actuellement `http://localhost:3000` — les e-mails pointeraient vers localhost).
3. **Secure password change** : activer (réauthentification avant changement de mot de passe).
4. **SMTP** : brancher Resend dès que le domaine existe (le service par défaut est limité à 2 e-mails/heure).
5. **Protection contre les robots** : activer le captcha (hCaptcha ou Turnstile) sur inscription et récupération.
6. **Mots de passe compromis (HIBP)** et **durée maximale de session** : si le plan le permet.

## Risques résiduels acceptés

- Jeton d'accès valide jusqu'à 1 h après déconnexion.
- Cookie de session lisible par JavaScript (atténué par la CSP).
- `style-src 'unsafe-inline'` (styles en ligne de React).
- Miniature du sélecteur d'apps non masquée sur mobile.
- Lien de récupération mobile en flux implicite (protégé par le contrôle « demandé depuis cet appareil, < 30 min »).
- Suppression de compte par e-mail, pas en libre-service.

## Refaire l'audit

```
supabase start
python3 scripts/audit-securite.py
```
À relancer après toute migration touchant la RLS, une fonction `SECURITY DEFINER` ou le stockage.
