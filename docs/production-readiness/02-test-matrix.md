# 02 — Matrice de tests

Scénarios construits à partir des fonctionnalités **réellement présentes** (01). Chaque ligne renvoie
au test automatisé qui la prouve. Statuts : **PASS** (exécuté le 16/10/2026, réussi), **FAIL**,
**BLOQUÉ** (impossible ici, raison donnée), **INSPECTÉ** (lecture du code ou de la configuration,
sans exécution), **N/A** (fonction absente). Environnement : base Supabase locale (Docker) ; site
de développement (E2E) et site **compilé en production** en local (campagne d'audit) ; simulateur
iOS (Release) ; production en **lecture seule** uniquement.

Suites exécutées le 16/10 : pgTAP (314), `test-admin.mjs` (195), `test-temps-reel.mjs`,
`test-compte.mjs`, campagne d'audit Playwright (158), suite E2E Playwright (49), Vitest (26),
`audit-securite.py` (70), `perf-admin.sql` (33 mesures).

## A. Authentification et comptes

| Id | Scénario | Prérequis | Attendu | Obtenu | Statut | Preuve |
|---|---|---|---|---|---|---|
| AUTH-01 | Inscription valide, adresse à confirmer | base locale | compte créé, e-mail de confirmation (Mailpit) | conforme | PASS | `e2e/site.spec.ts`, `redirections.spec.ts` |
| AUTH-02 | Inscription invalide (e-mail, mot de passe faible, portable mal formé) | — | refus, aucun compte | conforme | PASS | WEB-009, `saisies.spec.ts` |
| AUTH-03 | Inscription sans CAPTCHA (production) | — | refus `captcha_failed` | refusée, aucun compte | PASS | sonde 03 §1 |
| AUTH-04 | Connexion : mauvais mot de passe / adresse inconnue | — | même message (pas d'énumération) | conforme | PASS | WEB-008 |
| AUTH-05 | Déconnexion : jetons révoqués partout | session | 401 avec l'ancien jeton | conforme | PASS | SES-003/004 |
| AUTH-06 | Mot de passe oublié → lien → nouveau mot de passe, retour à la page d'origine | Mailpit | session `recovery`, page d'origine | conforme | PASS | `motdepasse.spec.ts`, `redirections.spec.ts` |
| AUTH-07 | Changement de mot de passe d'une session > 24 h → code exigé | réglage actif | code e-mail demandé | conforme **en local** ; réglage **désactivé en production** | PASS / écart SEC-01 | `motdepasse.spec.ts` |
| AUTH-08 | Changement d'adresse : mot de passe exigé, liens aux deux adresses | — | conforme | conforme | PASS | `adresse.spec.ts` |
| AUTH-09 | Vérification du téléphone par code SMS | numéro de test local | numéro enregistré et vérifié seulement après le bon code | conforme (local) ; **pas de fournisseur SMS en production** | PASS (local) / BLOQUÉ (prod) | `profil.spec.ts` |
| AUTH-10 | Sessions : inactivité, durée max, deux onglets, appareils connectés | — | session fermée côté serveur | conforme | PASS | WEB-012/013, `05_sessions`, `11_sessions_fermees` |
| AUTH-11 | Profil : identité, photo et bannière recadrées, données d'autrui refusées | — | champs modifiés seuls ; fichiers dans son dossier, noms aléatoires ; 1:1 et 3:1 | conforme | PASS | `profil.spec.ts`, `26_profil` (23 tests), simulateur iOS |
| AUTH-12 | Suppression de compte : refus si réservation en cours, sinon suppression ou anonymisation | fonctions servies | 409 / 200 ; « Compte supprimé » | **2 échecs (régression ANO-048)** → corrigé → conforme | FAIL → PASS | `test-compte.mjs` |
| AUTH-13 | Compte suspendu ou bloqué : plus d'accès | — | refus | conforme | PASS | `test-admin.mjs`, ETAT |
| AUTH-14 | Doublons (même adresse, même numéro) | — | refus | conforme | PASS | Supabase Auth, `profil.spec.ts` (phone_exists) |
| AUTH-15 | Mes données : demande d'accès / copie, une seule ouverte par type | — | conforme | conforme | PASS | `profil.spec.ts`, `26_profil` |

## B. Autorisations et administration

| Id | Scénario | Attendu | Statut | Preuve |
|---|---|---|---|---|
| AZ-01 | Lire / modifier les données d'un autre compte (21 croisements) | refus | PASS | `e2e/audit/06-autorisations` |
| AZ-02 | Client → espace prestataire / administration ; prestataire → administration | refus | PASS | WEB-005/006 |
| AZ-03 | Rôle d'équipe sans la permission (Finance → modération) | refus | PASS | WEB-007 |
| AZ-04 | Équipe sans second facteur | aucune permission ; `admin-actions` 403 | PASS | `19_second_facteur`, API-014 |
| AZ-05 | Fonctions `admin_*` gardées, journalisées | toutes | PASS | `audit-securite.py`, `test-admin.mjs` (195) |
| AZ-06 | Changement de rôle par soi-même | refus | PASS | `26_profil`, `02_profils_fiches` |
| AZ-07 | Badge vérifié par le prestataire | refus | PASS | `02_profils_fiches` |
| AZ-08 | Validation d'un prestataire de bout en bout, consultation de pièce journalisée | conforme | PASS | `validation.spec.ts` |
| AZ-09 | Paramètres modifiables par le Super Admin seul | conforme | PASS | `18_parametres_super_admin` |
| AZ-10 | NINEA / RCCM lisibles par l'équipe seule | conforme | PASS | `25_verification_minimale` |
| AZ-11 | Lecture anonyme des tables sensibles en production | 401 | PASS | 03 §1 |

## C. Parcours métier

| Id | Scénario | Attendu | Statut | Preuve |
|---|---|---|---|---|
| MET-01 | Recherche, filtres, régions, données extrêmes | résultats, aucune erreur | PASS | WEB-017, `site.spec.ts` |
| MET-02 | Demande de réservation → confirmation / refus → fil | conforme | PASS | `reservation.spec.ts` |
| MET-03 | Réservation directe, créneau libre / occupé | une seule passe | PASS | FRAUD-008, `12_reservations_concurrence` |
| MET-04 | Devis : montants invalides, acceptation double | refus ; une seule acceptation | PASS | FRAUD-003/007 |
| MET-05 | Annulation d'une demande en attente | prestataire prévenu | PASS | `03_reservations…` |
| MET-06 | Clôture : déclaration, confirmation, tacite, litige, historique chaîné | conforme | PASS | `cloture.spec.ts`, `17_cloture` |
| MET-07 | Avis : un seul, après prestation, prénom + initiales | conforme | PASS | FRAUD-004, `03_…` |
| MET-08 | Messagerie : débit, coordonnées masquées, pièces jointes, blocage | conforme | PASS | `21_debit`, `24_coordonnees`, `08_blocages`, `blocage.spec.ts` |
| MET-09 | Double soumission (double clic) | une seule écriture | PASS | WEB-010 |
| MET-10 | États : vide, chargement, erreur serveur, hors ligne, reprise | message + « Réessayer » ; reprise | PASS | ETAT-001…005, WEB-014…016 |
| MET-11 | Planning hebdomadaire interrompu | rien de perdu | PASS | WEB-021/022 |
| MET-12 | Litiges et modération | conforme | PASS | `litige.spec.ts`, `moderation.spec.ts` |

## D. Paiements

| Id | Scénario | Statut | Raison |
|---|---|---|---|
| PAY-01 à PAY-10 | Initialisation, confirmation serveur, refus, webhooks, idempotence, remboursements, rapprochement, sandbox / production | **N/A** | **Aucune intégration Wave / Orange Money** ; **acompte en ligne écarté du lancement** (décision du 16/10/2026) |
| PAY-11 | Le statut d'acompte ne s'écrit pas depuis l'API | PASS | `03_reservations…` (pgTAP) |
| PAY-12 | Droit à l'acompte (NINEA / RCCM vérifié) interne au serveur | PASS | `25_verification_minimale` |

## E. Notifications et communications

| Id | Scénario | Statut | Preuve |
|---|---|---|---|
| NOT-01 | Notification au bon destinataire, au bon moment (demande, confirmation, refus, annulation, rappel, fin) | PASS | `04_notifications`, `07_rappels_emails`, `14_push` |
| NOT-02 | Préférences push et e-mail respectées | PASS | `04_notifications`, `26_profil` (`email_souhaite`) |
| NOT-03 | Pas de doublon (rappel, alertes de supervision) | PASS | `07_rappels_emails`, `20_supervision` |
| NOT-04 | Jamais d'e-mail vers les adresses de test ; texte échappé | PASS | `07_rappels_emails` |
| NOT-05 | Session fermée → appareil muet | PASS | `11_sessions_fermees` |
| NOT-06 | Lecture à la touche, « tout marquer comme lu » | PASS | `redirections.spec.ts` |
| NOT-07 | Réception réelle d'un push sur un téléphone | **Confirmé par l'équipe** (non observé par l'audit) | production : 11 envois « acceptés » par Expo en 30 jours |
| NOT-08 | SMS réel | **BLOQUÉ** | pas de fournisseur actif (Twilio en essai) |
| NOT-09 | E-mail réel | INSPECTÉ | production : 4 e-mails en 7 jours, clé présente (rotation requise, SEC-08) |

## F. Scénarios bloqués ou impossibles

| Scénario | Raison | Ce qu'il faudrait |
|---|---|---|
| Firefox (13 tests) | le navigateur ne démarre pas sur la machine d'audit | réinstaller Firefox de Playwright (téléchargement à autoriser) |
| Push et SMS réels | appareil physique ; fournisseur SMS payant | build 24 sur un iPhone ; Twilio en compte payant |
| Paiements | fonction absente | intégration Wave / Orange Money (lot B) |
| Parcours connectés en production | règle : pas de compte de test en production | comptes de recette dédiés, autorisés par l'entreprise |
| Android | APK non reconstruite | `build-android.sh` + émulateur |
