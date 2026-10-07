#!/usr/bin/env bash
# Pousse les migrations en production, après une sauvegarde de la base
# (audit du 01/10/2026, ANO-045). À utiliser à la place de « supabase db push ».
#
#   ./scripts/pousser-migrations.sh
#
# 1. Sauvegarde de la production dans ~/Developer/presta-cles/sauvegardes/<date>/ :
#    schéma (schema.sql), données des schémas public et auth (donnees.sql).
#    Ces fichiers contiennent des données personnelles : ils restent hors du
#    dépôt, sur cette machine, lisibles par vous seul.
# 2. supabase db push (la CLI demande confirmation et liste les migrations).
#
# Sans sauvegarde réussie, rien n'est poussé. Restauration et retour arrière :
# docs/exploitation/retour-arriere.md.
#
# Le mot de passe de la base est demandé par la CLI ; pour ne pas le saisir,
# SUPABASE_DB_PASSWORD (variable d'environnement, jamais dans un fichier du dépôt).
set -euo pipefail
cd "$(dirname "$0")/.."

DOSSIER="$HOME/Developer/presta-cles/sauvegardes/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$DOSSIER"
chmod 700 "$HOME/Developer/presta-cles/sauvegardes" "$DOSSIER"

echo "→ Sauvegarde de la production dans $DOSSIER"
supabase db dump --linked -f "$DOSSIER/schema.sql"
supabase db dump --linked --data-only --use-copy --schema public,auth -f "$DOSSIER/donnees.sql"
chmod 600 "$DOSSIER"/*.sql
for f in schema.sql donnees.sql; do
  if [ ! -s "$DOSSIER/$f" ]; then
    echo "Sauvegarde vide ($f) : rien n'est poussé." >&2
    exit 1
  fi
done
supabase migration list --linked --output-format json > "$DOSSIER/migrations-avant.json" 2>/dev/null || true
echo "  ✓ Sauvegarde faite ($(du -sh "$DOSSIER" | cut -f1))"

echo "→ Migrations"
supabase db push
