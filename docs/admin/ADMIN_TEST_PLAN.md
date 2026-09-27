# Plan de tests de l'espace administrateur

Tout s'exécute sur la **base locale** (`supabase start`, et `supabase functions serve` pour les
fonctions serveur). Les scripts refusent toute autre adresse que 127.0.0.1.

| Commande | Portée | Résultat (lot 4) |
|---|---|---|
| `node scripts/test-admin.mjs` | RBAC, RLS, IDOR, élévation de privilège, sanctions, blocage, annulation, équipe, journal inaltérable, pagination ; lot 2 : signalements, modération, avis, catalogue, zones, prestations, lectures publiques ; lot 3 : litiges (ouverture, fil, pièces, notes internes, décision), paramètres (bornes, effet réel), données personnelles (consignation, export encadré), sessions (liste sans jeton, révocation effective), sécurité, statistiques, exports ; suppression d'un compte ayant agi | 173 / 173 |
| `pnpm --filter web test:e2e` | Playwright : accès (visiteur, client, rôle restreint), session HttpOnly, validation d'un prestataire de bout en bout avec journal, réservation créée par un client puis suivie et annulée, suspension / réactivation, téléphone (menu, tableaux en cartes, pas de défilement horizontal) ; signalement d'une fiche puis traitement en modération ; ouverture de chaque page sans erreur ; litige ouvert par un client, note interne, résolution avec remboursement proposé, décision vue par le client sans la note ; saisies invalides arrêtées avant l'envoi (paramètre, raison, e-mail, litige) ; accessibilité de chaque page (langue, titre unique, repères, lien d'évitement, nom accessible de chaque champ, bouton et lien, identifiants uniques, en-têtes de tableaux, dialogues nommés) et clavier (lien d'évitement, Échap rend le focus) | 15 / 15 |
| `python3 scripts/audit-securite.py` | sécurité de la plateforme (régression) ; invariants de la base lus dans le catalogue Postgres (RLS partout, `search_path`, gardes des fonctions `admin_*`, fonctions ouvertes aux visiteurs, droits d'écriture, `TRUNCATE`, tables d'administration, journal, compartiments privés) | 69 / 69 |
| `docker exec -i supabase_db_presta psql -U supabase_admin -d postgres -At < scripts/perf-admin.sql` | performance des lectures d'administration sur un volume réaliste, dans une transaction annulée | voir `ADMIN_ARCHITECTURE.md` |
| `node scripts/test-compte.mjs` | récupération PKCE, suppression de compte (régression) | 25 / 25 |
| `node scripts/test-temps-reel.mjs` | temps réel filtré (régression) | 13 / 13 |
| `pnpm --filter web exec tsc --noEmit`, `pnpm --filter mobile typecheck` | types | OK |
| `pnpm --filter @presta/i18n verifier` | traductions | 0 manquante |
| `pnpm --filter web build` | compilation de production | OK |

Variables pour les scripts Node : `set -a; eval "$(supabase status -o env)"; set +a`.

## Scénarios E2E de la mission

1. Connexion admin → tableau de bord → « Dossiers à examiner » → fiche → documents (consultation
   tracée) → validation → journal (« Prestataire validé », « Pièce consultée ») → fiche de nouveau
   trouvable par les clients. ✔
2. Un client crée une demande (avec ses propres droits) → l'équipe la retrouve → détail → acompte
   « déclaratif » → annulation avec raison obligatoire → trace d'audit. ✔
3. Un client signale une fiche → « Signalements graves » dans les actions requises → file de
   modération → examen → suspension du compte visé → signalement traité → fiche introuvable →
   journal (« Signalement traité », « Compte suspendu »). ✔
4. Un client ouvre un litige sur une réservation terminée → « Litiges à traiter » dans les actions
   requises → fiche du litige → note interne → résolution motivée avec remboursement proposé
   (consigné) → le client voit la décision et le montant, jamais la note, et ne peut plus répondre. ✔

Les deux contrôles automatiques ajoutés au lot 4 (invariants de la base, accessibilité) ont été
vérifiés en cassant volontairement ce qu'ils surveillent : un droit d'écriture rendu à `anon`, une
fonction `admin_*` sans garde, une boîte de dialogue sans nom. Chaque fois, le contrôle échoue.

## Non couvert (à faire)

Notifications push réelles (les tests n'envoient rien à Expo) ; tests de charge ; lecteurs d'écran réels (VoiceOver / TalkBack) au-delà de la structure
ARIA vérifiée par les sélecteurs de rôle Playwright.
