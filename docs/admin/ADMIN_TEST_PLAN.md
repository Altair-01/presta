# Plan de tests de l'espace administrateur

Tout s'exécute sur la **base locale** (`supabase start`, et `supabase functions serve` pour les
fonctions serveur). Les scripts refusent toute autre adresse que 127.0.0.1.

| Commande | Portée | Résultat (lot 1) |
|---|---|---|
| `node scripts/test-admin.mjs` | RBAC, RLS, IDOR, élévation de privilège, sanctions, blocage, annulation, équipe, journal inaltérable, pagination ; lot 2 : signalements, modération, avis, catalogue, zones, prestations, lectures publiques | 125 / 125 |
| `pnpm --filter web test:e2e` | Playwright : accès (visiteur, client, rôle restreint), session HttpOnly, validation d'un prestataire de bout en bout avec journal, réservation créée par un client puis suivie et annulée, suspension / réactivation, téléphone (menu, tableaux en cartes, pas de défilement horizontal) ; signalement d'une fiche puis traitement en modération ; ouverture de chaque page sans erreur | 10 / 10 |
| `python3 scripts/audit-securite.py` | sécurité de la plateforme (régression) | 59 / 59 |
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

## Non couvert (à faire)

Lots 3 et 4 ; notifications push réelles (les tests n'envoient rien à Expo) ; tests de charge ; lecteurs d'écran réels (VoiceOver / TalkBack) au-delà de la structure
ARIA vérifiée par les sélecteurs de rôle Playwright.
