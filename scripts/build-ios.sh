#!/usr/bin/env bash
# Archive iOS signée, prête pour TestFlight — sans EAS.
#
# Le compte Apple de la cliente étant de type Individuel, Apple ne permet pas
# de nous donner l'accès au portail des certificats. La clé d'API la remplace :
# `-allowProvisioningUpdates` crée lui-même le certificat de distribution et le
# profil, puis les renouvelle quand ils expirent.
#
# Le dossier `ios/` n'étant pas versionné, il est régénéré à chaque fois, et la
# configuration de signature passe en ligne de commande.
#
# La signature est manuelle et vit dans le greffon `signature-ios` : la
# signature automatique de Xcode réclame un appareil déclaré dans l'équipe,
# ce qui n'a aucun rapport avec un envoi sur TestFlight.
#
# Prérequis, une fois pour toutes :
#   node scripts/apple-signature.mjs creer     # certificat et profil
#   security import ... presta.keychain-db     # voir CLAUDE.md
set -euo pipefail

RACINE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MOBILE="$RACINE/apps/mobile"
CLE_ENV="${PRESTA_APPLE_ENV:-$HOME/Developer/presta-cles/apple.env}"
EQUIPE="${PRESTA_APPLE_TEAM:-8752P326JS}"

if [ ! -f "$CLE_ENV" ]; then
  echo "Identifiants Apple introuvables : $CLE_ENV" >&2
  exit 1
fi
# shellcheck disable=SC1090
set -a; . "$CLE_ENV"; set +a
CLE_P8="$HOME/.appstoreconnect/private_keys/AuthKey_${APPLE_KEY_ID}.p8"
[ -f "$CLE_P8" ] || { echo "Clé privée introuvable : $CLE_P8" >&2; exit 1; }

export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
# shellcheck disable=SC1091
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" && nvm use 24 >/dev/null
# CocoaPods refuse de travailler si la locale n'est pas en UTF-8.
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8

# Archives React Native locales (connexion instable : Maven coupe le téléchargement). Une
# archive « debug » dans une build Release plante au lancement (EXC_BAD_ACCESS dans
# Props::Props, builds 19 et 20 du 12/10/2026) : seules les « release » sont admises.
for VAR in RCT_TESTONLY_RNCORE_TARBALL_PATH RCT_USE_LOCAL_RN_DEP HERMES_ENGINE_TARBALL_PATH; do
  if [[ "${!VAR:-}" == *debug* ]]; then
    echo "✗ $VAR désigne une archive debug (${!VAR}) : prendre la version release." >&2
    exit 1
  fi
done

# Contrôles avant mise en production : rien ne part si l'un échoue.
"$RACINE/scripts/controles.sh"

cd "$MOBILE"
echo "→ Génération du projet natif"
npx expo prebuild --platform ios --clean --no-install
cd ios
echo "→ Dépendances natives"
pod install

SORTIE="$RACINE/builds"
mkdir -p "$SORTIE"
ARCHIVE="$SORTIE/Presta.xcarchive"
rm -rf "$ARCHIVE"

echo "→ Archive"
security unlock-keychain -p presta presta.keychain-db
xcodebuild -workspace Presta.xcworkspace -scheme Presta \
  -configuration Release -destination 'generic/platform=iOS' \
  -archivePath "$ARCHIVE" archive

cat > /tmp/presta-export.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>teamID</key><string>$EQUIPE</string>
  <key>signingStyle</key><string>manual</string>
  <key>provisioningProfiles</key>
  <dict><key>sn.presta.app</key><string>Presta Konnect App Store</string></dict>
  <key>uploadSymbols</key><true/>
  <key>destination</key><string>export</string>
</dict></plist>
PLIST

echo "→ Export"
rm -rf "$SORTIE/ios"
xcodebuild -exportArchive -archivePath "$ARCHIVE" \
  -exportPath "$SORTIE/ios" \
  -exportOptionsPlist /tmp/presta-export.plist

echo
echo "Prêt : $(ls "$SORTIE"/ios/*.ipa 2>/dev/null || echo 'aucun .ipa produit')"
echo "Envoi vers TestFlight :"
echo "  xcrun altool --upload-app -t ios -f <le .ipa> \\"
echo "    --apiKey $APPLE_KEY_ID --apiIssuer \$APPLE_ISSUER_ID"
