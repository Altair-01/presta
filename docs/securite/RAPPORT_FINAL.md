# Rapport final — cookies, permissions, jetons, sessions et stockage

Presta Konnect · 26 septembre 2026 · mobile (Expo SDK 57), web (Next.js 16), Supabase.

## Porte de sécurité

| Domaine | Statut | Détail |
|---|---|---|
| Authentification et sessions | PASS | AUTH_SESSION_SECURITY.md |
| Cookies | PASS | COOKIE_AUDIT.md — session en cookies HttpOnly depuis la seconde passe |
| Jetons et clés | PASS · NOTE | TOKEN_SECURITY.md — 2 limites GoTrue sur la réutilisation |
| Autorisations (RLS, rôles) | PASS | PERMISSION_AUDIT.md — 19/19 tables sous RLS |
| Permissions de l'appareil | PASS | PERMISSION_AUDIT.md |
| Stockage client | PASS | CLIENT_STORAGE_AUDIT.md — aperçu du sélecteur d'apps masqué |
| Consentement | PASS | CONSENT_AUDIT.md — aucun traceur, pas de bannière requise |
| En-têtes HTTP (production) | PASS | CSP à nonce (scripts et balises <style>), HSTS 2 ans, nosniff, X-Frame-Options DENY, Permissions-Policy, HTTP→HTTPS 308 |

**Décision : la porte est franchie.** Aucun défaut bloquant ouvert. Les NOTE sont des limites connues, documentées, sans correctif côté code.

Tests automatisés, base locale uniquement :
- `python3 scripts/audit-securite.py` : **59 PASS, 0 FAIL, 2 NOTE** ;
- `node scripts/test-compte.mjs` (récupération PKCE, suppression de compte) : **25 PASS** ;
- `node scripts/test-temps-reel.mjs` (temps réel filtré, droits) : **13 PASS**.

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

## Seconde passe (26 septembre, après-midi) : les risques résiduels corrigés

| # | Risque | Correctif | En ligne |
|---|---|---|---|
| 9 | Cookie de session lisible par JavaScript (vol possible par XSS) | Cookies **HttpOnly** : le navigateur n'obtient qu'un jeton d'accès d'une heure par `/api/session`, jamais le jeton de rafraîchissement. Connexion : appel depuis le navigateur (limites de débit par visiteur), session remise aussitôt au serveur. Déconnexion, mot de passe, réinitialisation : actions serveur. | web |
| 10 | Aucune suppression de compte en libre-service (exigée par l'App Store) | Fonction `supprimer-compte` : suppression complète sans historique, anonymisation avec historique (l'autre partie garde ses réservations), refus si une réservation est en cours. Photos, pièces de vérification et pièces jointes effacées du stockage. | web · app (build 4) |
| 11 | Lien de récupération mobile en flux implicite (jetons dans l'URL) | Flux **PKCE** : le lien ne porte qu'un code, échangeable uniquement avec le vérificateur resté dans le trousseau du téléphone demandeur. | app (build 4) |
| 12 | Aperçu de l'app visible dans le sélecteur d'applications | Écran de masquage quand l'app quitte le premier plan (iOS : `inactive`, Android : `blur`). Captures d'écran toujours permises. | app (build 4) |
| 13 | `style-src 'unsafe-inline'` | Balises `<style>` : nonce (application) ou empreintes calculées à la compilation (vitrine). Seuls les attributs `style=""` restent permis. | web |

## À faire par le propriétaire — réglages externes (tableau de bord Supabase → Authentication)

Non modifié par l'audit (réglages distants, suivis dans Jira) :

1. **Mot de passe** : longueur minimale 8 (actuellement 6) et exiger minuscules, majuscules, chiffres — aligne le serveur sur l'app.
2. **Site URL** : `https://presta-konnect.vercel.app` (actuellement `http://localhost:3000` — les e-mails pointeraient vers localhost).
3. **Secure password change** : activer (réauthentification avant changement de mot de passe).
4. **SMTP** : brancher Resend dès que le domaine existe (le service par défaut est limité à 2 e-mails/heure).
5. **Protection contre les robots** : activer le captcha (hCaptcha ou Turnstile) sur inscription et récupération.
6. **Mots de passe compromis (HIBP)**, **durée maximale de session** et **expiration du jeton** (JWT expiry plus court) : si le plan le permet.
7. **Offre Pro** avant le lancement public.

## Risques résiduels acceptés

- Jeton d'accès valide jusqu'à 1 h après déconnexion (JWT sans état ; se règle par l'expiration du jeton, point 6).
- Réutilisation d'un jeton de rafraîchissement : le parent direct est toléré 10 s, et la réutilisation ne révoque pas la session active (comportement GoTrue, non configurable).
- Attributs `style=""` permis (React en pose ; un attribut ne charge ni n'exfiltre rien).
- Compte anonymisé : les messages échangés restent lisibles par l'autre partie, sous « Compte supprimé » (historique d'une réservation passée).

## Refaire l'audit

```
supabase start
supabase functions serve            # pour la suppression de compte
python3 scripts/audit-securite.py
set -a; eval "$(supabase status -o env)"; set +a
node scripts/test-compte.mjs
node scripts/test-temps-reel.mjs
```
À relancer après toute migration touchant la RLS, une fonction `SECURITY DEFINER`, le stockage ou l'authentification.
