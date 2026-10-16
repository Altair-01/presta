# 09 — Observabilité et exploitation

## 1. Ce qui existe (vérifié en production, lecture seule, 16/10)

| Mécanisme | Détail | État en production |
|---|---|---|
| Erreurs du site (navigateur) | `instrumentation-client.ts` → `signaler_erreur()` | actif — 2 erreurs sur 7 jours |
| Erreurs du serveur Next | `instrumentation.ts` → `signaler_erreur()` | actif |
| Erreurs de l'appli | `lib/remontee.ts` → `signaler_erreur()` | actif (builds récentes) |
| Masquage | e-mails, numéros, identifiants, jetons masqués ; pas d'IP ni de saisie ; 30 jours | vérifié (pgTAP 20) |
| Alertes | tâche `supervision` (15 min) : pic d'erreurs, erreur nouvelle, refus de permission en série, changement d'équipe, réinitialisations ou comptes multiples suspects → e-mail aux Super Admins, au plus toutes les 6 h | actif — 2 alertes émises depuis l'ouverture |
| E-mails | `envois_email` + état Resend (page Supervision) | clé Resend présente ; 4 e-mails sur 7 jours (**voir SEC-08 : clé à faire tourner**) |
| Push | `envois_push` + tâche `suivre-envois-push` (reçus Expo) ; purge des jetons morts | 11 envois sur 30 jours, tous « acceptés » ; 2 appareils |
| Tâches planifiées | 7 tâches pg_cron actives | lues (`cron.job`) ; pas d'alerte en cas d'échec d'une tâche |
| Sonde de disponibilité | `GET /api/sante` → `{site, base, ms}` | répond (base en 30 ms) ; **personne ne l'appelle** |
| Journal de l'équipe | `journal_admin`, inaltérable | actif |
| Corrélation | `requete_id` sur les envois (pg_net) ; pas d'identifiant de requête de bout en bout côté site | partiel |

## 2. Manques

| Id | Manque | Priorité | Proposition (compatible avec l'existant) |
|---|---|---|---|
| MON-01 | **Aucune surveillance externe** : si le site ou la base tombe, personne n'est prévenu (la tâche `supervision` tourne dans la base elle-même) | **P1** | Better Stack, UptimeRobot ou Checkly (offre gratuite) : `GET https://prestakonnect.com/api/sante` toutes les 3 min, alerte e-mail + SMS à 2 personnes, page de statut facultative |
| MON-02 | Échec d'une tâche pg_cron non signalé | P2 | Ajouter à `supervision` la lecture de `cron.job_run_details` (statut `failed` sur 24 h) → alerte |
| MON-03 | Pas de mesure des temps de réponse ni du taux d'erreur du site | P2 | Vercel (journaux et Speed Insights) — inactifs tant que l'avocat n'a pas tranché ; à défaut, la sonde externe mesure le temps de réponse |
| MON-04 | Jeton d'accès Expo non créé (ANO-031) : envois push sans authentification du compte | P3 | Créer le jeton dans l'organisation Expo de l'entreprise, le mettre dans Vault |
| MON-05 | Procédure d'incident non écrite (qui est prévenu, qui décide, comment informer les utilisateurs) | P2 | Fiche d'une page : contacts, retour arrière (`docs/exploitation/retour-arriere.md`), messages types |
| MON-06 | Contrôle « nom de secret = clé » seulement sur la base locale | P3 | Le rejouer en production après la rotation SEC-08 (`select name from vault.secrets`) |

Paiements : sans objet tant que Wave / Orange Money ne sont pas intégrés.
