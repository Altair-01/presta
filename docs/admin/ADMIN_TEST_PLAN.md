# Plan de tests de l'espace administrateur

Tout s'exécute sur la **base locale** (`supabase start`, et `supabase functions serve` pour les
fonctions serveur). Les scripts refusent toute autre adresse que 127.0.0.1.

| Commande | Portée | Résultat (lot 1) |
|---|---|---|
| `node scripts/test-admin.mjs` | RBAC, RLS, IDOR, élévation de privilège, sanctions, blocage, annulation, équipe, journal inaltérable, pagination | 72 / 72 |
| `pnpm --filter web test:e2e` | Playwright : accès (visiteur, client, rôle restreint), session HttpOnly, validation d'un prestataire de bout en bout avec journal, réservation créée par un client puis suivie et annulée, suspension / réactivation, téléphone (menu, tableaux en cartes, pas de défilement horizontal) | 8 / 8 |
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
3. Signalement → modération → action → journal : **lot 2** (le signalement n'existe pas encore).

## Non couvert (à faire)

Lots 2 à 4 ; tests de charge ; lecteurs d'écran réels (VoiceOver / TalkBack) au-delà de la structure
ARIA vérifiée par les sélecteurs de rôle Playwright.
