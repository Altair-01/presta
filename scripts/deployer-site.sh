#!/usr/bin/env bash
# Déploie le site en production sur Vercel, depuis la racine du dépôt (le
# projet Vercel a apps/web pour dossier racine ; déployer depuis apps/web
# casse la résolution des paquets du monorepo).
#
# Le fichier d'environnement de développement est mis de côté le temps de la
# compilation — Next le lirait sinon, et la production pointerait la base
# locale — puis remis en place, même si une étape échoue.
#
#   ./scripts/deployer-site.sh
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -s "$HOME/.nvm/nvm.sh" ]; then
  . "$HOME/.nvm/nvm.sh"
  nvm use 24 >/dev/null
fi
# Contrôles avant mise en production : rien ne part si l'un échoue.
./scripts/controles.sh

set -a
. "$HOME/Developer/presta-cles/vercel.env"
set +a

DEV=apps/web/.env.development.local
DE_COTE="$(mktemp -d)/env-dev"
remettre() { if [ -f "$DE_COTE" ]; then mv "$DE_COTE" "$DEV"; fi; }
trap remettre EXIT
if [ -f "$DEV" ]; then mv "$DEV" "$DE_COTE"; fi

# Pas de proposition de mise à jour de l'outil Vercel : elle attend une
# réponse au clavier et bloque le script.
export NO_UPDATE_NOTIFIER=1

npx vercel pull --yes --environment=production --token "$VERCEL_TOKEN"
# Une variable « sensible » ne se télécharge pas : la build lirait « [SENSITIVE] »
# à sa place, sans erreur (INDEXATION, 12/10/2026). Le site compile ici, il lui
# faut des variables ordinaires (`vercel env add … --no-sensitive`).
if grep -q '\[SENSITIVE\]' .vercel/.env.production.local; then
  echo "✗ Variables illisibles (sensibles) : $(grep '\[SENSITIVE\]' .vercel/.env.production.local | cut -d= -f1 | tr '\n' ' ')" >&2
  echo "  Les recréer avec : vercel env add <NOM> production --no-sensitive --force" >&2
  exit 1
fi
# Les fichiers produits par la build précédente : Vercel les signale
# (« You should not upload the .next directory »). Le cache, lui, reste.
rm -rf apps/web/.next/static
npx vercel build --prod --yes --token "$VERCEL_TOKEN"

# Sur une connexion instable, l'envoi échoue parfois (« fetch failed ») alors
# que la compilation a réussi : on ne retente que l'envoi.
for essai in 1 2 3; do
  if npx vercel deploy --prebuilt --prod --yes --token "$VERCEL_TOKEN"; then
    exit 0
  fi
  echo "Envoi interrompu (essai $essai sur 3)." >&2
  if [ "$essai" -lt 3 ]; then sleep 10; fi
done
echo "L'envoi a échoué trois fois : vérifier la connexion, puis relancer le script." >&2
exit 1
