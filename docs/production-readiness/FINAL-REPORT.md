# Rapport final — préparation à la mise en production

**Presta Konnect** — audit de préproduction du 16/10/2026 (site prestakonnect.com, application
iOS / Android, base et API Supabase, espace d'administration). Détails : `01` à `10` du même dossier.

## Suivi au 17/10/2026

| Id | Statut au 17/10 |
|---|---|
| ANO-048, SEC-04, ANO-049 | **En production** (migration `20261016100000`, poussée le 16/10) |
| SEC-05 | **En production** (build 24, puis 25) |
| MON-02 | **Corrigé** : la supervision signale une tâche planifiée en échec (migration `20261017120000`, pgTAP 28) |
| MON-05 | **Corrigé** : `docs/exploitation/incident.md` |
| PERF-01 | **Corrigé** : accueil à 197 Ko de JavaScript compressé (307 Ko en ligne, même mesure) ; client Supabase et dictionnaire anglais chargés à la demande |
| DP-01 / ANO-041 | **Partiellement corrigé** : purge quotidienne (notifications, signalements, litiges, demandes sur les données), durées réglables ; réservations et journal à décider avant 2029 |
| DP-02 | **Textes mis à jour** (numéro obligatoire et connexion par numéro, profil, Twilio à venir) : à valider par l'avocat |
| ANO-025, ANO-026 | **Corrigés** (build 26) : manifeste de confidentialité iOS complet ; voile natif de l'aperçu du sélecteur d'applis, vérifié au simulateur |
| ANO-021 | **Accepté** : dépend de l'offre Pro de Supabase (OPS-01) |
| Point E-13 (CI) | **Activé** : `.github/workflows/ci.yml` |
| SEC-01 | **Réglé** le 17/10 : « Secure password change » actif (configuration relue par l'API) ; notifications de sécurité par e-mail activées |
| MON-01 | **Réglé** le 17/10 (déclaré) : UptimeRobot, compte `contact@`, sondes `/api/sante` et accueil toutes les 5 min |
| SEC-08, OPS-01/02, DP-03/04/05, IOS-01, MON-04 | **Ouverts** : comptes ou décisions de l'entreprise (voir E) |

## A. Synthèse exécutive

**État général.** Le produit est techniquement solide : contrôles d'accès en base vérifiés par
plus de 500 tests automatisés, aucune table sensible lisible en production, sessions et en-têtes
conformes, parcours métier couverts de bout en bout, performance dans les seuils. L'audit a trouvé
et **corrigé** une régression du 13/10 (nom des comptes supprimés) et trois écarts mineurs.

**Ce qui empêche l'ouverture au public** n'est pas d'abord du code : une clé d'API exposée à faire
tourner, l'absence de sauvegardes (offre gratuite de Supabase, comptes au nom du développeur), aucune
surveillance externe, des mentions légales incomplètes et la formalité CDP, et l'acompte en ligne qui
n'existe pas encore — **écarté du lancement** par décision du 16/10/2026.

| | |
|---|---|
| Composants audités | site (code, build de production, production en lecture), base (schéma, RLS, fonctions, tâches, sauvegardes), Edge Functions, appli iOS (build Release, IPA 23, simulateur, App Store Connect), configuration Vercel / Supabase / DNS / TLS |
| Non accessibles | appareil iOS physique, Android (APK non reconstruite), Firefox (ne démarre pas), parcours connectés en production (pas de compte de test autorisé), consoles Resend / Twilio / Vercel (offre, journaux) |
| Niveau de préparation | **bêta fermée : oui** (déjà en cours) ; **ouverture au public : non**, 6 conditions P1 |
| Risques majeurs | perte de données (aucune sauvegarde automatique, fichiers jamais sauvegardés) ; clé Resend exposée ; panne non détectée ; exposition juridique (mentions, CDP) |
| Recommandation | **NO-GO pour l'ouverture au public aujourd'hui** ; GO SOUS CONDITIONS dès que la liste E (P1) est faite |

## B. Tableau de bord des tests (exécutés le 16/10/2026)

| Catégorie | Prévus | Exécutés | Réussis | Échoués | Bloqués | Non exécutés | Preuves |
|---|---:|---:|---:|---:|---:|---:|---|
| Base — pgTAP (droits, RLS, métier) | 314 | 314 | 314 | 0 | 0 | 0 | `supabase test db` |
| Base — invariants de sécurité | 70 | 70 | 70 | 0 | 0 | 0 | `scripts/audit-securite.py` |
| Administration (API, permissions) | 195 | 195 | 195 | 0 | 0 | 0 | `scripts/test-admin.mjs` |
| Temps réel | 1 suite | 1 | 1 | 0 | 0 | 0 | `scripts/test-temps-reel.mjs` |
| Suppression de compte | 1 suite | 1 | 1 | 0* | 0 | 0 | `scripts/test-compte.mjs` (*2 échecs avant correction ANO-048) |
| Web — campagne d'audit (build de production) | 158 | 145 | 144 | 0** | 13 | 1 sauté | `pnpm test:audit` (**2 tests périmés corrigés et rejoués) |
| Web — suite E2E (métier) | 49 | 49 | 49 | 0 | 0 | 0 | `pnpm test:e2e` (3,3 min) |
| Unitaires | 26 | 26 | 26 | 0 | 0 | 0 | `pnpm test` |
| Statique (types, lint, traductions) | 4 | 4 | 4 | 0 | 0 | 0 | `tsc`, `oxlint`, `verifier.mjs` |
| Sécurité production (lecture seule) | 18 | 18 | 18 | 0 | 0 | 0 | 03 §1 (14 tables, bucket, CAPTCHA, en-têtes, TLS) |
| Restauration de sauvegarde | 1 | 1 | 1 | 0 | 0 | 0 | 08 §3 (11 tables identiques) |
| Performance base (volume réaliste) | 33 | 33 | 33 < 1 s | 0 | 0 | 0 | `scripts/perf-admin.sql` |
| iOS (Release, simulateur) | 12 | 12 | 12 | 0 | 0 | 0 | 05 |
| Paiements | 12 | 2 | 2 | 0 | 0 | 10 N/A | fonction absente |
| Push / SMS réels | 2 | 1 | 1 | 0 | 1 | 0 | push : **fonctionnement confirmé par l'équipe** sur appareil (non observé par l'audit) ; SMS : pas de fournisseur |

## C. Registre des anomalies (cet audit)

| Id | Gravité | Description | Impact | Preuve | Correction | Statut | Responsable |
|---|---|---|---|---|---|---|---|
| SEC-08 | **P1** | Clé d'API Resend en clair comme **nom** d'un secret Vault ; affichée pendant l'audit | e-mails frauduleux au nom du domaine | 03 SEC-08 | révoquer, recréer, mettre à jour Vault (+ SMTP si même clé), supprimer le secret mal nommé | **Ouvert** | Entreprise |
| OPS-01 | **P1** | Supabase en offre gratuite, organisation du développeur : **aucune sauvegarde automatique**, mise en veille possible ; fichiers jamais sauvegardés | perte de données | 08 §2 | offre Pro dans une organisation de l'entreprise ; export des fichiers | **Ouvert** | Khady Drame |
| MON-01 | **P1** | Aucune surveillance externe | panne non détectée | 09 | sonde externe sur `/api/sante` | **Ouvert** | Développeur (15 min) |
| DP-04 | **P1** (public) | Mentions légales publiées avec `[ADRESSE]`, `[NUMÉRO]` | non-conformité visible | 04 | compléter NINEA, RCCM, adresse, téléphone ; `scripts/juridique.mjs` ; redéployer | **Ouvert** | Khady Drame + avocat |
| DP-03 | **P1** (public) | Formalité CDP non déposée (le dossier conditionne l'ouverture au récépissé) | sanction, suspension | 04 | dépôt du dossier mis à jour | **Ouvert** | Khady Drame + avocat |
| PAY-00 | — | Paiement de l'acompte Wave / Orange Money absent | — | 02 §D | **Décision du 16/10/2026 : lancement sans acompte en ligne** (lot B reporté). Textes alignés : écran de vérification (site, appli) et CGU (« lorsque ce service sera ouvert »), FAQ déjà exacte | **Clos (décision)** | Khady Drame |
| SEC-01 | P2 | « Secure password change » désactivé en production | prise de compte depuis une session volée | 03 | un réglage du tableau de bord | Ouvert | Entreprise |
| OPS-02 | P2 | Vercel Hobby (usage non commercial) | conditions d'utilisation | 10 | offre Pro | Ouvert | Khady Drame |
| DP-02 | P2 | Dossier CDP / politique en retard (téléphone obligatoire, profil, Twilio) | informations inexactes | 04 | mise à jour des textes | Ouvert | Avocat |
| DP-05 | P2 | Politique : « sauvegardes ~7 jours » inexact en offre gratuite | information inexacte | 04 / 08 | suivre le choix d'offre | Ouvert | — |
| MON-02/03/05 | P2 | Échecs des tâches non alertés ; pas de métriques ; pas de procédure d'incident | détection tardive | 09 | voir 09 | Ouvert | Développeur |
| PERF-01 | P2 | 316 Ko de JS compressé sur l'accueil (client Supabase + temps réel, dictionnaire anglais) | lenteur sur réseau faible (LCP reste < 1,5 s en 4G lente) | 07 | chargement à la demande | Ouvert | Développeur |
| ANO-048 | P2 | Régression : compte anonymisé sans « Compte supprimé » | affichage, pas de fuite ; aucun compte touché | `test-compte.mjs` | migration `20261016100000` + 2 tests | **Corrigé** (à pousser) | — |
| SEC-04 | P3 | Rafale anonyme pouvait saturer la remontée d'erreurs | masquage d'erreurs | 03 | plafond anonymes 100 / h + 2 tests | **Corrigé** (à pousser) | — |
| ANO-049 | P3 | 5 clés étrangères sans index | lenteur des suppressions à terme | 08 | 5 index | **Corrigé** (à pousser) | — |
| SEC-05 | P3 | Permission micro iOS inutile | minimisation | 05 | retirée | **Corrigé** (build 24) | — |
| SEC-03 | P3 | 3 alertes de dépendances dans l'outillage Expo (non livré) | faible | 03 | suivre Expo | Accepté | — |
| DP-01 | P3 | Durées de conservation non appliquées (aucune encore échue) | conformité à terme | 04 | purges planifiées avant 09/2027 | Ouvert | Développeur |
| IOS-01 | P3 | Builds TestFlight 19 et 20 (plantent) encore installables | testeurs | 05 | les expirer | Ouvert | Entreprise |
| TEST-01 | P3 | 2 tests d'audit périmés ; `perf-admin.sql` cassé depuis les slugs / le second facteur | faux échecs | 06 / 07 | mis à jour | **Corrigé** | — |

Anomalies encore ouvertes de l'audit du 01/10 : ANO-021, 025, 026, 031, 041 (voir `docs/audit/2026-10-01`).

## D. Limites de l'audit

**Réellement exécuté** : toutes les suites du tableau B ; sondes de production en lecture seule
(tables, bucket, CAPTCHA, en-têtes, TLS, temps de réponse, configuration Auth / fonctions /
tâches / sauvegardes / Vault par l'API de gestion) ; restauration d'une sauvegarde réelle en local ;
build Release iOS et parcours au simulateur.

**Seulement inspecté** : code mobile de stockage et de liens profonds, politiques CSP / CORS,
configuration Vercel (variables par leurs noms), textes juridiques, IPA 23.

**Non vérifié ou supposé** : réception réelle d'un push ; SMS ; comportement sur appareil
physique et sur iOS < 27 ; Android ; Firefox ; charge réelle en production (interdit) ; journaux
Vercel et Resend (consoles non ouvertes) ; statut du dépôt CDP (déduit des cases décochées).

## E. Prérequis au lancement public

| # | Priorité | Action | Dépend de | Responsable | Critère de validation |
|---|---|---|---|---|---|
| 1 | P1 | Rotation de la clé Resend + nettoyage du coffre (03 SEC-08) | — | Entreprise | `select name from vault.secrets` = noms seuls ; e-mail de test reçu |
| 2 | P1 | Supabase **Pro** dans une organisation de l'entreprise ; sauvegardes quotidiennes visibles | paiement | Khady Drame | API : ≥ 1 sauvegarde listée |
| 3 | P1 | Export régulier des fichiers des compartiments | 2 | Développeur | une copie datée hors Supabase |
| 4 | P1 | Surveillance externe de `/api/sante` (alerte à 2 personnes) | — | Développeur | alerte reçue lors d'un essai |
| 5 | P1 | Mentions légales complètes, textes validés par l'avocat | infos de l'entreprise | Khady Drame + avocat | aucune `[…]` publiée, bandeau « projet » retiré |
| 6 | P1 | Dossier CDP mis à jour et déposé ; récépissé | 5 | Khady Drame | récépissé |
| 7 | — | Acompte en ligne : **écarté du lancement** (16/10) ; CGU à faire valider dans leur rédaction au futur | 5 | Avocat | CGU validées |
| 8 | P2 | « Secure password change » activé | — | Entreprise | configuration lue = `true` |
| 9 | P2 | Vercel Pro | paiement | Khady Drame | offre affichée |
| 10 | P2 | Pousser `20261016100000`, redéployer, build 24 iOS + APK | — | Développeur | `controles.sh` vert ; build sur TestFlight |
| 11 | — | Push réel : **confirmé par l'équipe** le 16/10/2026 | — | Équipe | fait |
| 12 | P2 | Fiche App Store **presque vide** (lue le 16/10 : catégorie, description, mots-clés, URL de confidentialité et d'assistance, copyright, questionnaire d'âge 3/30, captures, compte de démonstration, pays, build non associée) + étiquette de confidentialité | — | Khady + développeur | soumission acceptée |
| 13 | P3 | Activer la CI (`ci-propose.yml`) | — | Développeur | CI verte sur `main` |

## F. Plan de lancement

1. **Sauvegarde préalable** : sauvegarde Pro du jour **et** `pousser-migrations.sh` (dump local) ;
   export des fichiers.
2. **Variables** : Vercel (3 variables, `INDEXATION=ouverte`, ordinaires) ; Supabase Auth (adresses
   de retour, CAPTCHA, TOTP, Secure password change, SMTP) ; Vault (`resend_api_key` seule).
3. **Migrations** : `supabase migration list --linked` = local ; `pousser-migrations.sh` (confirmation).
4. **Déploiement contrôlé** : `deployer-site.sh` (contrôles bloquants) ; builds TestFlight puis
   soumission ; ouverture d'abord à un groupe restreint (bouche-à-oreille, une région).
5. **Tests smoke** : `10-deployment.md` §4 (sonde, pages publiques, connexion d'équipe,
   supervision, appli).
6. **Surveillance renforcée** 72 h : sonde externe, page Supervision deux fois par jour, e-mails
   d'alerte, retours des premiers utilisateurs.
7. **Critères de suspension / retour arrière** : sonde en échec > 10 min ; pic d'erreurs (alerte
   supervision) non expliqué ; fuite de données suspectée ; impossibilité de réserver ou de se
   connecter. → `docs/exploitation/retour-arriere.md` (site en une minute ; base par migration
   corrective ; appli par build précédente) et `INDEXATION` refermée si besoin.
8. **Validation finale** par Khady Drame, liste E cochée.

## G. Décision

### **NO-GO** pour l'ouverture au public à ce jour.

Motifs : quatre conditions P1 non satisfaites qui ne relèvent pas du code — clé d'API exposée à
faire tourner (SEC-08), absence de sauvegarde automatique (OPS-01), absence de surveillance externe
(MON-01), mentions légales incomplètes et formalité CDP non accomplie (DP-03 / DP-04). L'acompte en ligne
est écarté du lancement (décision du 16/10) : il ne bloque plus.

La **bêta fermée** (testeurs informés, TestFlight, site en ligne) peut continuer : aucun défaut
P0, contrôles d'accès solides, corrections de cet audit prêtes. Les points 1, 2 et 4 de la liste E
se règlent en quelques heures ; une fois faits avec 5 et 6, la décision devient
**GO SOUS CONDITIONS** (points P2 dans le premier mois).
