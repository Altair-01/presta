#!/usr/bin/env bash
# Documents juridiques en Word, regroupés dans un zip, pour l'éditrice et l'avocat (27/10/2026).
# Source : la proposition en cours (docs/legal/proposition-<version>, si elle existe, sinon les textes
# applicables), la note 00, le dossier CDP 04 et les projets (docs/legal/projets) ; le contrat de
# développement n'en fait pas partie. Les notes de travail (lignes « > ») y restent, encadrées.
#   PROPOSITION=0.5 ./scripts/juridique-word.sh
#
#   ./scripts/juridique-word.sh      → builds/Presta-Konnect-documents-juridiques-v<version>.zip
set -euo pipefail
cd "$(dirname "$0")/.."
textes=docs/legal
[ -n "${PROPOSITION:-}" ] && textes="docs/legal/proposition-$PROPOSITION"
version="$(grep -o 'Version [0-9.]*' "$textes/01-mentions-legales.md" | head -1 | cut -d' ' -f2)"
nom="Presta-Konnect-documents-juridiques-v$version"
dossier="builds/$nom"
rm -rf "$dossier" "builds/$nom.zip"
mkdir -p "$dossier"
convertir() { python3 scripts/juridique-word.py "$1" "$dossier/$2.docx" "$version"; }
convertir docs/legal/00-note-au-client.md "00 - Note d'accompagnement"
convertir "$textes/01-mentions-legales.md" "01 - Mentions légales"
convertir "$textes/02-conditions-generales-utilisation.md" "02 - Conditions générales d'utilisation"
convertir "$textes/03-politique-de-confidentialite.md" "03 - Politique de confidentialité"
convertir docs/legal/04-dossier-cdp.md "04 - Dossier CDP"
[ -f "$textes/06-detail-des-cookies.md" ] && convertir "$textes/06-detail-des-cookies.md" "06 - Détail des cookies"
[ -f "$textes/LISEZMOI.md" ] && convertir "$textes/LISEZMOI.md" "07 - Statut et publication de la proposition"
[ -f "docs/legal/publication-$version.md" ] && convertir "docs/legal/publication-$version.md" "07 - Publication de la version $version"
[ -f "docs/legal/annonce-$version.md" ] && convertir "docs/legal/annonce-$version.md" "07 - Annonce de la version $version (plan)"
for projet in docs/legal/projets/*.md; do
  [ -f "$projet" ] && convertir "$projet" "08 - Projet - $(basename "$projet" .md)"
done
(cd builds && zip -qr "$nom.zip" "$nom")
ls -1 "$dossier"
echo "→ builds/$nom.zip"
