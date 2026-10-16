# 03 — Audit de sécurité applicative

Référentiels : OWASP ASVS 4 (web, API), OWASP MASVS 2 (mobile), OWASP API Security Top 10.
Méthode : relecture du code et de la configuration, tests automatisés existants (pgTAP, Playwright,
scripts), et sondes **non intrusives** en production (lectures avec la clé publique, en-têtes, TLS,
une inscription sans CAPTCHA refusée — aucun compte créé). Aucun scan intrusif, aucune charge.

## 1. Contrôles vérifiés

| Domaine | Preuve | Résultat |
|---|---|---|
| Contrôle d'accès horizontal (données d'autrui) | pgTAP 01–26 (312 tests), `e2e/audit/06-autorisations` (21 scénarios croisés), `scripts/test-admin.mjs` (195 contrôles) | Exécutés, réussis |
| Contrôle d'accès vertical (admin) | fonctions `admin_*` gardées par `exiger()` (contrôle `audit-securite.py`), second facteur aal2 exigé, `admin-actions` refuse un jeton non aal2 (API-014) | Exécutés, réussis |
| Lecture anonyme des tables sensibles **en production** | 14 tables (`profils_contact`, `prestataires_entreprise`, `verifications`, `messages`, `reservations`, `journal_admin`…) : **401 / 42501** ; `profils` : refusé ; `avis_publics` : prénom et initiales seulement | Exécuté, réussi |
| Compartiments privés | liste anonyme de `verifications` en production : vide ; `13_stockage`, `API-015` | Exécutés, réussis |
| CAPTCHA | inscription sans jeton **en production** : `captcha_failed` | Exécuté, réussi |
| Injections SQL | aucune requête construite par concaténation côté client ; fonctions SQL paramétrées ; `e2e/audit/07-securite` | Exécutés, réussis |
| XSS | React échappe ; JSON-LD échappé (`JsonLd.tsx`) ; e-mails échappés (`html_echappe`) ; CSP stricte à nonce, `strict-dynamic` | Inspecté + tests 07 |
| CSRF | session en cookies `SameSite=Lax`, actions serveur Next (origine vérifiée), API Supabase par jeton porteur | Inspecté + SES-001 |
| En-têtes HTTP (production) | CSP, HSTS 2 ans + sous-domaines, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` | Mesuré, conforme |
| TLS (production) | TLS 1.2 et 1.3 seulement (1.0 / 1.1 refusés), Let's Encrypt jusqu'au 27/12/2026, redirections 308 | Mesuré, conforme |
| Sessions | cookies HttpOnly / Secure / SameSite ; inactivité et durée max ; révocation à la déconnexion (SES-003/004) ; session fermée = appareil muet | Exécutés, réussis |
| Téléversements | type, taille, en-tête `%PDF-`, chemin = autorisation, noms aléatoires (profil), URL contrôlées en base | Tests 07-televersements + 26_profil |
| Limitation de débit | messages (30/min), demandes en attente, signalements, remontée d'erreurs ; limites Auth (e-mails 30/h, SMS 30/h, vérifications 30) | Tests 08-fraude, 21_debit, configuration lue |
| Secrets | aucun dans le dépôt ; Vault pour Resend ; clés hors dépôt ; variables Vercel = URL + clé anon | Inspecté |
| Mobile : stockage | session dans le trousseau (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), cache HTTP coupé (`sans-cache-http`), aucun `console.log` dans le code | Inspecté |
| Mobile : liens profonds | `presta://` ; lien de réinitialisation en PKCE, seul un échange `recovery` ouvre l'écran de mot de passe | Inspecté |
| Mobile : transport | `NSAllowsArbitraryLoads = false` (réseau local autorisé, utile au développement seulement) | Inspecté (build Release) |
| Mobile : build distribuée | IPA 23 : `aps-environment = production`, `get-task-allow = false` | Inspecté |
| Statut de paiement | non modifiable par l'API (pgTAP 03) ; aucun paiement réel n'existe | Exécuté, réussi |

## 2. Vulnérabilités et écarts

| Id | Gravité | Composant | Constat | Statut |
|---|---|---|---|---|
| SEC-08 | **P1** | Vault (production) | Un secret du coffre porte pour **nom** une clé d'API Resend (préfixe `re_`) : appel `vault.create_secret` aux arguments inversés. Le nom n'est **pas chiffré**, et l'audit l'a affiché en lisant la liste des secrets : la clé doit être tenue pour **exposée**. | Ouvert — rotation de la clé (voir ci-dessous) |
| SEC-01 | **P2** | Supabase Auth (production) | « Secure password change » **désactivé en production** (`security_update_password_require_reauthentication = false`), alors qu'il l'est en local et que le site et l'appli savent demander le code. | Ouvert — réglage du tableau de bord |
| SEC-02 | P2 → corrigé | Base (`profils_identite`) | Régression du 13/10 (ANO-048) : un compte anonymisé perdait « Compte supprimé » (nom vide). Aucune fuite, aucun compte touché en production (vérifié). | **Corrigé** (migration `20261016100000`, tests pgTAP + `test-compte.mjs`) — à pousser |
| SEC-03 | P3 | Dépendances | `pnpm audit --prod` : 2 hautes (`node-forge`, `braces`), 1 modérée (`uuid`), **toutes dans l'outillage de compilation d'Expo** (`@expo/cli`, `config-plugins`), ni dans l'appli livrée ni sur le site. | Accepté — suivre les mises à jour d'Expo |
| SEC-04 | P3 → corrigé | `signaler_erreur` | Plafond global de 300 remontées / heure, ouvert aux visiteurs : une rafale anonyme pouvait masquer de vraies erreurs pendant une heure. Aucune donnée exposée. | **Corrigé** : plafond de 100 / heure pour les visiteurs non connectés (migration `20261016100000`, pgTAP 20 : 2 tests) — à pousser |
| SEC-05 | P3 → corrigé | iOS (`app.json`) | Permission **micro** déclarée sans usage (vidéos choisies dans la galerie, jamais filmées). | **Corrigé** — effectif à la build 24 |
| SEC-06 | P3 | Supabase Auth | Protection contre les mots de passe divulgués (Have I Been Pwned) indisponible en offre gratuite. | Ouvert — avec le passage à l'offre Pro |
| SEC-07 | Info | Stockage | Le contenu des fichiers n'est pas analysé côté serveur (ANO-021, risque faible accepté). | Accepté |

### SEC-08 — Clé Resend en clair dans le nom d'un secret

- **Constat** : `select name from vault.secrets` (lecture réservée aux rôles privilégiés) renvoie
  `resend_api_key` et un second nom commençant par `re_`, qui est une clé d'API Resend.
- **Exposition** : visible de quiconque lit les métadonnées du coffre (rôles postgres / service,
  éditeur SQL du tableau de bord, API de gestion) ; affichée dans la session d'audit du 16/10.
- **Impact** : envoi d'e-mails au nom de `contact@prestakonnect.com` (hameçonnage crédible),
  consommation du quota, atteinte à la réputation du domaine. Si la même clé sert au SMTP de
  Supabase Auth, les e-mails d'authentification sont concernés aussi.
- **Correction** (par l'entreprise, la clé n'est jamais transmise à l'audit) :
  1. Resend → API Keys : **révoquer** la clé dont le préfixe apparaît dans le nom du secret ;
     créer une clé « envoi seulement ».
  2. Éditeur SQL de Supabase : `select vault.update_secret((select id from vault.secrets where name = 'resend_api_key'), '<nouvelle clé>');`
  3. Si le SMTP de Supabase Auth utilisait la clé révoquée : y mettre la nouvelle (Authentication → Emails → SMTP).
  4. Supprimer le secret mal nommé : `delete from vault.secrets where name like 're\_%';`
  5. Contrôle : `select name from vault.secrets;` ne renvoie plus que des noms ; Administration →
     Supervision indique la clé présente et des e-mails acceptés par Resend.
- **Non-régression** : ajouter à `audit-securite.py` la règle « aucun nom de secret ne ressemble à
  une clé » (fait, voir ci-dessous).

### SEC-01 — Changement de mot de passe sans code en production

- **Scénario** : une session volée (appareil partagé laissé connecté, jeton dérobé) permet de changer
  le mot de passe sans le code envoyé par e-mail, donc de s'approprier le compte.
- **Impact** : prise de contrôle de compte, conditionnée à une session déjà compromise.
- **Preuve** : configuration Auth de production lue par l'API de gestion (valeur `false`) ; en local,
  `e2e/motdepasse.spec.ts` montre que le site demande bien le code quand le réglage est actif.
- **Correction** : Authentication → Providers → Email → **Secure password change** activé (tableau de
  bord ; jamais `supabase config push`).
- **Non-régression** : `e2e/motdepasse.spec.ts` (local) ; contrôle après activation en lisant la
  configuration (`security_update_password_require_reauthentication = true`).

### SEC-02 — Nom des comptes anonymisés

- **Scénario** : suppression d'un compte avec historique → anonymisation → le prestataire voyait
  « Client #XXXX » au lieu de « Compte supprimé ».
- **Preuve** : `scripts/test-compte.mjs` (2 échecs avant, 0 après) ; `26_profil.test.sql` (2 tests ajoutés).
- **Correction** : ce qui est écrit explicitement l'emporte (prénom / nom / nom complet).

## 3. Points non testés

- Tests d'intrusion externes, scan de vulnérabilités de l'infrastructure : non autorisés, non faits.
- Push réel et SMS réels : demandent une build sur appareil et un fournisseur SMS payant.
- Android : pas de nouvelle APK dans cet audit (voir 05).
