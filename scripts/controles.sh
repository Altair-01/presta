#!/usr/bin/env bash
# Contrôles avant toute mise en production : déploiement du site, build iOS
# ou Android. Une seule erreur arrête tout (audit du 01/10/2026, ANO-043).
#
#   1. Toutes les migrations locales sont en production — sinon le site ou
#      l'appli appelleraient des fonctions qui n'y existent pas encore.
#   2. Aucun texte sans traduction anglaise.
#   3. Aucune erreur de type, ni sur le site, ni dans l'appli.
#   4. Le lint ne relève aucune erreur (oxlint), et les tests unitaires
#      passent (Vitest) — ANO-044.
#   5. Les tests de la base (pgTAP) passent, sur la base locale.
#   6. Aucune faille critique dans les dépendances livrées (pnpm audit) —
#      26/10/2026 : la CI l'avait vu, le déploiement du 25/10 était passé quand
#      même (Next.js, exécution de code à distance).
#
# Appelé par deployer-site.sh, build-ios.sh et build-android.sh.
# PRESTA_SANS_TESTS_BASE=1 saute seulement l'étape 4, quand la base locale
# n'est pas démarrée — à ne faire qu'en connaissance de cause.
set -euo pipefail
RACINE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$RACINE"

echo "→ Contrôles avant mise en production"

echo "  · Migrations en production"
# --output-format json est indispensable : sans lui, la CLI affiche un tableau
# dans un terminal, et ne répond en JSON que si elle se croit pilotée par un
# agent (variables AI_AGENT, CLAUDECODE).
liste="$(supabase migration list --linked --output-format json 2>/dev/null)" || {
  echo "Impossible de lire les migrations de la production (supabase link ?)." >&2
  exit 1
}
manquantes="$(printf '%s' "$liste" | node -e '
  let t = ""; process.stdin.on("data", (c) => (t += c)).on("end", () => {
    let j;
    try { j = JSON.parse(t.slice(Math.max(0, t.indexOf("{")))); } catch {
      console.error("Réponse illisible de « supabase migration list » :\n" + t.slice(0, 300));
      process.exit(1);
    }
    console.log(j.migrations.filter((m) => m.local && !m.remote).map((m) => m.local).join(" "));
  });')"
if [ -n "$manquantes" ]; then
  echo "Migrations pas encore en production : $manquantes" >&2
  echo "Poussez-les d'abord : supabase db push" >&2
  exit 1
fi

echo "  · Traductions"
node packages/i18n/verifier.mjs >/dev/null 2>&1 || { node packages/i18n/verifier.mjs; exit 1; }

echo "  · Types (site, appli)"
(cd apps/web && npx tsc --noEmit -p .)
(cd apps/mobile && npx tsc --noEmit -p .)

echo "  · Lint et tests unitaires"
npx oxlint --quiet apps packages scripts >/dev/null 2>&1 || { npx oxlint --quiet apps packages scripts; exit 1; }
npx vitest run >/dev/null 2>&1 || { npx vitest run; exit 1; }

echo "  · Tests de la base"
if supabase status >/dev/null 2>&1; then
  supabase test db >/dev/null 2>&1 || { supabase test db; exit 1; }
elif [ "${PRESTA_SANS_TESTS_BASE:-}" = "1" ]; then
  echo "    sautés (PRESTA_SANS_TESTS_BASE=1)" >&2
else
  echo "La base locale n'est pas démarrée : supabase start, ou PRESTA_SANS_TESTS_BASE=1." >&2
  exit 1
fi

echo "  · Failles des dépendances"
# Bloque sur « critical », comme la CI. Sans réseau, le registre ne répond pas : on le dit,
# sans bloquer (l'audit n'est alors pas fait, la CI le refera).
if ! sortie="$(pnpm audit --prod --audit-level critical 2>&1)"; then
  if printf '%s' "$sortie" | grep -q "critical"; then
    printf '%s\n' "$sortie" | grep -E "critical|Package|Patched|More info" >&2
    echo "Faille critique dans une dépendance : mettre à jour avant de déployer." >&2
    exit 1
  fi
  echo "    audit impossible (registre injoignable ?) — la CI le refera" >&2
fi

echo "  ✓ Tout est en ordre"
