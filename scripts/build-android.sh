#!/usr/bin/env bash
# Build Android de Presta Konnect, sans EAS ni compte de store.
#
# Produit un APK signé, installable directement par un testeur. Le dossier
# `android/` est régénéré à chaque fois (il n'est pas versionné), donc la
# signature ne peut pas y vivre : elle est injectée à l'appel de Gradle, et la
# clé reste hors du dépôt. Voir CLAUDE.md, « Diffuser une build Android ».
set -euo pipefail

RACINE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MOBILE="$RACINE/apps/mobile"
CLE="${PRESTA_CLE_ENV:-$HOME/Developer/presta-cles/android/cle.env}"

if [ ! -f "$CLE" ]; then
  echo "Clé de signature introuvable : $CLE" >&2
  echo "Sans elle, impossible de produire une build installable." >&2
  exit 1
fi
# shellcheck disable=SC1090
set -a; . "$CLE"; set +a

# Firebase (notifications push). Le fichier reste hors du dépôt, à côté de la clé.
FIREBASE="${PRESTA_GOOGLE_SERVICES:-$(dirname "$CLE")/google-services.json}"
if [ -f "$FIREBASE" ]; then
  export GOOGLE_SERVICES_JSON="$FIREBASE"
else
  echo "Pas de google-services.json ($FIREBASE) : cette build ne recevra pas de notifications push." >&2
fi

export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
# shellcheck disable=SC1091
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" && nvm use 24 >/dev/null
export ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"

# Contrôles avant mise en production : rien ne part si l'un échoue.
"$RACINE/scripts/controles.sh"

cd "$MOBILE"
echo "→ Génération du projet natif"
npx expo prebuild --platform android --clean

echo "→ Compilation"
cd android
# On ne compile que pour les processeurs des téléphones réels : les variantes
# x86 n'existent que pour les émulateurs et pèsent la moitié du fichier, sur
# des connexions où chaque méga-octet compte.
#
# Les réglages par défaut (2 Go de tas, 512 Mo de metaspace) épuisent le
# metaspace pendant la compilation Kotlin d'expo-modules-core, ce qui se
# manifeste par une avalanche de « Unresolved reference » trompeuse.
./gradlew --no-daemon :app:assembleRelease \
  -Dorg.gradle.jvmargs="-Xmx4g -XX:MaxMetaspaceSize=1g" \
  -PreactNativeArchitectures=arm64-v8a,armeabi-v7a \
  -Pandroid.injected.signing.store.file="$PRESTA_KEYSTORE" \
  -Pandroid.injected.signing.store.password="$PRESTA_KEYSTORE_MDP" \
  -Pandroid.injected.signing.key.alias="$PRESTA_KEY_ALIAS" \
  -Pandroid.injected.signing.key.password="$PRESTA_KEYSTORE_MDP"

SORTIE="$RACINE/builds"
mkdir -p "$SORTIE"
NOM="presta-$(date +%Y%m%d-%H%M).apk"
cp app/build/outputs/apk/release/app-release.apk "$SORTIE/$NOM"
echo
echo "APK prêt : $SORTIE/$NOM"
