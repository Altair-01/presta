#!/usr/bin/env bash
# Documents juridiques en Word, regroupés dans un zip, pour l'éditrice et l'avocat (27/10/2026).
# Source : docs/legal (00 à 04 ; le contrat de développement n'en fait pas partie). Les notes de
# travail (lignes « > ») y restent, encadrées : ce sont les questions pour l'avocat.
#
#   ./scripts/juridique-word.sh      → builds/Presta-Konnect-documents-juridiques-v<version>.zip
set -euo pipefail
cd "$(dirname "$0")/.."
version="$(grep -o 'Version [0-9.]*' docs/legal/01-mentions-legales.md | head -1 | cut -d' ' -f2)"
nom="Presta-Konnect-documents-juridiques-v$version"
dossier="builds/$nom"
rm -rf "$dossier" "builds/$nom.zip"
mkdir -p "$dossier"
convertir() { python3 scripts/juridique-word.py "docs/legal/$1" "$dossier/$2.docx" "$version"; }
convertir 00-note-au-client.md "00 - Note d'accompagnement"
convertir 01-mentions-legales.md "01 - Mentions légales"
convertir 02-conditions-generales-utilisation.md "02 - Conditions générales d'utilisation"
convertir 03-politique-de-confidentialite.md "03 - Politique de confidentialité"
convertir 04-dossier-cdp.md "04 - Dossier CDP"
convertir 06-detail-des-cookies.md "06 - Détail des cookies"
(cd builds && zip -qr "$nom.zip" "$nom")
ls -1 "$dossier"
echo "→ builds/$nom.zip"
